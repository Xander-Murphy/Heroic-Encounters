import { h } from '../dom.js';
import { Screen } from '../Screen.js';
import { guideButton } from '../components/Guide.js';
import { goalList, levelBar, nextGoals } from '../components/widgets.js';
import { ROLE_ICONS } from '../themes.js';
import { ACCOUNT_UNLOCKS, ROLE_JOBS, TUTORIAL_RUN } from '../../progression/Onboarding.js';
import { Modal } from '../components/Modal.js';
import { coachBubble, placeCoachHint } from '../components/CoachHint.js';
import { RENOWN } from '../../progression/ProgressionService.js';
import { HOME_GUIDE } from './screenGuides.js';

/**
 * Landing screen: player progress, today's daily challenge, next goals and quick links.
 * New players are also offered the tutorial (see Onboarding.js).
 */
export class HomeScreen extends Screen {
  static nav = 'home';
  static guide = HOME_GUIDE;

  enter() {
    // After the page is on screen, so the pop-up opens over Home
    setTimeout(() => this.#promptTutorial(), 0);
    const onResize = () => placeCoachHint(this.root, this.root);
    window.addEventListener('resize', onResize);
    this.disposers.push(() => window.removeEventListener('resize', onResize));
  }

  /** After every redraw, move the Daily tour's hint (if any) next to what it describes, and into view when it's new. */
  refresh() {
    const root = super.refresh();
    requestAnimationFrame(() => {
      placeCoachHint(this.root, this.root);
      const bubble = this.root.querySelector('.coach-hint.placed');
      if (bubble && bubble.textContent !== this.shownHint) {
        this.shownHint = bubble.textContent;
        bubble.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
    return root;
  }

  /** The Daily Challenge tour's current step (see Onboarding.js DAILY_TOUR), beside the part of the panel it explains. */
  #dailyTourHint() {
    const { onboarding, library, progression } = this.services;
    if (!onboarding.showsDailyTour) return null;
    const daily = this.app.session.dailyChallenge();
    const modifier = daily.createModifier();
    const hint = onboarding.dailyTourHint({
      twist: modifier.label,
      trialHeroes: daily.heroIds.map((id) => library.get(id)).filter((hero) => !progression.isHeroAvailable(hero)).map((hero) => hero.name),
      reward: RENOWN.dailyWin,
    });
    if (!hint) return null;
    const anchors = { head: '.daily-panel h2', twist: '.daily-panel .modifier', team: '.daily-panel .daily-team', start: '.daily-panel .daily-start' };
    const next = () => { onboarding.nextDailyHint(); this.refresh(); };
    return coachBubble({
      text: hint.text,
      selector: anchors[hint.anchor],
      // Beside the Daily panel, level with what it explains, so the page needn't scroll (below it on narrow screens)
      side: 'right',
      beside: '.daily-panel',
      buttons: hint.last ? [] : [{ label: 'Next ➜', onClick: next }, { label: 'Skip', onClick: () => { onboarding.endDailyTour(); this.refresh(); } }],
      dismissible: hint.last,
    }, next);
  }

  render() {
    const { profile } = this.services;
    const run = this.app.session.run;
    // A run in progress takes the place of the tagline and the Play button, so the page
    // is no taller with it than without it (a separate banner pushed the panels down).
    const active = run && !run.isOver;
    return [
      h('div', { class: 'hero-banner' },
        h('h1', { class: 'title' }, 'Heroic Encounters'),
        active
          ? h('p', { class: 'tagline resume-line' }, '⚔️ Your party is still in ', h('b', {}, run.dungeon.name), ` (${run.waveLabel}).`)
          : h('p', { class: 'tagline' }, 'Build a party of three. Brave the dungeon. Share your legends.'),
        h('div', { class: 'row' },
          active
            ? [
              h('button', { class: 'primary big', onclick: () => this.app.navigate('combat') }, '⚔️ Resume run'),
              h('button', { class: 'danger', onclick: () => this.#abandon() }, '🏳️ Abandon run'),
            ]
            : h('button', { class: 'primary big', onclick: () => this.app.navigate('play') }, '⚔️ Play'),
          guideButton(HOME_GUIDE, '📖 How to play'))),
      this.#onboardingPanel(),
      h('div', { class: 'home-grid' },
        h('div', { class: 'panel' }, h('h2', {}, 'Your journey', this.help('journey')), levelBar(profile, { prompt: this.#signInLinks() }), this.#records()),
        // The Daily Challenge: hidden without an account; with one, shown locked until its level (see Onboarding.js)
        this.services.onboarding.showsDaily ? this.#dailyPanel() : null,
        h('div', { class: 'panel' }, h('h2', {}, 'Next goals', this.help('goals')), goalList(nextGoals(this.services))),
        // Creating and sharing need an account (the Workshop and Community are locked without one)
        this.services.onboarding.hasAccount ? this.#createPanel() : null),
      this.#dailyTourHint(),
    ];
  }

  /** Creating and sharing: hidden without an account, locked until the Workshop's level. */
  #createPanel() {
    return this.#withLock(this.services.onboarding.featureLock('workshop'), h('div', { class: 'panel' },
          h('h2', {}, 'Make it yours', this.help('create')),
          h('p', {}, 'Design heroes, monsters and whole dungeons, then send them to friends with a share string or community code.'),
          h('div', { class: 'row-left' },
            h('button', { onclick: () => this.app.navigate('edit-hero') }, '🦸 Create a hero'),
            h('button', { onclick: () => this.app.navigate('edit-dungeon') }, '🏰 Build a dungeon'),
            h('button', { onclick: () => this.app.navigate('community') }, '📥 Import from a friend'))));
  }

  /**
   * Lock a panel the way locked hero cards look: its real content greyed out
   * under a padlock and "Reach level N". Clicking it explains the lock. No lock → the panel as it is.
   */
  #withLock(lock, panel) {
    if (!lock) return panel;
    const content = h('div', { class: 'feature-locked-content', inert: '' }, ...panel.childNodes);
    panel.classList.add('feature-locked');
    panel.append(content, h('button', {
      class: 'tcg-lock feature-lock',
      title: `${lock.renownToGo} renown to go`,
      'aria-label': `${lock.name}, locked until level ${lock.level}`,
      onclick: () => this.app.showLevelLock(lock),
    }, h('span', { 'aria-hidden': 'true' }, '🔒'), h('small', {}, `Reach level ${lock.level}`)));
    return panel;
  }

  /**
   * The next onboarding step (see Onboarding.js): the tutorial until the first
   * win, then creating an account. The tutorial offer hides while the tutorial
   * run is in progress: the Resume button above covers that.
   */
  #onboardingPanel() {
    const { onboarding } = this.services;
    const run = this.app.session.run;
    if (onboarding.stage === 'account') {
      // Straight to the form (the pop-up already made the pitch); offline, the pop-up explains why not
      const online = this.services.api.available;
      return h('div', { class: 'callout tutorial-callout account-callout' },
        h('span', {}, '🔓 ', h('b', {}, "There's more to discover."), ` Create a free account to unlock ${ACCOUNT_UNLOCKS}, and keep your progress safe.`),
        h('div', { class: 'row-left' },
          h('button', {
            class: 'primary',
            onclick: () => (online ? this.app.openSignIn('register') : this.app.promptAccount(`Create a free account to unlock ${ACCOUNT_UNLOCKS}.`)),
          }, 'Create a free account'),
          online ? h('button', { class: 'link', onclick: () => this.app.openSignIn('login') }, 'Sign in') : null));
    }
    if (!onboarding.offersTutorial || (run && !run.isOver && run.tags.tutorial)) return null;
    return h('div', { class: 'callout tutorial-callout' },
      h('span', {}, '🎓 ', h('b', {}, 'New here?'), ' Your adventure starts with the tutorial: a ready-made party of a tank, a damage dealer and a healer takes on the first dungeon.'),
      h('button', { class: 'primary', onclick: () => this.#startTutorial() }, 'Play the tutorial'));
  }

  /** Shown once, the first time a new player reaches Home: play the tutorial now, or explore first. */
  async #promptTutorial() {
    const { onboarding, library } = this.services;
    // Not over a share link being imported, or a run that's already going
    if (this.app.current !== this || !onboarding.shouldPromptTutorial || this.app.session.hasActiveRun) return;
    if (/^#(import|code)=/.test(location.hash)) return;
    const dungeon = library.get(TUTORIAL_RUN.dungeonId);
    const choice = await new Modal({
      title: 'Welcome to Heroic Encounters!',
      body: h('div', { class: 'tutorial-prompt' },
        h('p', {}, 'Lead a party of three heroes through monster-filled dungeons, one round at a time. The tutorial gives you a ready-made party:'),
        h('ul', { class: 'tutorial-heroes' }, TUTORIAL_RUN.heroIds.map((id) => {
          const hero = library.get(id);
          return h('li', { class: 'tutorial-hero' },
            h('span', { class: 'mini-portrait', 'aria-hidden': 'true' }, hero.portrait),
            h('b', {}, hero.name),
            h('small', { class: 'muted' }, `${ROLE_ICONS[hero.role] ?? ''} ${hero.role}: ${ROLE_JOBS[hero.role] ?? ''}`));
        })),
        h('p', { class: 'muted' }, `First stop: ${dungeon.icon} ${dungeon.name}. Your first run is the tutorial; rather look around first? Start it from Home or Play whenever you're ready.`)),
      actions: [
        { label: 'Look around first', value: 'explore' },
        { label: '⚔️ Play the tutorial', value: 'play', primary: true },
      ],
    }).open();
    onboarding.tutorialPrompted(choice ?? 'explore');
    if (choice === 'play') this.#startTutorial();
  }

  async #startTutorial() {
    if (!await this.app.confirmReplaceRun()) return;
    this.app.session.startTutorial();
    this.app.navigate('combat');
  }

  /**
   * Signed out (with the server reachable): "Sign in or create an account" where the
   * player's name goes, so the prompt adds no height to the page. Otherwise null (the name).
   */
  #signInLinks() {
    const { api, account } = this.services;
    if (account.user || !api.available) return null;
    return h('div', { class: 'level-signin' },
      h('button', { class: 'link', onclick: () => this.app.openSignIn('login') }, 'Sign in'),
      h('span', { class: 'muted' }, 'or'),
      h('button', { class: 'link', onclick: () => this.app.openSignIn('register') }, 'create an account'));
  }

  async #abandon() {
    if (!await this.app.abandonRun()) return;
    this.app.toaster.show('Run abandoned.', { icon: '🏳️' });
    this.focusAfterRefresh = '.hero-banner .primary';
    this.refresh();
  }

  #records() {
    const { profile } = this.services;
    return h('div', { class: 'stat-row' },
      h('div', { class: 'stat' }, h('b', {}, profile.stat('runsWon')), h('small', {}, 'dungeons cleared')),
      h('div', { class: 'stat' }, h('b', {}, profile.stat('enemiesDefeated')), h('small', {}, 'enemies defeated')),
      this.services.onboarding.canPlayDaily ? h('div', { class: 'stat' }, h('b', {}, profile.currentStreak()), h('small', {}, 'day streak 🔥')) : null);
  }

  #dailyPanel() {
    const { library, profile, progression } = this.services;
    const daily = this.app.session.dailyChallenge();
    const dungeon = library.get(daily.dungeonId);
    const modifier = daily.createModifier();
    const won = profile.hasWonDaily(daily.key);
    const streak = profile.currentStreak();

    // Before its level, today's challenge shows greyed out under a lock
    return this.#withLock(this.services.onboarding.featureLock('daily'), h('div', { class: ['panel', 'daily-panel', won && 'done'] },
      h('div', { class: 'daily-head' }, h('h2', {}, '📅 Daily Challenge', this.help('daily')), h('span', { class: 'muted' }, daily.key)),
      h('p', {}, h('b', {}, `${dungeon.icon} ${dungeon.name}`), ' with a fixed team — the same for every player today.'),
      h('div', { class: 'modifier' }, h('b', {}, modifier.label), ': ', modifier.description),
      h('div', { class: 'daily-team' }, daily.heroIds.map((id) => {
        const hero = library.get(id);
        const locked = !progression.isHeroAvailable(hero);
        return h('div', { class: 'mini-hero', title: locked ? 'Not unlocked yet — try them out today!' : hero.name },
          h('span', { class: 'mini-portrait' }, hero.portrait), h('small', {}, hero.name), locked ? h('small', { class: 'pill pill-info' }, 'Trial') : null);
      })),
      h('p', { class: 'muted' }, won
        ? `Completed today ✓ — come back tomorrow to keep your ${streak}-day streak.`
        : streak ? `Win today to extend your ${streak}-day streak! (+75 renown)` : 'Win to start a streak. (+75 renown)'),
      h('button', {
        class: ['daily-start', won ? '' : 'primary'],
        onclick: async () => {
          if (!await this.app.confirmReplaceRun()) return;
          this.services.onboarding.endDailyTour(); // taking the challenge ends the tour
          this.app.session.startDaily();
          this.app.navigate('combat');
        },
      }, won ? 'Play again (bonus already claimed)' : 'Take the challenge')));
  }
}
