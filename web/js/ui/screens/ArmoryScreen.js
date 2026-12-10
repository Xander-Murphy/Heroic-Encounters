import { ContentSource } from '../../content/ContentLibrary.js';
import { HERO_MAX_LEVEL } from '../../progression/HeroLevels.js';
import { h, plural } from '../dom.js';
import { Screen, screenHeader } from '../Screen.js';
import { characterCard } from '../components/Card.js';
import { heroLevelLine, openTrainingDialog, trainButton } from '../components/TrainingDialog.js';
import { tabsWithHelp } from '../components/Guide.js';
import { emptyState, tabs } from '../components/widgets.js';
import { coachBubble, placeCoachHint } from '../components/CoachHint.js';
import { ARMORY_GUIDE } from './screenGuides.js';

/**
 * Hero levels and skill points: every hero the player can use, with a Train
 * button. One tab for the built-in heroes, one for created and imported ones.
 *
 * On the first visit, a short tour (Onboarding.js ARMORY_HINTS) walks
 * through training one hero; leaving the Armory ends it.
 */
export class ArmoryScreen extends Screen {
  static nav = 'armory';
  static title = 'Armory';
  static guide = ARMORY_GUIDE;

  enter() {
    const { onboarding } = this.services;
    if (onboarding.shouldTourArmory) onboarding.startArmoryTour();
    this.tab = onboarding.armoryTourActive ? 'base' : (this.params.tab ?? 'base');
    this.listen('content.imported', () => this.refresh());
    if (onboarding.armoryTourActive) {
      this.tourHeroId = this.#heroToTrain();
      const onResize = () => placeCoachHint(this.root, this.root);
      window.addEventListener('resize', onResize);
      this.disposers.push(() => window.removeEventListener('resize', onResize), () => onboarding.endArmoryTour());
    }
  }

  /** After every redraw, move the tour's hint (if any) next to the hero it's about. */
  refresh() {
    const root = super.refresh();
    requestAnimationFrame(() => {
      placeCoachHint(this.root, this.root);
      // Bring each new tour hint into view (once, so the player can scroll away from it)
      const bubble = this.root.querySelector('.coach-hint.placed');
      if (bubble && bubble.textContent !== this.shownHint) {
        this.shownHint = bubble.textContent;
        bubble.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
    return root;
  }

  /** The built-in hero with the most skill points waiting (the tour trains them). */
  #heroToTrain() {
    const { library, progression, profile } = this.services;
    const heroes = progression.availableHeroes().filter((hero) => library.meta(hero.id).source === ContentSource.CORE);
    return heroes.reduce((best, hero) => (profile.unspentPoints(hero.id) > profile.unspentPoints(best.id) ? hero : best), heroes[0])?.id;
  }

  #tourContext(heroId, dialogOpen) {
    return { heroName: this.services.library.get(heroId).name, unspent: this.services.profile.unspentPoints(heroId), dialogOpen };
  }

  /** The tour's hint on the Armory itself, beside the hero to train. */
  #tourHint() {
    const { onboarding } = this.services;
    if (!this.tourHeroId || this.tab !== 'base' || this.dialogOpen) return null;
    const hint = onboarding.armoryHint(this.#tourContext(this.tourHeroId, false));
    if (!hint) return null;
    // Beside the hero's card, level with its Train button, so the page needn't scroll (below it when there's no room)
    const cell = `.roster-cell[data-hero="${this.tourHeroId}"]`;
    return coachBubble({ ...hint, selector: `${cell} .hero-progress button`, side: 'right', beside: cell }, () => {
      onboarding.dismissArmoryHint(hint.id);
      this.refresh();
    });
  }

  /** Training dialog options: during the tour, its hint and progress. */
  #dialogOptions(heroId) {
    const { onboarding } = this.services;
    if (!onboarding.armoryTourActive) return {};
    return {
      hint: ({ refresh }) => {
        const hint = onboarding.armoryHint(this.#tourContext(heroId, true));
        return hint ? coachBubble({ ...hint, inline: true, side: 'above' }, () => { onboarding.dismissArmoryHint(hint.id); refresh(); }) : null;
      },
      // The page's own hint goes while the dialog is open (the dialog has its own)
      onOpen: () => {
        this.dialogOpen = true;
        this.root.querySelector('.coach-hint')?.remove();
      },
      onTrain: () => onboarding.armoryEvent({ type: 'statTrained' }),
    };
  }

  /** After the training dialog closes: the page's hint can come back. */
  #dialogClosed() {
    this.dialogOpen = false;
    this.refresh();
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
      this.#tourHint(),
    ];
  }

  #heroCell(definition) {
    const { progression, profile } = this.services;
    return h('div', { class: 'roster-cell', dataset: { hero: definition.id } },
      characterCard(progression.createHero(definition.id), {
        onClick: () => openTrainingDialog(this.app, definition.id, this.#dialogOptions(definition.id)).then(() => this.#dialogClosed()),
        title: `Train ${definition.name}`,
      }),
      h('div', { class: 'hero-progress' },
        heroLevelLine(profile, definition.id),
        trainButton(this.app, definition.id, () => this.#dialogClosed(), this.#dialogOptions(definition.id))));
  }
}
