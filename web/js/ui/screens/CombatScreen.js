import { RunState } from '../../engine/DungeonRun.js';
import { scaleByAttack } from '../../engine/effects/AbilityEffect.js';
import { resolverFor } from '../../engine/targeting.js';
import { isFriendlyTarget, SCHOOL_LABELS } from '../../engine/types.js';
import { h } from '../dom.js';
import { Screen } from '../Screen.js';
import { abilityDetails, characterCard } from '../components/Card.js';
import { CombatLog } from '../components/CombatLog.js';
import { Modal } from '../components/Modal.js';
import { attachTooltip } from '../components/Tooltip.js';
import { SCHOOL_ICONS } from '../themes.js';
import { COMBAT_GUIDE } from './screenGuides.js';

/** The tall cards shrink this far at most; past that the battlefield switches to the wide cards. */
const MIN_TALL_SCALE = 0.85;
/** The wide cards shrink this far at most; below this their text gets hard to read, so the page scrolls instead. */
const MIN_WIDE_SCALE = 0.6;
/** At this width and below, the layout is one column and cards wrap, so the rows aren't fitted. */
const SINGLE_COLUMN_WIDTH = 900;
/** Space kept free below the dock, matching main's bottom padding. */
const BOTTOM_GAP = 16;

/**
 * The fight. Turns clicks and key presses into Combat calls (the role the
 * original CombatController played) and animates each resolved action.
 * All rules live in the engine; this class only asks and draws.
 */
export class CombatScreen extends Screen {
  static nav = 'play';
  static title = 'Combat';
  static historyEnabled = false;
  static guide = COMBAT_GUIDE;

  enter() {
    this.run = this.app.session.run;
    if (!this.run) return;
    this.selected = null;
    this.pending = null;
    this.animating = false;
    this.interlude = null;
    this.log = new CombatLog({ entries: this.run.log });

    if (this.run.state === RunState.READY) this.#startEncounter();
    else if (this.combat.heroesWon() && !this.run.isBossWave) this.#afterRound(); // restored on the "wave cleared" break
    else this.#selectNext();
    this.focusAfterRefresh = this.#focusTarget();

    const onKey = (event) => this.#onKey(event);
    document.addEventListener('keydown', onKey);
    this.disposers.push(() => document.removeEventListener('keydown', onKey));

    // A resize starts the fit afresh, so the cards can grow again in a bigger window
    this.fit = { combat: null, layout: null };
    const onResize = () => {
      this.fit.layout = null;
      this.#fitBattlefield();
    };
    window.addEventListener('resize', onResize);
    this.disposers.push(() => window.removeEventListener('resize', onResize));
  }

  refresh() {
    super.refresh();
    // After the App has put the screen on the page (first render), but before it is painted
    queueMicrotask(() => this.#fitBattlefield());
    return this.root;
  }

  /**
   * Fit the two card rows between the header and the dock without
   * scrolling, taking the first of these that fits:
   *   1. the normal tall cards at full size
   *   2. the tall cards scaled down (CSS zoom), to MIN_TALL_SCALE at most
   *   3. the wide cards (abilities in a 2 × 2 grid) at full size
   *   4. the wide cards scaled down, to MIN_WIDE_SCALE at most
   * Within one wave it only ever moves down this list, so cards don't jump
   * between sizes as orders are given; a new wave or a window resize starts
   * again from the top.
   */
  #fitBattlefield() {
    const field = this.root.querySelector('.battlefield');
    if (!field?.isConnected) return;
    if (this.fit.combat !== this.combat) this.fit = { combat: this.combat, layout: null };

    field.style.zoom = '1'; // measure at full size
    if (window.innerWidth <= SINGLE_COLUMN_WIDTH) {
      field.classList.remove('wide-cards');
      return;
    }

    const dockHeight = this.root.querySelector('.combat-dock')?.offsetHeight ?? 0;
    const fieldTop = field.getBoundingClientRect().top + window.scrollY; // as if scrolled to the top
    const room = window.innerHeight - fieldTop - dockHeight - BOTTOM_GAP;
    /** The scale at which the rows would exactly fit, in the tall or wide layout. */
    const scaleToFit = (wide) => {
      field.classList.toggle('wide-cards', wide);
      return room / field.offsetHeight;
    };

    const tallScale = scaleToFit(false);
    const fitted = tallScale >= MIN_TALL_SCALE
      ? { wide: false, scale: Math.min(1, tallScale) }
      : { wide: true, scale: Math.max(MIN_WIDE_SCALE, Math.min(1, scaleToFit(true))) };

    // Keep the earlier layout if it is further down the list than this one
    const step = ({ wide, scale }) => (wide ? 2 : 1) - scale;
    if (!this.fit.layout || step(fitted) > step(this.fit.layout)) this.fit.layout = fitted;
    const { wide, scale } = this.fit.layout;
    field.classList.toggle('wide-cards', wide);
    field.style.zoom = String(scale);
  }

  get combat() {
    return this.run.combat;
  }

  render() {
    if (!this.run) {
      return h('div', { class: 'panel' }, h('p', {}, 'No dungeon run in progress.'), h('button', { class: 'primary', onclick: () => this.app.navigate('play') }, 'Choose a party'));
    }
    const { run, combat } = this;
    const modifiers = run.modifiers.map((modifier) => h('span', { class: 'pill pill-info', title: modifier.description }, modifier.label));

    return h('div', { class: ['combat-layout', this.animating && 'animating'] },
      h('div', { class: 'combat-main' },
        // One line, so the battlefield starts as high as possible
        h('div', { class: 'combat-head' },
          h('h1', {}, `${run.dungeon.icon} ${run.dungeon.name}`),
          h('span', { class: 'muted' }, `${run.waveLabel} · Round ${combat.roundNumber}`, run.tags.daily ? ' · Daily Challenge' : ''),
          modifiers,
          h('div', { class: 'header-actions' }, this.guideActions(), h('button', { class: 'ghost small retreat', onclick: () => this.#retreat(), disabled: this.animating }, '🏳️ Retreat'))),
        // Both card rows, scaled together to fit the window (see #fitBattlefield).
        // Row headings stay for screen readers; a divider separates the sides visually
        h('div', { class: 'battlefield' },
          h('h2', { class: 'visually-hidden' }, 'Enemies'),
          h('div', { class: 'card-row enemy-row', onkeydown: (event) => this.#onArrow(event) }, combat.enemies.map((enemy) => this.#enemyCard(enemy))),
          h('h2', { class: 'visually-hidden' }, 'Your party'),
          h('div', { class: 'card-row team-row', onkeydown: (event) => this.#onArrow(event) }, combat.heroes.map((hero) => this.#heroCard(hero)))),
        // Pinned to the bottom of the window, so orders can be given without scrolling
        h('div', { class: 'combat-dock' },
          this.#actionPanel(),
          h('div', { class: 'dock-footer' },
            this.#turnOrder(),
            h('button', {
              class: 'primary big execute',
              'data-focus-key': 'execute',
              disabled: !combat.isReadyToResolve() || this.animating,
              onclick: () => this.#executeRound(),
            }, this.animating ? 'Resolving…' : 'Execute Round ⏎'))),
        this.interlude ? this.#interludeOverlay() : null),
      h('aside', { class: 'combat-side' }, h('h2', {}, 'Battle log', this.help('log')), this.log.render()));
  }

  // --- Cards -------------------------------------------------------------------

  #candidates() {
    if (!this.pending || !this.selected) return [];
    return resolverFor(this.pending.target).candidates(this.selected, this.combat.battlefield);
  }

  #enemyCard(enemy) {
    const targetable = this.#candidates().includes(enemy);
    const intent = this.combat.actionFor(enemy);
    return characterCard(enemy, {
      classes: targetable ? 'targetable' : '',
      onClick: targetable ? () => this.#chooseTarget(enemy) : null,
      plannedText: enemy.isAlive() && intent ? `Intends: ${intent.describe()}` : (enemy.isAlive() && !enemy.canAct() ? '💫 Stunned' : ''),
    });
  }

  #heroCard(hero) {
    const queued = this.combat.actionFor(hero);
    const allyTarget = this.#candidates().includes(hero);
    const classes = [hero === this.selected && 'selected', allyTarget && 'ally-target'].filter(Boolean).join(' ');
    return characterCard(hero, {
      classes,
      onClick: allyTarget ? () => this.#chooseTarget(hero) : (hero.canAct() ? () => this.#select(hero) : null),
      plannedText: queued ? `→ ${queued.describe()}` : (hero.isAlive() && !hero.canAct() ? '💫 Stunned' : ''),
    });
  }

  // --- Choosing actions ----------------------------------------------------------

  #actionPanel() {
    const hero = this.selected;
    if (this.combat.isOver()) return null;
    if (!hero) {
      return h('div', { class: 'action-panel' }, h('p', { class: 'hint' },
        this.combat.isReadyToResolve() ? 'Everyone has orders. Press Execute Round (or Enter). Click a hero to change their action.' : 'Click a hero to give them orders.'));
    }

    const buttons = hero.allAbilities().map((ability, index) => {
      const usable = hero.canUse(ability);
      const button = h('button', {
        class: ['ability-btn', this.pending === ability && 'active'],
        disabled: !usable || this.animating,
        onclick: () => this.#chooseAbility(ability),
        'aria-keyshortcuts': String(index + 1),
        'data-focus-key': `ability-${index}`,
      },
      h('span', { class: 'key' }, index + 1),
      h('span', {}, `${SCHOOL_ICONS[ability.school]} ${ability.name}`),
      ability.currentCooldown > 0 ? h('small', {}, ` ⏳${ability.currentCooldown}`) : null);
      attachTooltip(button, () => h('div', {},
        h('div', { class: 'tip-title' }, ability.name),
        h('div', { class: 'tip-sub' }, abilityDetails(ability)),
        h('div', {}, ability.description || ability.summary()),
        ability.power ? h('div', { class: 'tip-meta' }, `${scaleByAttack(hero, ability.power)} ${ability.isSupportive ? 'healing' : 'damage'} · ${SCHOOL_LABELS[ability.school]}`) : null));
      return button;
    });

    const count = hero.allAbilities().length;
    const hint = this.pending
      ? `Choose ${isFriendlyTarget(this.pending.target) ? 'an ally' : 'an enemy'} for ${this.pending.name}: click it, or use the arrow keys and Enter.`
      : `Choose an action (keys 1–${count}). Hover or focus an action for details.`;

    return h('div', { class: 'action-panel' },
      h('h2', {}, `${hero.portrait} ${hero.name}'s turn`),
      h('div', { class: 'row' }, buttons),
      h('p', { class: 'hint' }, hint, this.pending ? h('button', { class: 'link', onclick: () => this.#cancelTarget() }, ' Cancel (Esc)') : null));
  }

  #turnOrder() {
    const queued = [...this.combat.queuedActions()]
      .sort((a, b) => (b.priority - a.priority) || ((a.actor.isHero ? 0 : 1) - (b.actor.isHero ? 0 : 1)));
    if (!queued.length || this.combat.isOver()) return null;
    return h('div', { class: 'turn-order', 'aria-label': 'Planned turn order' },
      this.help('turnOrder'),
      h('span', { class: 'muted' }, 'Turn order: '),
      queued.map((action) => h('span', { class: ['turn-chip', action.actor.isHero ? 'hero' : 'enemy'], title: `${action.describe()} (speed ${action.priority})` }, `${action.actor.portrait} ${action.priority}`)));
  }

  #select(hero) {
    if (this.animating || !hero.canAct()) return;
    this.selected = hero;
    this.pending = null;
    this.focusAfterRefresh = this.#focusTarget();
    this.refresh();
  }

  /**
   * Where keyboard focus belongs now: the first card that can be targeted,
   * else the selected hero's first usable action, else Execute.
   */
  #focusTarget() {
    if (this.combat?.isOver()) return null;
    const candidate = this.#candidates()[0];
    if (candidate) return `.tcg-card[data-uid="${candidate.uid}"]`;
    if (this.selected) {
      const index = this.selected.allAbilities().findIndex((ability) => this.selected.canUse(ability));
      if (index >= 0) return `[data-focus-key="ability-${index}"]`;
    }
    return this.combat?.isReadyToResolve() ? '[data-focus-key="execute"]' : '.team-row .tcg-card.clickable';
  }

  /** The arrow keys move between the cards that can be clicked in a row. */
  #onArrow(event) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step || !event.target.matches('.tcg-card')) return;
    const cards = [...event.currentTarget.querySelectorAll('.tcg-card.clickable')];
    const index = cards.indexOf(event.target);
    if (index < 0 || cards.length < 2) return;
    event.preventDefault();
    cards[(index + step + cards.length) % cards.length].focus();
  }

  #selectNext() {
    this.selected = this.combat?.heroesAwaitingOrders()[0] ?? null;
    this.pending = null;
  }

  #chooseAbility(ability) {
    const hero = this.selected;
    if (!hero?.canUse(ability) || this.animating) return;
    const resolver = resolverFor(ability.target);
    if (!resolver.requiresChoice) {
      this.#queue(ability, resolver.resolve(hero, this.combat.battlefield));
      return;
    }
    const candidates = resolver.candidates(hero, this.combat.battlefield);
    if (candidates.length === 1) {
      this.#queue(ability, candidates);
      return;
    }
    this.pending = ability;
    this.focusAfterRefresh = this.#focusTarget();
    this.refresh();
  }

  #chooseTarget(target) {
    if (this.pending) this.#queue(this.pending, [target]);
  }

  #queue(ability, targets) {
    const action = this.combat.replaceAction(this.selected, ability, targets);
    if (action) this.#selectNext();
    this.pending = null;
    this.focusAfterRefresh = this.#focusTarget();
    this.refresh();
  }

  /** Stop choosing a target and put focus back on the action that was being aimed. */
  #cancelTarget() {
    const ability = this.pending;
    this.pending = null;
    const index = this.selected?.allAbilities().indexOf(ability) ?? -1;
    this.focusAfterRefresh = index >= 0 ? `[data-focus-key="ability-${index}"]` : null;
    this.refresh();
  }

  #onKey(event) {
    if (event.target.closest('input, textarea, select, dialog, .help-icon') || this.animating || this.interlude) return;
    if (event.key === 'Enter' && this.combat.isReadyToResolve() && !event.target.closest('button, .tcg-card')) {
      event.preventDefault();
      this.#executeRound();
    } else if (event.key === 'Escape' && this.pending) {
      this.#cancelTarget();
    } else if (/^[1-9]$/.test(event.key) && this.selected) {
      const ability = this.selected.allAbilities()[Number(event.key) - 1];
      if (ability) this.#chooseAbility(ability);
    }
  }

  // --- Resolving -------------------------------------------------------------------

  async #executeRound() {
    const { combat, run } = this;
    if (this.animating || !combat.isReadyToResolve()) return;
    this.animating = true;
    this.selected = null;
    this.pending = null;
    this.refresh();

    this.app.session.recordOrders();
    combat.beginRound();
    let step;
    while ((step = combat.executeNextAction()) !== null) {
      const easeBack = await this.app.animator.playWindUp(step.action);
      run.record(step.results);
      this.log.setEntries(run.log);
      this.refresh();
      easeBack();
      await this.app.animator.playResults(step.results);
    }
    const round = combat.roundNumber;
    const upkeep = combat.finishRound();
    run.record(upkeep, round);
    this.log.setEntries(run.log);
    this.refresh();
    await this.app.animator.playResults(upkeep);

    this.animating = false;
    if (!combat.isOver()) combat.planEnemyActions();
    this.app.session.roundFinished();
    this.#afterRound();
  }

  #afterRound() {
    const { combat, run } = this;
    if (!combat.isOver()) {
      this.#selectNext();
      this.focusAfterRefresh = this.#focusTarget();
      this.refresh();
      return;
    }
    if (combat.heroesWon() && !run.isBossWave) {
      this.interlude = { rest: Math.round((run.dungeon.restBetweenWaves ?? 0.25) * 100) };
      this.focusAfterRefresh = '.interlude button';
      this.refresh();
      return;
    }
    run.finishEncounter();
    this.#finish();
  }

  #interludeOverlay() {
    const { run } = this;
    const next = run.waveIndex + 1 === run.dungeon.waves.length ? 'The boss awaits…' : `Wave ${run.waveIndex + 2} is next.`;
    return h('div', { class: 'interlude', role: 'dialog', 'aria-label': 'Wave cleared' },
      h('div', { class: 'interlude-box' },
        h('h2', {}, `${run.waveLabel.split(' of ')[0]} cleared!`),
        h('p', {}, run.modifiers.some((modifier) => modifier.restPercent(1) === 0) ? 'No respite: your heroes press on without healing.' : `Survivors catch their breath and recover ${this.interlude.rest}% health.`),
        h('p', { class: 'muted' }, next),
        h('button', {
          class: 'primary big',
          autofocus: true,
          onclick: () => {
            this.interlude = null;
            this.app.session.continueToNextWave();
            this.#selectNext();
            this.log.setEntries(run.log);
            this.focusAfterRefresh = this.#focusTarget();
            this.refresh();
          },
        }, 'Continue ➜')));
  }

  #startEncounter() {
    this.app.session.startEncounter();
    this.#selectNext();
  }

  async #retreat() {
    const sure = await Modal.confirm('Retreat?', 'Your party will leave the dungeon. The run ends as a loss, but you keep the renown earned so far.', { confirmLabel: 'Retreat', danger: true });
    if (!sure) return;
    this.run.abandon();
    this.#finish();
  }

  #finish() {
    const run = this.app.session.endRun();
    const report = this.services.progression.completeRun(run);
    this.app.navigate('summary', { run, report });
  }
}
