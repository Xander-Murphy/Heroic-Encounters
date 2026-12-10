import { copyToClipboard, h, percent } from '../dom.js';
import { Screen, screenHeader } from '../Screen.js';
import { Modal } from '../components/Modal.js';
import { showRecoveryCode } from '../components/RecoveryCode.js';
import { tabs } from '../components/widgets.js';

const ACCOUNT_MODES = {
  login: {
    title: 'Account',
    intro: 'Sign in to save your progress and creations online, play on any device, and publish to the community. Anything already in this browser is added to the account.',
    submitLabel: 'Sign in',
  },
  register: {
    title: 'Account',
    intro: 'Create a free account to keep your progress online, play on any device, and publish to the community. No email needed: you\'ll get a recovery code instead, in case you forget your password.',
    submitLabel: 'Create account',
  },
  reset: {
    title: 'Forgot your password?',
    intro: 'Enter your username, the recovery code you saved when you made the account, and a new password.',
    submitLabel: 'Set new password',
  },
};

/** Account, accessibility, analytics consent, save backup and the server's key metrics. */
export class SettingsScreen extends Screen {
  static nav = 'settings';
  static title = 'Settings';

  enter() {
    this.busy = false;
    // 'login' | 'register' | 'reset' (forgot password). Other screens can open a mode with { account: 'register' }.
    this.accountMode = ACCOUNT_MODES[this.params.account] ? this.params.account : 'login';
    this.showPassword = false;
    // Kept across re-renders (e.g. when metrics arrive) so typing isn't wiped.
    this.usernameInput = h('input', { type: 'text', id: 'account-username', name: 'username', autocomplete: 'username', maxlength: 24, required: true, autocapitalize: 'none', spellcheck: 'false', 'aria-describedby': 'account-username-hint' });
    this.passwordInput = h('input', { type: 'password', id: 'account-password', name: 'password', minlength: 8, maxlength: 200, required: true });
    this.recoveryInput = h('input', { type: 'text', id: 'account-recovery', name: 'recovery-code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: 40, placeholder: 'XXXX-XXXX-XXXX-XXXX' });
    if (this.params.account) this.focusAfterRefresh = '#account-username';
    this.listen('account.changed', () => this.refresh());
    this.listen('account.synced', () => this.refresh());
    this.listen('server.status', () => this.#loadMetrics());
    this.metrics = null;
    this.#loadMetrics();
  }

  #loadMetrics() {
    if (!this.services.api.available) return;
    this.services.api.metricsSummary().then((summary) => { this.metrics = summary; this.refresh(); }).catch(() => {});
  }

  render() {
    const { settings, saveSettings } = this.services;

    return [
      screenHeader('Settings'),
      h('div', { class: 'settings-grid' },
        this.#accountPanel(),

        h('section', { class: 'panel' },
          h('h2', {}, 'Display'),
          h('label', { class: 'field' }, 'Animations',
            h('select', { onchange: (event) => saveSettings({ motion: event.target.value }) },
              h('option', { value: 'system', selected: settings.motion === 'system' }, 'Follow my system setting'),
              h('option', { value: 'full', selected: settings.motion === 'full' }, 'Full animations'),
              h('option', { value: 'reduced', selected: settings.motion === 'reduced' }, 'Reduced motion'))),
          h('label', { class: 'field' }, 'Combat speed',
            h('select', { onchange: (event) => saveSettings({ animationSpeed: Number(event.target.value) }) },
              [[0.75, 'Relaxed'], [1, 'Normal'], [1.6, 'Fast'], [2.5, 'Very fast']].map(([value, label]) => h('option', { value, selected: settings.animationSpeed === value }, label))))),

        h('section', { class: 'panel' },
          h('h2', {}, 'Privacy'),
          h('label', { class: 'check' },
            h('input', { type: 'checkbox', checked: settings.shareAnalytics, onchange: (event) => saveSettings({ shareAnalytics: event.target.checked }) }),
            'Share anonymous gameplay statistics with the community server'),
          h('p', { class: 'muted' }, 'Only event names like "run finished" with numbers such as rounds taken, tied to a random install id. No names, no content, no tracking across sites. It helps balance the game and decide what to build next.')),

        h('section', { class: 'panel' },
          h('h2', {}, 'Backup & devices'),
          h('p', {}, 'Your progress and every hero, enemy and dungeon you made or imported live in this browser (and in your account, if you\'re signed in). Make a backup string to move them without an account or keep them safe.'),
          h('div', { class: 'row-left' },
            h('button', { onclick: () => this.#exportSave() }, '📤 Copy backup'),
            h('button', { onclick: () => this.#importSave() }, '📥 Restore backup')),
          h('hr'),
          h('button', { class: 'danger', onclick: () => this.#reset() }, 'Reset all progress')),

        this.metrics ? this.#metricsPanel() : null),
    ];
  }

  #accountPanel() {
    const { api, account } = this.services;
    const user = account.user;
    if (!api.available) {
      return h('section', { class: 'panel' },
        h('h2', {}, 'Account'),
        h('p', { class: 'muted' }, api.connecting
          ? 'Connecting to the community server… It sleeps when nobody has played for a while and can take up to a minute to wake up.'
          : user
          ? `Signed in as ${user.username}, but the community server isn't reachable. Your progress is saved here and will sync when you're back online.`
          : 'Accounts need the community server, which isn\'t reachable right now. You can keep playing; progress is saved in this browser.'));
    }

    if (user) {
      const synced = account.lastSyncedAt ? `Last synced ${new Date(account.lastSyncedAt).toLocaleString()}.` : 'Not synced yet.';
      return h('section', { class: 'panel' },
        h('h2', {}, 'Account'),
        h('p', {}, 'Signed in as ', h('b', {}, user.username), '. Your progress and creations sync to your account automatically, so you can pick up on any device.'),
        h('p', { class: 'muted' }, synced),
        this.#recoveryNote(user),
        h('div', { class: 'row-left' },
          h('button', { disabled: this.busy, onclick: () => this.#accountAction(async () => {
            const ok = await account.sync();
            this.app.toaster.show(ok ? 'Progress synced.' : 'Could not sync right now.', { icon: ok ? '☁️' : '🔌', tone: ok ? 'good' : 'info' });
          }) }, '☁️ Sync now'),
          h('button', { disabled: this.busy, onclick: () => this.#accountAction(async () => {
            await account.logout();
            this.app.toaster.show('Signed out. Your progress stays in this browser.', { icon: '👋' });
          }) }, 'Sign out')));
    }

    const mode = this.accountMode;
    const { usernameInput: username, passwordInput: password, recoveryInput: recovery } = this;
    // Password managers offer a generated password for new-password and fill a saved one for current-password.
    password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    password.type = this.showPassword ? 'text' : 'password';
    recovery.required = mode === 'reset';

    const submit = () => this.#accountAction(async () => {
      const name = username.value.trim();
      if (mode === 'login') {
        const user = await account.login(name, password.value);
        password.value = '';
        this.app.toaster.show(`Signed in as ${user.username}.`, { icon: '🔑', tone: 'good' });
        return;
      }
      const { user, recoveryCode } = mode === 'register'
        ? await account.register(name, password.value)
        : await account.resetPassword(name, recovery.value, password.value);
      password.value = '';
      recovery.value = '';
      this.accountMode = 'login';
      // An older server sends no code; the account panel then offers to make one.
      if (recoveryCode) await showRecoveryCode({ username: user.username, code: recoveryCode, reason: mode === 'register' ? 'new' : 'reset' });
      this.app.toaster.show(mode === 'register' ? `Welcome, ${user.username}! Your progress now saves to your account.` : `Password changed. Signed in as ${user.username}.`, { icon: '🔑', tone: 'good' });
    });

    const switchTo = (next) => {
      this.accountMode = next;
      this.focusAfterRefresh = '#account-username';
      this.refresh();
    };

    const { title, intro, submitLabel } = ACCOUNT_MODES[mode];
    return h('form', {
      class: 'panel account-form',
      'aria-labelledby': 'account-heading',
      onsubmit: (event) => {
        event.preventDefault();
        submit();
      },
    },
    h('h2', { id: 'account-heading' }, title),
    mode === 'reset' ? null : tabs([{ id: 'login', label: 'Sign in' }, { id: 'register', label: 'Create account' }], mode, switchTo),
    h('p', {}, intro),
    h('div', { class: 'field' },
      h('label', { for: 'account-username' }, 'Username'), username,
      h('small', { id: 'account-username-hint', class: 'muted' }, mode === 'register' ? '3–24 letters, numbers, - or _.' : '')),
    mode === 'reset' ? h('div', { class: 'field' },
      h('label', { for: 'account-recovery' }, 'Recovery code'), recovery,
      h('small', { class: 'muted' }, 'The code you saved when you made the account.')) : null,
    h('div', { class: 'field' },
      h('label', { for: 'account-password' }, mode === 'login' ? 'Password' : 'New password (at least 8 characters)'),
      h('div', { class: 'password-field' },
        password,
        h('button', {
          type: 'button',
          class: 'password-toggle',
          'aria-label': this.showPassword ? 'Hide password' : 'Show password',
          'aria-pressed': String(this.showPassword),
          'aria-controls': 'account-password',
          onclick: () => { this.showPassword = !this.showPassword; this.focusAfterRefresh = '#account-password'; this.refresh(); },
        }, this.showPassword ? 'Hide' : 'Show'))),
    h('div', { class: 'row-left' },
      h('button', { class: 'primary', type: 'submit', disabled: this.busy }, submitLabel),
      mode === 'login' ? h('button', { type: 'button', class: 'link', onclick: () => switchTo('reset') }, 'Forgot password?') : null,
      mode === 'reset' ? h('button', { type: 'button', class: 'link', onclick: () => switchTo('login') }, '← Back to sign in') : null));
  }

  /** Signed-in accounts without a recovery code (made before codes existed) are nudged to make one. */
  #recoveryNote(user) {
    const missing = !user.hasRecoveryCode;
    return h('div', { class: missing ? 'callout' : '' },
      missing ? h('p', {}, h('b', {}, 'No recovery code yet. '), 'If you forget your password there is no way back in. Make a recovery code and keep it safe.') : null,
      h('button', { class: missing ? 'primary' : 'link', disabled: this.busy, onclick: () => this.#replaceRecoveryCode(user) },
        missing ? '🔑 Make a recovery code' : 'Lost your recovery code? Make a new one'));
  }

  async #replaceRecoveryCode(user) {
    const password = h('input', { type: 'password', autocomplete: 'current-password', id: 'recovery-password', required: true });
    const confirmed = await new Modal({
      title: 'Make a new recovery code',
      body: h('div', {},
        h('p', {}, 'Enter your password to make a new recovery code. Any earlier code will stop working.'),
        h('div', { class: 'field' }, h('label', { for: 'recovery-password' }, 'Password'), password)),
      actions: [{ label: 'Cancel', value: false }, { label: 'Make code', value: true, primary: true }],
    }).open();
    if (!confirmed) return;
    await this.#accountAction(async () => {
      const code = await this.services.account.newRecoveryCode(password.value);
      await showRecoveryCode({ username: user.username, code, reason: 'replaced' });
    });
  }

  async #accountAction(task) {
    this.busy = true;
    this.refresh();
    try {
      await task();
    } catch (error) {
      this.app.toaster.error(error.message);
    }
    this.busy = false;
    this.refresh();
  }

  #metricsPanel() {
    const metrics = this.metrics;
    const row = (label, value) => h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, value));
    const peak = Math.max(1, ...metrics.dailyActiveLast7.map((day) => day.players));
    return h('section', { class: 'panel wide' },
      h('h2', {}, '📈 Game metrics'),
      h('p', { class: 'muted' }, 'The key metrics from the business plan, from anonymous statistics.'),
      h('div', { class: 'metrics-layout' },
        h('table', { class: 'stats-table' }, h('tbody', {},
          row('Players (all time)', metrics.players),
          row('Daily active players', metrics.dailyActive),
          row('Return rate after 1 day', percent(metrics.returnRate1Day)),
          row('Return rate after 7 days', percent(metrics.returnRate7Day)),
          row('Run completion (reached boss)', percent(metrics.runCompletion)),
          row('Heroes unlocked per player', metrics.heroesUnlockedPerPlayer?.toFixed(1) ?? '—'),
          row('Created / shared / imported', `${metrics.contentCreated} / ${metrics.contentShared} / ${metrics.contentImported}`))),
        h('div', { class: 'mini-chart', role: 'img', 'aria-label': `Daily active players, last 7 days: ${metrics.dailyActiveLast7.map((day) => day.players).join(', ')}` },
          metrics.dailyActiveLast7.map((day) => h('div', { class: 'bar-col', title: `${day.day}: ${day.players}` },
            h('span', { class: 'bar-value' }, day.players),
            h('div', { class: 'bar', style: { height: `${(100 * day.players) / peak}%` } }),
            h('small', {}, day.day.slice(5)))))));
  }

  async #exportSave() {
    const text = await this.services.saveTransfer.exportSave();
    const copied = await copyToClipboard(text);
    await new Modal({
      title: 'Your backup',
      body: h('div', {}, h('p', {}, copied ? 'Copied to your clipboard. Keep it somewhere safe.' : 'Copy this text and keep it somewhere safe.'),
        h('textarea', { class: 'share-string', rows: 6, readonly: true, value: text, onfocus: (event) => event.target.select() })),
      actions: [{ label: 'Done', value: true }],
    }).open();
  }

  async #importSave() {
    const area = h('textarea', { class: 'share-string', rows: 6, placeholder: 'Paste a backup string' });
    const confirmed = await new Modal({
      title: 'Restore a backup',
      body: h('div', {}, h('p', { class: 'warning' }, 'This replaces the progress and content in this browser.'), area),
      actions: [{ label: 'Cancel', value: false }, { label: 'Restore', value: true, danger: true }],
    }).open();
    if (!confirmed) return;
    try {
      await this.services.saveTransfer.importSave(area.value);
      location.reload();
    } catch (error) {
      this.app.toaster.error(error.message);
    }
  }

  async #reset() {
    const signedIn = Boolean(this.services.account.user);
    const sure = await Modal.confirm('Reset everything?', signedIn
      ? 'You\'ll be signed out, and your level, achievements and content will be deleted from this browser. Your account keeps its copy: sign in again to get it back.'
      : 'Your level, achievements, and every hero, enemy and dungeon you made or imported will be deleted from this browser. Make a backup first if you might want them back.', { confirmLabel: 'Delete everything', danger: true });
    if (!sure) return;
    if (signedIn) await this.services.account.logout();
    ['profile', 'library', 'library-deleted', 'settings', 'account'].forEach((key) => this.services.adapter.remove(key));
    location.reload();
  }
}
