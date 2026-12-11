import { ContentSource } from '../../content/ContentLibrary.js';
import { h, plural, scrollToElement } from '../dom.js';
import { Screen, screenHeader } from '../Screen.js';
import { characterCard } from '../components/Card.js';
import { trainButton } from '../components/TrainingDialog.js';
import { tabsWithHelp } from '../components/Guide.js';
import { emptyState, tabs } from '../components/widgets.js';
import { ROLE_ICONS } from '../themes.js';
import { ROLE_JOBS, TUTORIAL_RUN } from '../../progression/Onboarding.js';
import { PLAY_GUIDE } from './screenGuides.js';

const TEAM_SIZE = 3;

/**
 * Pick three heroes and a dungeon, then start the run. A new player's first
 * run is the tutorial (see Onboarding.js), so until they win it this screen
 * leads into the tutorial instead.
 */
export class PlayScreen extends Screen {
  static nav = 'play';
  static title = 'Play';
  static guide = PLAY_GUIDE;

  enter() {
    const available = new Set(this.services.progression.availableHeroes().map((hero) => hero.id));
    // Only the player's own picks from an earlier visit (see GameSession.playTeam), never a run's party
    this.team = this.app.session.playTeam.filter((id) => available.has(id));
    const lastDungeon = this.services.library.get(this.app.session.playDungeonId);
    this.dungeonId = lastDungeon && this.services.progression.isDungeonAvailable(lastDungeon) ? lastDungeon.id : null;
    this.filter = 'all';
    this.listen('content.imported', () => this.refresh());
  }

  render() {
    if (this.services.onboarding.requiresTutorial) return this.#tutorialFirst();
    return [
      screenHeader(['Choose your party', this.help('party')], 'Pick three heroes — mix damage, defense and healing — then choose a dungeon.', this.guideActions()),
      this.#teamStrip(),
      this.#roster(),
      h('h2', { id: 'choose-dungeon', class: 'dungeon-heading' }, 'Choose a dungeon', this.help('dungeons')),
      this.#dungeons(),
      h('div', { class: 'sticky-start' }, this.#startButton()),
    ];
  }

  /** Until the player wins the tutorial: its ready-made party, and the button to play (or continue) it. */
  #tutorialFirst() {
    const { library } = this.services;
    const { session } = this.app;
    const inTutorial = session.hasActiveRun && session.run.tags.tutorial;
    const dungeon = library.get(TUTORIAL_RUN.dungeonId);
    return [
      screenHeader('Start with the tutorial', 'Your first run is a short guided one. Win it and you\'ll choose your own party and dungeon here.'),
      h('div', { class: 'panel tutorial-first' },
        h('p', {}, `A ready-made party takes on ${dungeon.icon} ${dungeon.name}: one gentle wave, then its boss. Hints show you what to do each step of the way.`),
        h('ul', { class: 'tutorial-heroes' }, TUTORIAL_RUN.heroIds.map((id) => {
          const hero = library.get(id);
          return h('li', { class: 'tutorial-hero' },
            h('span', { class: 'mini-portrait', 'aria-hidden': 'true' }, hero.portrait),
            h('b', {}, hero.name),
            h('small', { class: 'muted' }, `${ROLE_ICONS[hero.role] ?? ''} ${hero.role}: ${ROLE_JOBS[hero.role] ?? ''}`));
        })),
        h('button', {
          class: 'primary big',
          onclick: async () => {
            if (!inTutorial) {
              if (!await this.app.confirmReplaceRun()) return;
              session.startTutorial();
            }
            this.app.navigate('combat');
          },
        }, inTutorial ? '⚔️ Continue the tutorial' : '⚔️ Play the tutorial')),
    ];
  }

  #toggle(id) {
    const index = this.team.indexOf(id);
    if (index >= 0) this.team.splice(index, 1);
    else if (this.team.length < TEAM_SIZE) this.team.push(id);
    else this.app.toaster.show('Your party is full. Click a chosen hero to swap them out.', { icon: 'ℹ️' });
    this.app.session.playTeam = [...this.team];
    this.refresh();
  }

  #teamStrip() {
    const { library } = this.services;
    const slots = Array.from({ length: TEAM_SIZE }, (_, index) => {
      const hero = library.get(this.team[index]);
      return hero
        ? h('button', { class: 'team-slot filled', onclick: () => this.#toggle(hero.id), title: 'Remove from party' },
          h('span', { class: 'mini-portrait' }, hero.portrait), h('span', {}, hero.name), h('small', { class: 'muted' }, `${ROLE_ICONS[hero.role] ?? ''} ${hero.role}`))
        : h('div', { class: 'team-slot' }, h('span', { class: 'mini-portrait muted' }, '＋'), h('small', { class: 'muted' }, 'Empty slot'));
    });
    return h('div', { class: 'team-strip', 'aria-label': `Party ${this.team.length} of ${TEAM_SIZE}` }, slots);
  }

  #roster() {
    const { library, progression, profile } = this.services;
    const all = library.heroes();
    const sources = {
      all: () => true,
      core: (hero) => library.meta(hero.id).source === ContentSource.CORE,
      created: (hero) => library.meta(hero.id).source === ContentSource.CREATED,
      imported: (hero) => library.meta(hero.id).source === ContentSource.IMPORTED,
    };
    const shown = all.filter(sources[this.filter]);
    const selectedDungeon = library.get(this.dungeonId);
    const count = (key) => all.filter(sources[key]).length;

    const cards = shown.map((definition) => {
      const hero = progression.createHero(definition.id);
      const available = progression.isHeroAvailable(definition);
      const position = this.team.indexOf(definition.id);
      const mastery = profile.masteryFor(definition.id);
      const meta = library.meta(definition.id);
      return h('div', { class: 'roster-cell' },
        characterCard(hero, {
          classes: [position >= 0 && 'in-team'].filter(Boolean).join(' '),
          onClick: available ? () => this.#toggle(definition.id) : null,
          locked: !available,
          lockText: available ? null : progression.heroRequirement(definition),
          badge: position >= 0 ? { text: position + 1, title: 'Party slot' } : mastery ? { text: mastery.icon, title: `${mastery.label} mastery` } : null,
        }),
        meta.source !== ContentSource.CORE
          ? h('small', { class: 'card-caption' }, meta.source === ContentSource.IMPORTED ? `by ${definition.author || meta.origin?.author || 'a friend'}` : 'Your creation')
          : null,
        available && selectedDungeon && !progression.heroFitsDungeon(definition, selectedDungeon)
          ? h('small', { class: 'card-caption warning' }, `Too strong for ${selectedDungeon.name}`)
          : null,
        available ? h('div', { class: 'hero-progress' },
          h('small', { class: 'card-caption' }, `Level ${profile.heroLevel(definition.id)}`),
          profile.unspentPoints(definition.id) > 0 && this.services.onboarding.canTrain ? trainButton(this.app, definition.id, () => this.refresh()) : null) : null);
    });

    return h('div', {},
      tabsWithHelp(tabs([
        { id: 'all', label: 'All', count: count('all') },
        { id: 'core', label: 'Built-in', count: count('core') },
        { id: 'created', label: 'Mine', count: count('created') },
        { id: 'imported', label: 'Imported', count: count('imported') },
      ], this.filter, (id) => { this.filter = id; this.refresh(); }), this.help('heroes')),
      cards.length
        ? h('div', { class: 'card-grid' }, cards)
        : emptyState('🦸', 'No heroes here yet', this.filter === 'imported' ? 'Import heroes from friends on the Community page.' : 'Design your own in the Workshop.',
          h('button', { onclick: () => this.app.navigate(this.filter === 'imported' ? 'community' : 'edit-hero') }, this.filter === 'imported' ? 'Go to Community' : 'Create a hero')));
  }

  #dungeons() {
    const { library, profile, progression } = this.services;
    return h('div', { class: 'dungeon-grid' }, library.dungeons().map((dungeon) => {
      const playable = library.isPlayable(dungeon);
      const unlocked = progression.isDungeonAvailable(dungeon);
      const meta = library.meta(dungeon.id);
      const record = profile.dungeonRecord(dungeon.id);
      const boss = library.get(dungeon.boss);
      return h('button', {
        class: ['dungeon-card', `theme-${dungeon.theme}`, this.dungeonId === dungeon.id && 'selected', !unlocked && 'locked'],
        disabled: !playable || !unlocked,
        'aria-pressed': String(this.dungeonId === dungeon.id),
        onclick: () => { this.dungeonId = dungeon.id; this.app.session.playDungeonId = dungeon.id; this.refresh(); },
      },
      h('div', { class: 'dungeon-icon' }, unlocked ? dungeon.icon : '🔒'),
      h('div', { class: 'dungeon-info' },
        h('b', {}, dungeon.name),
        h('div', { class: 'stars', title: `Difficulty ${dungeon.difficulty}` }, '★'.repeat(dungeon.difficulty), h('span', { class: 'muted' }, '★'.repeat(5 - dungeon.difficulty))),
        h('p', {}, dungeon.description),
        h('small', { class: 'muted' }, `${plural(dungeon.waves.length, 'wave')} · Boss: ${boss?.name ?? 'missing!'}`),
        meta.source !== ContentSource.CORE ? h('small', { class: 'muted' }, meta.source === ContentSource.IMPORTED ? ` · by ${dungeon.author || meta.origin?.author || 'a friend'}` : ' · your dungeon') : null,
        unlocked ? null : h('div', { class: 'lock-requirement' }, `🔒 ${progression.unlocks.requirement(dungeon)} to unlock`),
        unlocked && meta.source === ContentSource.CORE ? h('small', { class: 'muted' }, 'Built-in heroes, or custom heroes rated Fair or below') : null,
        record.runs ? h('div', { class: 'record' }, `Cleared ${record.wins}/${record.runs}`, record.bestRounds ? ` · best ${record.bestRounds} rounds` : '') : null,
        playable ? null : h('div', { class: 'warning' }, `Missing ${plural(library.missingDependencies(dungeon).length, 'enemy', 'enemies')} — re-import it from its creator.`)));
    }));
  }

  /**
   * The sticky button at the bottom always says what to do next. Once the
   * party is full but no dungeon is chosen, it lights up and takes the player
   * down to the dungeons, since a greyed-out "Choose a dungeon" went unnoticed.
   */
  #startButton() {
    const missing = TEAM_SIZE - this.team.length;
    if (missing > 0) {
      return h('button', { class: 'primary big', disabled: true }, `Choose ${missing} more ${missing === 1 ? 'hero' : 'heroes'}`);
    }
    const dungeon = this.services.library.get(this.dungeonId);
    if (!dungeon || !this.services.library.isPlayable(dungeon) || !this.services.progression.isDungeonAvailable(dungeon)) {
      return h('button', { class: 'primary big next-step', onclick: () => this.#showDungeons() }, 'Choose a dungeon ↓');
    }
    const problem = this.services.progression.partyProblem(dungeon, this.team);
    if (problem) return h('button', { class: 'primary big', disabled: true, title: problem }, problem);
    return h('button', {
      class: 'primary big',
      onclick: async () => {
        if (!await this.app.confirmReplaceRun()) return;
        this.app.session.startRun({ dungeonId: this.dungeonId, heroIds: this.team });
        this.app.navigate('combat');
      },
    }, `⚔️ Enter ${dungeon.name}`);
  }

  /** Scroll to the dungeon list, flash it, and move keyboard focus into it. */
  #showDungeons() {
    const heading = this.root.querySelector('#choose-dungeon');
    const grid = this.root.querySelector('.dungeon-grid');
    if (!heading || !grid) return;
    // Follows the game's Animations setting, not just the system one
    scrollToElement(heading, { smooth: !this.app.animator.reduced });
    grid.classList.remove('flash');
    void grid.offsetWidth; // restart the animation if it is clicked twice
    grid.classList.add('flash');
    grid.addEventListener('animationend', () => grid.classList.remove('flash'), { once: true });
    grid.querySelector('.dungeon-card:not([disabled])')?.focus({ preventScroll: true });
  }
}
