import { h, replaceChildren } from '../dom.js';

/**
 * Round-by-round battle log. One row of controls: a Current button that follows
 * the wave being fought, then a wave dropdown and a round dropdown for looking
 * back. Used small on the combat screen and large on the summary (which has no
 * Current button, since the fight is over).
 */
export class CombatLog {
  constructor({ entries, large = false, showLatest = true }) {
    this.entries = entries; // [{ wave, round, label, lines[] }]
    this.large = large;
    this.showLatest = showLatest;
    this.following = showLatest; // true: Current, showing the latest wave as it grows
    this.wave = 'all'; // 'all' or a wave number
    this.round = 'all'; // 'all' or an index into entries
    this.root = h('div', { class: ['combat-log-wrap', large && 'large'] });
  }

  setEntries(entries) {
    this.entries = entries;
    if (this.showLatest) this.following = true;
    return this.render();
  }

  #currentWave() {
    return this.entries.at(-1)?.wave ?? 0;
  }

  #followCurrent() {
    this.following = true;
    this.render();
  }

  #pickWave(value) {
    this.following = false;
    this.wave = value === 'all' ? 'all' : Number(value);
    this.round = 'all';
    this.render();
  }

  #pickRound(value) {
    this.following = false;
    this.round = value === 'all' ? 'all' : Number(value);
    this.render();
  }

  #waveName(wave) {
    const first = this.entries.find((entry) => entry.wave === wave);
    return first?.label.startsWith('Boss') ? 'Boss' : `Wave ${wave + 1}`;
  }

  #visible() {
    const { entries } = this;
    if (this.following) return entries.filter((entry) => entry.wave === this.#currentWave());
    if (this.round !== 'all') return [entries[this.round]].filter(Boolean);
    if (this.wave === 'all') return entries;
    return entries.filter((entry) => entry.wave === this.wave);
  }

  render() {
    // While following, the dropdowns show where Current is: the current wave, all its rounds
    const wave = this.following ? this.#currentWave() : this.wave;
    const round = this.following ? 'all' : this.round;

    const option = (value, label, selected) => h('option', { value: String(value), selected: selected || null }, label);
    const waves = [...new Set(this.entries.map((entry) => entry.wave))];
    const rounds = wave === 'all' ? [] : this.entries.map((entry, index) => ({ entry, index })).filter(({ entry }) => entry.wave === wave);

    const waveSelect = h('select', {
      class: 'log-select', 'aria-label': 'Wave', title: 'Choose a wave',
      onchange: (event) => this.#pickWave(event.target.value),
    },
    option('all', 'All waves', wave === 'all'),
    waves.map((value) => option(value, this.#waveName(value), wave === value)));

    const roundSelect = h('select', {
      class: 'log-select', 'aria-label': 'Round', title: wave === 'all' ? 'Choose a wave first' : 'Choose a round',
      disabled: wave === 'all' || null,
      onchange: (event) => this.#pickRound(event.target.value),
    },
    option('all', 'All rounds', round === 'all'),
    rounds.map(({ entry, index }) => option(index, `Round ${entry.round}`, round === index)));

    const log = h('div', { class: 'combat-log', role: 'log', 'aria-live': 'polite' },
      this.#visible().map((entry) => [
        h('div', { class: 'log-heading' }, `${this.#waveName(entry.wave)} · Round ${entry.round}`),
        entry.lines.map((line) => h('div', { class: 'log-line' }, line)),
      ]));

    replaceChildren(this.root,
      h('div', { class: 'log-controls' },
        this.showLatest ? h('button', {
          class: ['log-btn', 'log-current', this.following && 'active'],
          'aria-pressed': String(this.following),
          title: 'Follow the wave being fought',
          onclick: () => this.#followCurrent(),
        }, 'Current') : null,
        waveSelect,
        roundSelect),
      log,
    );
    if (this.following || (wave === 'all' && round === 'all')) requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
    return this.root;
  }
}
