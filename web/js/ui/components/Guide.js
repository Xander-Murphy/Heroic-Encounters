import { h } from '../dom.js';
import { Modal } from './Modal.js';
import { attachTooltip } from './Tooltip.js';

/**
 * Page help, written once and shown two ways: a short tooltip on the ? beside
 * a heading, and the full step-by-step guide behind the "How it works" button.
 *
 * A guide looks like:
 *   {
 *     title:  'How the hero editor works',      // the dialog title
 *     intro:  { title, points },                // the first step
 *     topics: { key: { title, tip, steps } },   // one step each, in this order
 *     finish: 'Start building',                 // the last step's button
 *   }
 * A topic with a `tip` can have a ? (helpIcon). One without is a guide step only.
 */

/** A ? that explains one topic on hover or keyboard focus. */
export function helpIcon(guide, topic) {
  const help = guide?.topics[topic];
  if (!help?.tip) return null;
  const icon = h('span', {
    class: 'help-icon',
    tabindex: '0',
    role: 'img',
    'aria-label': `About ${help.title}: ${help.tip}`,
    // Inside a <summary> or a button, a click would fold the section or press it; the ? is only for reading
    onclick: (event) => { event.preventDefault(); event.stopPropagation(); },
  }, '?');
  return attachTooltip(icon, () => h('div', {}, h('div', { class: 'tip-title' }, help.title), h('div', {}, help.tip)));
}

/** The steps of a guide: the intro, then every topic in order. */
export function guideSteps(guide) {
  return [guide.intro, ...Object.values(guide.topics).map(({ title, steps }) => ({ title, points: steps }))];
}

/** The step-by-step guide, in a dialog with Back / Next. */
export function openGuide(guide) {
  const steps = guideSteps(guide);
  let step = 0;
  return new Modal({
    title: guide.title,
    body: (close) => {
      const root = h('div', { class: 'guide' });
      const render = () => {
        const { title, points } = steps[step];
        const last = step === steps.length - 1;
        root.replaceChildren(
          h('div', { class: 'guide-progress', 'aria-hidden': 'true' }, steps.map((_, index) => h('span', { class: ['guide-dot', index === step && 'current'] }))),
          h('small', { class: 'muted' }, `Step ${step + 1} of ${steps.length}`),
          h('h3', {}, title),
          h('ul', { class: 'guide-points' }, points.map((point) => h('li', {}, point))),
          h('div', { class: 'guide-nav' },
            h('button', { type: 'button', disabled: step === 0, onclick: () => { step -= 1; render(); } }, '← Back'),
            h('button', { type: 'button', class: 'primary', onclick: () => { if (last) close(); else { step += 1; render(); } } }, last ? guide.finish ?? 'Got it' : 'Next →')));
        root.querySelector('.guide-nav .primary').focus();
      };
      render();
      queueMicrotask(() => root.querySelector('.guide-nav .primary')?.focus()); // once the dialog is open
      return root;
    },
  }).open();
}

/** The "How it works" button that opens a guide. */
export function guideButton(guide, label = '📖 How it works') {
  return h('button', { type: 'button', onclick: () => openGuide(guide) }, label);
}

/** A tab bar with a ? after it that explains the tab that is open. */
export function tabsWithHelp(tabBar, icon) {
  return icon ? h('div', { class: 'tabs-with-help' }, tabBar, icon) : tabBar;
}
