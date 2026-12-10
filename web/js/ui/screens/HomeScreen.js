import { h } from '../dom.js';
import { Screen } from '../Screen.js';
import { guideButton } from '../components/Guide.js';
import { goalList, levelBar, nextGoals } from '../components/widgets.js';
import { HOME_GUIDE } from './screenGuides.js';

/** Landing screen: player progress, today's daily challenge, next goals and quick links. */
export class HomeScreen extends Screen {
  static nav = 'home';
  static guide = HOME_GUIDE;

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
      h('div', { class: 'home-grid' },
        h('div', { class: 'panel' }, h('h2', {}, 'Your journey', this.help('journey')), levelBar(profile, { prompt: this.#signInLinks() }), this.#records()),
        this.#dailyPanel(),
        h('div', { class: 'panel' }, h('h2', {}, 'Next goals', this.help('goals')), goalList(nextGoals(this.services))),
        h('div', { class: 'panel' },
          h('h2', {}, 'Make it yours', this.help('create')),
          h('p', {}, 'Design heroes, monsters and whole dungeons, then send them to friends with a share string or community code.'),
          h('div', { class: 'row-left' },
            h('button', { onclick: () => this.app.navigate('edit-hero') }, '🦸 Create a hero'),
            h('button', { onclick: () => this.app.navigate('edit-dungeon') }, '🏰 Build a dungeon'),
            h('button', { onclick: () => this.app.navigate('community') }, '📥 Import from a friend')))),
    ];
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
      h('div', { class: 'stat' }, h('b', {}, profile.currentStreak()), h('small', {}, 'day streak 🔥')));
  }

  #dailyPanel() {
    const { library, profile, progression } = this.services;
    const daily = this.app.session.dailyChallenge();
    const dungeon = library.get(daily.dungeonId);
    const modifier = daily.createModifier();
    const won = profile.hasWonDaily(daily.key);
    const streak = profile.currentStreak();

    return h('div', { class: ['panel', 'daily-panel', won && 'done'] },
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
        class: won ? '' : 'primary',
        onclick: async () => {
          if (!await this.app.confirmReplaceRun()) return;
          this.app.session.startDaily();
          this.app.navigate('combat');
        },
      }, won ? 'Play again (bonus already claimed)' : 'Take the challenge'));
  }
}
