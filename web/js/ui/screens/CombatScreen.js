import { RunState } from '../../engine/DungeonRun.js';
import { scaleByAttack } from '../../engine/effects/AbilityEffect.js';
import { resolverFor } from '../../engine/targeting.js';
import { isFriendlyTarget, SCHOOL_LABELS } from '../../engine/types.js';
import { h } from '../dom.js';
import { coachBubble, placeCoachHint } from '../components/CoachHint.js';
import { Screen } from '../Screen.js';
import { abilityDetails, characterCard } from '../components/Card.js';
import { CombatLog } from '../components/CombatLog.js';
import { Modal } from '../components/Modal.js';
import { attachTooltip } from '../components/Tooltip.js';
import { SCHOOL_ICONS } from '../themes.js';
import { COMBAT_GUIDE } from './screenGuides.js';

/**
 * Windows at least this tall (and not one column) have room for everything at full size,
 * so the orders go back under the cards, as on a large screen they always were, and the side
 * column holds only the battle log. Shorter windows keep the orders in the side column.
 * combat.css stages the rest of the layout by height below this.
 */
const ROOMY_QUERY = '(min-height: 1215px) and (min-width: 901px)'; // below this the roomy layout scrolled a little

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

    // Move the orders when the window crosses the height where everything fits under the cards
    this.roomyQuery = window.matchMedia(ROOMY_QUERY);
    const onRoomyChange = () => this.refresh();
    this.roomyQuery.addEventListener('change', onRoomyChange);
    this.disposers.push(() => this.roomyQuery.removeEventListener('change', onRoomyChange));

    const onResize = () => this.#placeHint();
    window.addEventListener('resize', onResize);
    this.disposers.push(() => window.removeEventListener('resize', onResize));
  }

  /** After every redraw, move the tutorial hint (if any) next to what it describes. */
  refresh() {
    const root = super.refresh();
    requestAnimationFrame(() => this.#placeHint());
    return root;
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
    const hint = this.#currentHint();
    // The Execute hint sits in the page, just above the button, where the action panel would be
    const inlineHint = hint?.anchor === 'execute';

    // Orders: the selected hero's actions, the turn order and Execute. In a roomy window they sit
    // under the cards; otherwise the battlefield holds only the cards, so both rows fit without
    // scrolling, and the orders share the side column (pinned to the window's height) with the log.
    const roomy = this.roomyQuery?.matches ?? false;
    const orders = [
      this.#actionPanel(),
      this.#turnOrder(),
      inlineHint ? this.#hintBubble(hint, { inline: true }) : null,
      h('div', { class: 'execute-row' }, h('button', {
        class: 'primary big execute',
        'data-focus-key': 'execute',
        disabled: !combat.isReadyToResolve() || this.animating,
        onclick: () => this.#executeRound(),
      }, this.animating ? 'Resolving…' : 'Execute Round ⏎')),
    ];

    return h('div', { class: ['combat-layout', roomy && 'roomy', this.animating && 'animating'] },
      h('div', { class: 'combat-main' },
        h('div', { class: 'combat-head' },
          h('h1', {}, h('span', { class: 'dungeon-icon', 'aria-hidden': 'true' }, run.dungeon.icon), h('span', { class: 'dungeon-name' }, run.dungeon.name)),
          h('span', { class: 'muted combat-meta' }, `${run.waveLabel} · Round ${combat.roundNumber}`, run.tags.daily ? ' · Daily Challenge' : '', ' ', modifiers),
          h('div', { class: 'header-actions' }, this.guideActions(), h('button', { class: 'ghost', onclick: () => this.#retreat(), disabled: this.animating }, '🏳️ Retreat'))),
        // Each row's label sits in the empty space to its left rather than on a line of its own
        h('section', { class: 'battle-row' },
          h('h2', { class: 'row-label' }, 'Enemies'),
          h('div', { class: 'card-row enemy-row', onkeydown: (event) => this.#onArrow(event) }, combat.enemies.map((enemy) => this.#enemyCard(enemy)))),
        h('section', { class: 'battle-row' },
          h('h2', { class: 'row-label' }, 'Your party'),
          h('div', { class: 'card-row team-row', onkeydown: (event) => this.#onArrow(event) }, combat.heroes.map((hero) => this.#heroCard(hero)))),
        roomy ? orders : null,
        this.interlude ? this.#interludeOverlay() : null),
      h('aside', { class: 'combat-side' },
        h('div', { class: 'side-log' }, h('h2', {}, 'Battle log', this.help('log')), this.log.render()),
        roomy ? null : h('div', { class: 'side-orders' }, orders)),
      // Floats over the whole layout, since what it points at may be in the side column
      hint && !inlineHint ? this.#hintBubble(hint) : null);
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

  // --- Tutorial hints (which hint, and when it's done, is up to Onboarding.js) ---------

  #hintContext() {
    const { combat } = this;
    const hero = this.selected;
    const enemy = combat.enemies.find((candidate) => candidate.isAlive() && combat.actionFor(candidate));
    return {
      heroName: hero?.name ?? null,
      heroRole: hero?.role ?? null,
      choosingAbility: Boolean(hero && !this.pending),
      choosingTarget: Boolean(this.pending),
      friendlyTarget: Boolean(this.pending && isFriendlyTarget(this.pending.target)),
      readyToResolve: !hero && combat.isReadyToResolve(),
      enemyName: enemy?.name ?? null,
      enemyUid: enemy?.uid ?? null,
      intent: enemy ? combat.actionFor(enemy).describe() : null,
      bossFight: this.run.isBossWave,
    };
  }

  /** The hint to show now, with the selector of what it points at, or null. */
  #currentHint() {
    if (!this.run.tags.tutorial || this.animating || this.interlude || this.combat.isOver()) return null;
    const context = this.#hintContext();
    const hint = this.services.onboarding.combatHint(context);
    if (!hint) return null;
    const anchors = {
      intent: [`.enemy-row .tcg-card[data-uid="${context.enemyUid}"]`, 'below'],
      abilities: ['.action-panel .ability-list', 'above'],
      target: context.friendlyTarget ? ['.team-row .ally-target', 'above'] : ['.enemy-row .targetable', 'below'],
      execute: ['.execute', 'above'],
    };
    const [selector, side] = anchors[hint.anchor];
    return { ...hint, selector, side };
  }

  /** A floating hint (placed beside its anchor by #placeHint), or an `inline` one that sits in the page. */
  #hintBubble(hint, { inline = false } = {}) {
    return coachBubble({ ...hint, inline }, () => {
      this.services.onboarding.dismissHint(hint.id);
      this.focusAfterRefresh = this.#focusTarget();
      this.refresh();
    });
  }

  #placeHint() {
    placeCoachHint(this.root, this.root.querySelector('.combat-layout'));
  }

  #tutorialEvent(event) {
    if (this.run.tags.tutorial) this.services.onboarding.combatEvent(event);
  }

  // --- Choosing actions ----------------------------------------------------------

  #actionPanel() {
    const hero = this.selected;
    if (this.combat.isOver()) return null;
    if (!hero) {
      // The tutorial's Execute hint says the same thing, so the box would only repeat it
      if (this.#currentHint()?.anchor === 'execute') return null;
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
      h('div', { class: 'ability-list' }, buttons),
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
    this.#tutorialEvent({ type: 'abilityChosen', role: hero.role, bossFight: this.run.isBossWave });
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
    if (!this.pending) return;
    this.#tutorialEvent({ type: 'targetChosen' });
    this.#queue(this.pending, [target]);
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
    this.#tutorialEvent({ type: 'roundExecuted' });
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
    const tutorial = run.tags.tutorial ? this.services.onboarding.tutorialInterlude(this.services.library.get(run.dungeon.boss)?.name ?? 'the boss') : null;
    return h('div', { class: 'interlude', role: 'dialog', 'aria-label': 'Wave cleared' },
      h('div', { class: 'interlude-box' },
        h('h2', {}, tutorial?.title ?? `${run.waveLabel.split(' of ')[0]} cleared!`),
        tutorial ? h('p', {}, tutorial.text) : null,
        h('p', {}, run.modifiers.some((modifier) => modifier.restPercent(1) === 0) ? 'No respite: your heroes press on without healing.' : `Survivors catch their breath and recover ${this.interlude.rest}% health.`),
        tutorial ? null : h('p', { class: 'muted' }, next),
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
