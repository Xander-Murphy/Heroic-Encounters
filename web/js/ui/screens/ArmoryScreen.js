import { ContentSource } from '../../content/ContentLibrary.js';
import { HERO_MAX_LEVEL } from '../../progression/HeroLevels.js';
import { h, plural } from '../dom.js';
import { Screen, screenHeader } from '../Screen.js';
import { characterCard } from '../components/Card.js';
import { heroLevelLine, openTrainingDialog, trainButton } from '../components/TrainingDialog.js';
import { tabsWithHelp } from '../components/Guide.js';
import { emptyState, tabs } from '../components/widgets.js';
import { ARMORY_GUIDE } from './screenGuides.js';

/**
 * Hero levels and skill points: every hero the player can use, with a Train
 * button. One tab for the built-in heroes, one for created and imported ones.
 */
export class ArmoryScreen extends Screen {
  static nav = 'armory';
  static title = 'Armory';
  static guide = ARMORY_GUIDE;

  enter() {
    this.tab = this.params.tab ?? 'base';
    this.listen('content.imported', () => this.refresh());
  }

  render() {
    const { library, progression, profile } = this.services;
    const available = progression.availableHeroes();
    const builtIn = available.filter((hero) => library.meta(hero.id).source === ContentSource.CORE);
    const own = available.filter((hero) => library.meta(hero.id).source !== ContentSource.CORE);
    const locked = library.heroes({ source: ContentSource.CORE }).length - builtIn.length;
    const waitingIn = (heroes) => heroes.reduce((sum, hero) => sum + profile.unspentPoints(hero.id), 0);
    const waiting = waitingIn(available);
    const tabLabel = (label, heroes) => (waitingIn(heroes) ? `${label} ⬆️` : label);

    return [
      screenHeader(['Armory', this.help('levels')], `Heroes earn experience from every run and a skill point each level, up to level ${HERO_MAX_LEVEL}. Spend points to train their stats.`, this.guideActions()),
      waiting ? h('p', { class: 'celebrate' }, `⬆️ ${plural(waiting, 'skill point')} waiting to be spent.`) : null,
      tabsWithHelp(tabs([
        { id: 'base', label: tabLabel('Base heroes', builtIn), count: builtIn.length },
        { id: 'external', label: tabLabel('Created & imported', own), count: own.length },
      ], this.tab, (id) => { this.tab = id; this.refresh(); }), this.help('heroes')),
      this.tab === 'base'
        ? [h('div', { class: 'card-grid' }, builtIn.map((hero) => this.#heroCell(hero))),
          locked ? h('p', { class: 'muted' }, `${plural(locked, 'more hero', 'more heroes')} to unlock — see Profile → Heroes.`) : null]
        : own.length
          ? h('div', { class: 'card-grid' }, own.map((hero) => this.#heroCell(hero)))
          : emptyState('🛠️', 'No created or imported heroes yet', 'Heroes you make in the Workshop or import from friends level up too.',
            h('button', { onclick: () => this.app.navigate('edit-hero') }, 'Create a hero')),
    ];
  }

  #heroCell(definition) {
    const { progression, profile } = this.services;
    return h('div', { class: 'roster-cell' },
      characterCard(progression.createHero(definition.id), {
        onClick: () => openTrainingDialog(this.app, definition.id).then(() => this.refresh()),
        title: `Train ${definition.name}`,
      }),
      h('div', { class: 'hero-progress' },
        heroLevelLine(profile, definition.id),
        trainButton(this.app, definition.id, () => this.refresh())));
  }
}
