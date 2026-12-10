import { Animator } from './components/Animator.js';
import { Modal } from './components/Modal.js';
import { openImportDialog } from './components/ShareDialogs.js';
import { Toaster } from './components/Toast.js';
import { hideTooltip } from './components/Tooltip.js';
import { h } from './dom.js';
import { GameSession } from './GameSession.js';
import { ArmoryScreen } from './screens/ArmoryScreen.js';
import { CombatScreen } from './screens/CombatScreen.js';
import { CommunityScreen } from './screens/CommunityScreen.js';
import { HomeScreen } from './screens/HomeScreen.js';
import { PlayScreen } from './screens/PlayScreen.js';
import { ProfileScreen } from './screens/ProfileScreen.js';
import { SettingsScreen } from './screens/SettingsScreen.js';
import { SummaryScreen } from './screens/SummaryScreen.js';
import { WorkshopScreen } from './screens/WorkshopScreen.js';
import { DungeonEditorScreen } from './workshop/DungeonEditorScreen.js';
import { EnemyEditorScreen } from './workshop/EnemyEditorScreen.js';
import { HeroEditorScreen } from './workshop/HeroEditorScreen.js';

const SCREENS = Object.freeze({
  home: HomeScreen,
  play: PlayScreen,
  combat: CombatScreen,
  summary: SummaryScreen,
  workshop: WorkshopScreen,
  'edit-hero': HeroEditorScreen,
  'edit-enemy': EnemyEditorScreen,
  'edit-dungeon': DungeonEditorScreen,
  armory: ArmoryScreen,
  community: CommunityScreen,
  profile: ProfileScreen,
  settings: SettingsScreen,
});

const NAV = [
  { id: 'home', label: 'Home', icon: '🏠' },
  { id: 'play', label: 'Play', icon: '⚔️' },
  { id: 'armory', label: 'Armory', icon: '🛖' },
  { id: 'workshop', label: 'Workshop', icon: '🛠️' },
  { id: 'community', label: 'Community', icon: '🌐' },
  { id: 'profile', label: 'Profile', icon: '🏅' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
];

/**
 * The application shell: navigation, the current screen, toasts and
 * cross-screen helpers (session, animator). Screens are looked up in a
 * registry, so adding a screen never changes the navigation logic.
 */
export class App {
  constructor({ services, root }) {
    this.services = services;
    this.root = root;
    this.session = new GameSession(services);
    this.toaster = new Toaster();
    this.animator = new Animator({ getSettings: () => services.settings });
    // Lets the CSS follow the Animations setting ('system' | 'full' | 'reduced')
    const applyMotion = () => { document.documentElement.dataset.motion = services.settings.motion; };
    applyMotion();
    services.events.on('settings.changed', applyMotion);
    this.current = null;
    this.navButtons = new Map();

    this.main = h('main', { id: 'main', tabindex: '-1' });
    this.status = h('span', { class: 'server-status', title: 'Community server' });
    this.signInButton = h('button', { class: 'header-signin', hidden: true, 'aria-label': 'Sign in or create an account', onclick: () => this.openSignIn() },
      h('span', { 'aria-hidden': 'true' }, '🔑'), h('span', { class: 'signin-label' }, ' Sign in'));
    root.replaceChildren(this.#buildHeader(), this.main);
  }

  async start() {
    const { services } = this;
    this.#wireNotifications();

    const welcome = services.progression.startSession();
    if (welcome.renown) this.toaster.show(`+${welcome.renown} renown for coming back today.`, { icon: '🌅', tone: 'good' });
    // A run left in progress (page refreshed or tab closed) comes back; Home offers to resume it.
    this.session.restore();

    // Closing the tab or reloading with unsaved edits asks first (the browser shows its own prompt).
    window.addEventListener('beforeunload', (event) => {
      if (this.current?.hasUnsavedChanges?.()) event.preventDefault();
    });

    window.addEventListener('popstate', (event) => {
      const state = event.state;
      if (state?.screen && SCREENS[state.screen]) this.navigate(state.screen, state.params ?? {}, { fromHistory: true });
    });
    window.addEventListener('hashchange', () => this.#checkImportHash());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        services.analytics.flush();
        services.account.flush();
      }
    });

    this.navigate('home', {}, { replace: true });
    services.events.emit('session.start', {});

    await this.connect();
    this.#checkImportHash();
    window.addEventListener('online', () => { if (!services.api.available) this.connect(); });
  }

  /** Reach the community server (waking it up if needed), then start syncing. */
  async connect() {
    const { services } = this;
    const health = services.api.checkHealth();
    this.#updateServerStatus();
    await health;
    this.#updateServerStatus();
    services.events.emit('server.status', { online: services.api.available });
    services.analytics.flush();
    services.account.sync();
  }

  /**
   * Show a screen. The current screen can veto leaving with confirmLeave(),
   * returning false or a Promise of false (e.g. the editor asking about
   * unsaved changes); in that case nothing changes.
   */
  navigate(screenId, params = {}, options = {}) {
    if (!SCREENS[screenId]) throw new Error(`Unknown screen: ${screenId}`);
    const verdict = this.current?.confirmLeave ? this.current.confirmLeave(screenId) : true;
    if (verdict instanceof Promise) {
      return verdict.then((ok) => (ok ? this.#show(screenId, params, options) : this.#stay(options)));
    }
    return verdict ? this.#show(screenId, params, options) : this.#stay(options);
  }

  #show(screenId, params, { fromHistory = false, replace = false } = {}) {
    const ScreenClass = SCREENS[screenId];
    hideTooltip();
    this.current?.leave();
    const screen = new ScreenClass(this, params);
    this.current = screen;
    screen.enter();
    this.main.replaceChildren(screen.refresh());

    for (const [id, button] of this.navButtons) {
      button.classList.toggle('active', id === ScreenClass.nav);
      button.setAttribute('aria-current', id === ScreenClass.nav ? 'page' : 'false');
    }
    document.title = ScreenClass.title ? `${ScreenClass.title} · Heroic Encounters` : 'Heroic Encounters';
    window.scrollTo({ top: 0 });

    // Move focus into the new page (so screen readers announce it and Tab starts there),
    // or wherever the screen asked; not on the first page load, which starts at the top.
    if (!replace) {
      const wanted = screen.focusAfterRefresh && screen.root.querySelector(screen.focusAfterRefresh);
      (wanted ?? this.main).focus({ preventScroll: true });
    }
    screen.focusAfterRefresh = null;

    const serializable = Object.fromEntries(Object.entries(params).filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value)));
    if (ScreenClass.historyEnabled) this.historyEntry = { screen: screenId, params: serializable };
    if (!fromHistory && ScreenClass.historyEnabled) {
      const method = replace ? 'replaceState' : 'pushState';
      history[method](this.historyEntry, '', location.pathname + location.search);
    }
    return true;
  }

  /** Leaving was cancelled. If it came from the browser's Back button, put the history entry back. */
  #stay({ fromHistory = false } = {}) {
    if (fromHistory && this.historyEntry) history.pushState(this.historyEntry, '', location.pathname + location.search);
    return false;
  }

  /**
   * Before starting a new run: if one is still in progress, ask whether to
   * abandon it (it ends as a loss, like retreating). Resolves true to go ahead.
   */
  async confirmReplaceRun() {
    if (!this.session.hasActiveRun) return true;
    const { run } = this.session;
    return this.abandonRun(
      `Your party is still in ${run.dungeon.name} (${run.waveLabel}). Starting a new run throws that one away: you won't earn any renown or experience from it.`);
  }

  /**
   * Ask, then throw away the run in progress. Unlike retreating in combat (a loss that
   * keeps what was earned), an abandoned run is not scored: no renown, experience or
   * summary. Resolves true if it was abandoned, false if the player kept it.
   */
  async abandonRun(message = null) {
    const { session } = this;
    if (!session.hasActiveRun) return true;
    const { run } = session;
    const sure = await Modal.confirm('Abandon your current run?',
      message ?? `Your party's run in ${run.dungeon.name} (${run.waveLabel}) will be thrown away. You won't earn any renown or experience from it. To keep what you've earned, resume the run and retreat instead.`,
      { confirmLabel: 'Abandon it', cancelLabel: 'Keep it', danger: true });
    if (!sure) return false;
    session.endRun();
    return true;
  }

  /** Re-render the current screen (e.g. after content changes). */
  refresh() {
    this.current?.refresh();
  }

  async importFromText(text) {
    const report = await openImportDialog(this, text);
    if (report) this.refresh();
    return report;
  }

  #buildHeader() {
    const nav = h('nav', { class: 'main-nav', 'aria-label': 'Main' }, NAV.map((item) => {
      const button = h('button', { class: 'nav-btn', onclick: () => this.navigate(item.id) }, h('span', { class: 'nav-icon', 'aria-hidden': 'true' }, item.icon), h('span', { class: 'nav-label' }, item.label));
      this.navButtons.set(item.id, button);
      return button;
    }));
    return h('header', { class: 'app-header' },
      h('a', { class: 'skip-link', href: '#main' }, 'Skip to content'),
      h('button', { class: 'brand', onclick: () => this.navigate('home') }, h('span', { class: 'brand-mark' }, '⚔️'), h('span', {}, 'Heroic Encounters')),
      nav,
      this.status,
      this.signInButton);
  }

  /** Go to the account form in Settings ('login' or 'register'), with the cursor in it. */
  openSignIn(mode = 'login') {
    return this.navigate('settings', { account: mode });
  }

  /** A "sign in to share" prompt for screens, or null when signed in or the server is unreachable. */
  signInPrompt(text) {
    const { api, account } = this.services;
    if (account.user || !api.available) return null;
    return h('div', { class: 'callout' },
      h('span', {}, text),
      h('div', { class: 'row-left' },
        h('button', { class: 'primary', onclick: () => this.openSignIn('register') }, 'Create a free account'),
        h('button', { onclick: () => this.openSignIn('login') }, 'Sign in')));
  }

  #updateServerStatus() {
    const { available: online, connecting } = this.services.api;
    const user = this.services.account.user;
    this.status.className = `server-status ${online ? 'online' : 'offline'}`;
    this.signInButton.hidden = !online || Boolean(user);
    if (connecting) {
      this.status.textContent = '● Connecting…';
      this.status.title = 'Waking up the community server. This can take up to a minute; you can play in the meantime.';
    } else {
      const local = this.services.devServer && !this.services.api.baseUrl ? ' (local dev)' : '';
      this.status.textContent = online ? `● Online${local}${user ? ` · ${user.username}` : ''}` : '● Offline';
      this.status.title = online ? 'Connected to the community server' : 'Playing offline — community features need the server, everything else works';
    }
    this.refresh();
  }

  #wireNotifications() {
    const { events } = this.services;
    events.on('achievement.unlocked', ({ name, icon }) => this.toaster.show(name, { icon, title: 'Achievement unlocked', tone: 'gold' }));
    events.on('hero.unlocked', ({ name }) => this.toaster.show(`${name} has joined your roster!`, { icon: '🎉', title: 'New hero', tone: 'gold', duration: 5000 }));
    events.on('level.up', ({ level }) => this.toaster.show(`You reached level ${level}.`, { icon: '⭐', title: 'Level up', tone: 'gold' }));
    events.on('account.changed', () => this.#updateServerStatus());
    events.on('account.synced', ({ changed }) => {
      // Progress from another device arrived; redraw, but never in the middle of a fight.
      if (changed && !(this.current instanceof CombatScreen)) this.refresh();
    });
    events.on('account.syncFailed', ({ expired }) => {
      if (expired) this.toaster.show('You were signed out. Sign in again in Settings to keep syncing.', { icon: '🔑', tone: 'info' });
    });
  }

  #checkImportHash() {
    const match = location.hash.match(/^#(import|code)=(.+)$/);
    if (!match) return;
    const text = decodeURIComponent(match[2]);
    history.replaceState(history.state, '', location.pathname + location.search);
    this.importFromText(text);
  }
}
