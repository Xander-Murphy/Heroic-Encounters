import { canTrain, statBonuses, TRAINABLE_STATS } from '../../progression/HeroLevels.js';
import { h, plural } from '../dom.js';
import { Modal } from './Modal.js';
import { progressBar } from './widgets.js';

/** Level and experience for one hero, e.g. "Level 3" with a bar to the next level. */
export function heroLevelLine(profile, heroId) {
  const { level, intoLevel, needed } = profile.heroLevelInfo(heroId);
  return h('div', { class: 'hero-level' },
    h('div', { class: 'hero-level-head' }, h('b', {}, `Level ${level}`),
      h('small', { class: 'muted' }, needed ? `${intoLevel} / ${needed} XP` : 'Max level')),
    needed ? progressBar(intoLevel, needed, 'Experience to next level') : null);
}

/** "Train" button that says how many points are waiting. */
export function trainButton(app, heroId, onChange, dialogOptions = {}) {
  const unspent = app.services.profile.unspentPoints(heroId);
  return h('button', {
    class: ['small', unspent > 0 && 'primary'],
    onclick: (event) => {
      event.stopPropagation(); // the button can sit inside a clickable card
      openTrainingDialog(app, heroId, dialogOptions).then(onChange);
    },
  }, unspent > 0 ? `⬆️ Train (${unspent})` : 'Train');
}

/**
 * Spend a hero's skill points. Each click spends a point at once and saves;
 * "Reset" gives every point back for free.
 *
 * Options, for the Armory tour: `hint({ unspent, refresh })` returns an
 * element shown above the stats (or null); `onOpen()` runs as the dialog
 * opens; `onTrain()` after a point is spent.
 */
export function openTrainingDialog(app, heroId, { hint = null, onOpen = null, onTrain = null } = {}) {
  onOpen?.();
  const { library, profile, progression } = app.services;
  const base = library.instantiate(heroId);
  const baseValues = { health: base.maxHealth, attack: base.attack, speed: base.speed, defense: base.defense };
  const body = h('div', { class: 'training' });

  const render = () => {
    const points = profile.heroPoints(heroId);
    const bonus = statBonuses(points);
    const level = profile.heroLevel(heroId);
    const unspent = profile.unspentPoints(heroId);
    body.replaceChildren(
      h('div', { class: 'training-hero' }, h('span', { class: 'mini-portrait' }, base.portrait), heroLevelLine(profile, heroId)),
      h('p', { class: unspent ? 'celebrate' : 'muted' }, unspent
        ? `${plural(unspent, 'skill point')} to spend.`
        : level > 1 ? 'All skill points spent. Each level gives one more.' : 'Heroes earn a skill point each time they level up. Play runs to earn experience.'),
      hint?.({ unspent, refresh: render }) ?? null,
      h('ul', { class: 'training-stats' }, TRAINABLE_STATS.map((stat) => {
        const spent = points[stat.id] ?? 0;
        const total = baseValues[stat.id] + (bonus[stat.id] ?? 0);
        return h('li', {},
          h('span', { class: 'training-label' }, `${stat.icon} ${stat.label}`),
          h('span', { class: 'training-value' }, h('b', {}, total), spent ? h('small', { class: 'muted' }, ` (+${bonus[stat.id]})`) : null),
          h('span', { class: 'training-pips', 'aria-label': `${spent} of ${stat.maxPoints} points` },
            '●'.repeat(spent), h('span', { class: 'muted' }, '○'.repeat(stat.maxPoints - spent))),
          h('button', {
            class: 'small',
            disabled: !canTrain(points, level, stat.id),
            'aria-label': `Spend a point on ${stat.label} (+${stat.perPoint})`,
            onclick: () => { progression.trainStat(heroId, stat.id); onTrain?.(); render(); },
          }, `+${stat.perPoint}`));
      })),
      h('button', {
        class: 'small',
        disabled: Object.keys(points).length === 0,
        onclick: () => { progression.resetHeroPoints(heroId); render(); },
      }, '↺ Reset points (free)'));
  };
  render();

  return new Modal({ title: `Train ${base.name}`, body, actions: [{ label: 'Done', value: true, primary: true }] }).open();
}
