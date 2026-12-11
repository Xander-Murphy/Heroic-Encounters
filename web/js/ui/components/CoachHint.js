import { h } from '../dom.js';

/**
 * Tutorial hint bubbles (styles in combat.css), used by the combat tutorial
 * and the Armory tour. A floating bubble names the element it describes
 * (`selector`) and is moved beside it by placeCoachHint after each redraw;
 * an `inline` one sits in the page instead. `side` is 'above', 'below' or
 * 'right'; on the right, `beside` names a box to sit just right of (the
 * bubble lines up with `selector` inside it). `buttons` ([{ label, onClick }])
 * go before "Got it" (or `dismissLabel`).
 */
export function coachBubble({ text, side = 'below', selector = null, beside = null, dismissible = false, inline = false, buttons = [], dismissLabel = 'Got it', classes = null }, onDismiss = () => {}) {
  return h('div', {
    class: ['coach-hint', `coach-${side}`, inline && 'coach-inline placed', classes],
    role: 'status',
    dataset: inline ? {} : { selector, side, ...(beside ? { beside } : {}) },
  },
    h('p', {}, '🎓 ', text),
    buttons.length || dismissible
      ? h('div', { class: 'coach-actions' },
        buttons.map(({ label, onClick }) => h('button', { class: 'link', onclick: onClick }, label)),
        dismissible ? h('button', { class: 'link', onclick: onDismiss }, dismissLabel) : null)
      : null);
}

/**
 * Put the floating hint in `root` beside what it describes: above, below or
 * to the right of it as asked (another side when there's no room), and kept
 * inside `container` (which must be positioned).
 */
export function placeCoachHint(root, container) {
  const bubble = root.querySelector('.coach-hint:not(.coach-inline)');
  if (!bubble || !container) return;
  const anchor = root.querySelector(bubble.dataset.selector);
  if (!anchor) {
    bubble.hidden = true;
    return;
  }
  bubble.hidden = false;
  const box = container.getBoundingClientRect();
  const target = anchor.getBoundingClientRect();
  const gap = 12;
  bubble.classList.remove('coach-above', 'coach-below', 'coach-right');

  // To the right of the box, level with the anchor, when there's room (not on narrow screens)
  if (bubble.dataset.side === 'right') {
    const edge = (bubble.dataset.beside && root.querySelector(bubble.dataset.beside)) || anchor;
    const right = edge.getBoundingClientRect().right - box.left + gap;
    if (right + bubble.offsetWidth <= box.width) {
      const middle = target.top - box.top + target.height / 2;
      const top = Math.max(middle - bubble.offsetHeight / 2, 0);
      bubble.classList.add('coach-right');
      bubble.style.top = `${top}px`;
      bubble.style.left = `${right}px`;
      bubble.style.setProperty('--arrow-top', `${Math.min(Math.max(middle - top, 16), bubble.offsetHeight - 16)}px`);
      bubble.classList.add('placed');
      return;
    }
  }

  const above = target.top - box.top - bubble.offsetHeight - gap;
  const below = target.bottom - box.top + gap;
  const side = bubble.dataset.side === 'above' ? (above >= 0 ? 'above' : 'below') : 'below';
  const left = Math.min(Math.max(target.left - box.left + target.width / 2 - bubble.offsetWidth / 2, 0), Math.max(0, box.width - bubble.offsetWidth));
  bubble.classList.add(side === 'above' ? 'coach-above' : 'coach-below');
  bubble.style.top = `${side === 'above' ? above : below}px`;
  bubble.style.left = `${left}px`;
  // The arrow points at the middle of the anchor, wherever the bubble ended up
  bubble.style.setProperty('--arrow-left', `${Math.min(Math.max(target.left - box.left + target.width / 2 - left, 16), bubble.offsetWidth - 16)}px`);
  bubble.classList.add('placed');
}

/**
 * The current step of a step tour (Onboarding.js STEP_TOURS) as a bubble, or
 * null. `anchors` maps each step's anchor name to a selector; `refresh`
 * redraws the screen after Next / Skip; `side` and `beside(selector)` place it.
 */
export function tourBubble({ onboarding, tour, context, anchors, refresh, side = 'right', beside = (selector) => selector, actions = () => [] }) {
  const step = onboarding.tourStep(tour, context);
  if (!step) return null;
  const selector = anchors[step.anchor];
  const next = () => { onboarding.nextTourStep(tour); refresh(); };
  return coachBubble({
    text: step.text,
    selector,
    side,
    beside: beside(selector),
    // actions(step): extra buttons for a step, e.g. the Workshop's "Remix Koryne"
    buttons: [...actions(step), ...(step.last ? [] : [{ label: 'Next ➜', onClick: next }, { label: 'Skip', onClick: () => { onboarding.endTour(tour); refresh(); } }])],
    dismissible: step.last,
  }, next);
}

const shownHints = new WeakMap();

/**
 * After a screen redraws: place its hint (the screen's root must be
 * positioned) and, when the hint is new, scroll it into view if it's off screen.
 */
export function followCoachHint(root) {
  requestAnimationFrame(() => {
    placeCoachHint(root, root);
    const bubble = root.querySelector('.coach-hint.placed');
    if (bubble && bubble.textContent !== shownHints.get(root)) {
      shownHints.set(root, bubble.textContent);
      bubble.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  });
}
