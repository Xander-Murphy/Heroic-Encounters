import { Animator } from './components/Animator.js';
import { Modal } from './components/Modal.js';
import { openImportDialog } from './components/ShareDialogs.js';
import { Toaster } from './components/Toast.js';
import { hideTooltip } from './components/Tooltip.js';
import { OPEN_WITH_ACCOUNT } from '../progression/Onboarding.js';
import { coachBubble, placeCoachHint } from './components/CoachHint.js';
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
    this.header = this.#buildHeader();
    root.replaceChildren(this.header, this.main);
    this.#updateMenu();
    window.addEventListener('resize', () => placeCoachHint(this.header, this.header));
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
    // Without an account only Home and Play open; some features also wait for a level (see Onboarding.js)
    const lock = this.services.onboarding.lockFor(screenId);
    if (lock?.type === 'account') {
      const label = NAV.find((item) => item.id === screenId)?.label;
      this.promptAccount(`${label ? `The ${label}` : 'This page'} opens up once you have a free account, along with the rest of the menu.`);
      return this.#stay(options);
    }
    if (lock?.type === 'tutorial') {
      this.showTutorialLock(lock);
      return this.#stay(options);
    }
    if (lock) {
      this.showLevelLock(lock);
      return this.#stay(options);
    }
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
    this.#updateMenuInvite();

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
      const button = h('button', { class: 'nav-btn', dataset: { nav: item.id }, onclick: () => this.navigate(item.id) },
        h('span', { class: 'nav-icon', 'aria-hidden': 'true' }, item.icon), h('span', { class: 'nav-label' }, item.label),
        h('span', { class: 'nav-lock', 'aria-hidden': 'true', hidden: true }));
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

  /**
   * Ask a player without an account to make one (it opens the full menu).
   * Offline, explains that accounts need the server. Resolves true if they went to the form.
   */
  async promptAccount(message, { title = 'Create a free account' } = {}) {
    const online = this.services.api.available;
    const go = await new Modal({
      title,
      body: h('div', {},
        h('p', {}, message),
        h('p', { class: 'muted' }, online
          ? "It only takes a username and password, no email. Your progress so far comes with you, and it's saved online so you can play on any device."
          : "The community server can't be reached right now, so accounts can't be made. Try again when you're back online.")),
      actions: online
        ? [{ label: 'Not now', value: false }, { label: 'I have an account', value: 'login' }, { label: 'Create a free account', value: true, primary: true }]
        : [{ label: 'OK', value: false, primary: true }],
    }).open();
    if (go) this.openSignIn(go === 'login' ? 'login' : 'register');
    return Boolean(go);
  }

  /** Explain a tutorial lock (from Onboarding.lockFor), with a way into the tutorial. */
  async showTutorialLock({ name, icon }) {
    const play = await new Modal({
      title: `🔒 ${icon} ${name} opens after the tutorial`,
      body: h('p', {}, `Win the tutorial run to open your ${name}: your level, records, achievements and heroes.`),
      actions: [{ label: 'OK', value: false }, { label: '🎓 Go to the tutorial', value: true, primary: true }],
    }).open();
    if (play) this.navigate('play');
  }

  /** Explain a level lock (from Onboarding.lockFor/featureLock): which level, and how much renown to go. */
  async showLevelLock({ name, icon, level, renownToGo }) {
    const { profile } = this.services;
    const play = await new Modal({
      title: `🔒 ${icon} ${name} unlocks at level ${level}`,
      body: h('div', {},
        h('p', {}, `You're level ${profile.level}. Earn ${renownToGo} more renown to reach level ${level}.`),
        h('p', { class: 'muted' }, 'Every run earns renown: for each enemy defeated, each wave cleared and each boss beaten, and more in harder dungeons.')),
      actions: [{ label: 'OK', value: false }, { label: '⚔️ Play', value: true, primary: true }],
    }).open();
    if (play) this.navigate('play');
  }

  /**
   * Show only the menu items this player can use, with a lock and the level on
   * ones that are still to come; leave a screen they've lost access to (signed out).
   */
  #updateMenu() {
    const { onboarding } = this.services;
    for (const [id, button] of this.navButtons) {
      button.hidden = !onboarding.inMenu(id);
      const lock = onboarding.lockFor(id);
      // Level and tutorial locks show in the menu; without an account the item is hidden instead
      const shown = lock?.type === 'level' || lock?.type === 'tutorial' ? lock : null;
      const until = shown?.type === 'level' ? `level ${shown.level}` : 'the tutorial is won';
      const label = NAV.find((item) => item.id === id).label;
      button.classList.toggle('locked', Boolean(shown));
      button.querySelector('.nav-lock').hidden = !shown;
      button.querySelector('.nav-lock').textContent = !shown ? '' : shown.type === 'level' ? `🔒 Lv ${shown.level}` : '🔒 Tutorial';
      button.title = shown ? `${label} is locked until ${until}` : '';
      button.setAttribute('aria-label', shown ? `${label}, locked until ${until}` : label);
    }
    const currentId = Object.keys(SCREENS).find((id) => this.current instanceof SCREENS[id]);
    if (currentId && !onboarding.canOpen(currentId)) this.navigate('home', {}, { replace: true });
    if (this.header) this.#updateMenuInvite();
  }

  /**
   * Once the Armory, Workshop or Community opens, a bubble under its menu
   * button invites the player in for its tour (see Onboarding.js), one at a
   * time, until they go or choose "Later". Not on that screen, or mid-fight.
   */
  #updateMenuInvite() {
    this.header.querySelector('.menu-invite')?.remove();
    const invite = this.services.onboarding.menuInvite;
    if (!invite || this.current instanceof CombatScreen || this.current?.constructor.nav === invite.id || this.navButtons.get(invite.id).hidden) return;
    const label = NAV.find((item) => item.id === invite.id);
    this.header.append(coachBubble({
      text: invite.text,
      selector: `.nav-btn[data-nav="${invite.id}"]`,
      side: 'below',
      classes: 'menu-invite',
      buttons: [{ label: `${label.icon} Visit the ${label.label}`, onClick: () => this.navigate(invite.id) }],
      dismissible: true,
      dismissLabel: 'Later',
    }, () => {
      this.services.onboarding.hideMenuInvite(invite.id);
      this.#updateMenuInvite();
      this.current?.refresh(); // a tour waiting for the invite (the Daily one on Home) can show now
    }));
    requestAnimationFrame(() => placeCoachHint(this.header, this.header));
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
    events.on('level.up', ({ level }) => {
      this.toaster.show(`You reached level ${level}.`, { icon: '⭐', title: 'Level up', tone: 'gold' });
      // Features that open at this level (see Onboarding.js)
      for (const feature of this.services.onboarding.featuresAtLevel(level)) {
        this.toaster.show(`The ${feature.name} is open!`, { icon: feature.icon, title: 'Unlocked', tone: 'gold', duration: 5000 });
      }
      this.#updateMenu();
    });
    events.on('account.changed', () => {
      const hadFullMenu = [...this.navButtons.values()].every((button) => !button.hidden);
      this.#updateMenu();
      this.#updateServerStatus();
      const hasFullMenu = [...this.navButtons.values()].every((button) => !button.hidden);
      if (hasFullMenu && !hadFullMenu) {
        const upcoming = this.services.onboarding.upcomingFeatures();
        // Grouped by level: "the Daily Challenge (level 3) and the Workshop and Community (level 5)"
        const levels = [...new Set(upcoming.map((lock) => lock.level))];
        const listOf = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]);
        const next = levels.length
          ? ` Level up to unlock ${listOf(levels.map((level) => `the ${listOf(upcoming.filter((lock) => lock.level === level).map((lock) => lock.name))} (level ${level})`))}.`
          : '';
        const now = this.services.onboarding.requiresTutorial ? `Win the tutorial to open ${OPEN_WITH_ACCOUNT}.` : `Now open: ${OPEN_WITH_ACCOUNT}.`;
        this.toaster.show(`${now}${next}`, { icon: '🔓', title: 'Unlocked', tone: 'gold', duration: 6000 });
      }
    });
    // A finished tour makes way for the next menu invite (see Onboarding.js)
    events.on('tour.done', () => this.#updateMenuInvite());
    // Winning the tutorial opens the screens waiting for it (see Onboarding.js)
    events.on('run.finished', () => {
      const wasLocked = this.navButtons.get('profile').classList.contains('locked');
      this.#updateMenu();
      if (wasLocked && !this.services.onboarding.lockFor('profile')) this.toaster.show('Your Profile is open!', { icon: '🏅', title: 'Unlocked', tone: 'gold', duration: 5000 });
    });
    events.on('account.synced', ({ changed }) => {
      if (changed) this.#updateMenu(); // levels earned on another device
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
