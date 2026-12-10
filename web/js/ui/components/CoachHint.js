import { h } from '../dom.js';

/**
 * Tutorial hint bubbles (styles in combat.css), used by the combat tutorial
 * and the Armory tour. A floating bubble names the element it describes
 * (`selector`) and is moved beside it by placeCoachHint after each redraw;
 * an `inline` one sits in the page instead. `buttons` ([{ label, onClick }])
 * go before "Got it" (or `dismissLabel`).
 */
export function coachBubble({ text, side = 'below', selector = null, dismissible = false, inline = false, buttons = [], dismissLabel = 'Got it', classes = null }, onDismiss = () => {}) {
  return h('div', {
    class: ['coach-hint', `coach-${side}`, inline && 'coach-inline placed', classes],
    role: 'status',
    dataset: inline ? {} : { selector, side },
  },
    h('p', {}, '🎓 ', text),
    buttons.length || dismissible
      ? h('div', { class: 'coach-actions' },
        buttons.map(({ label, onClick }) => h('button', { class: 'link', onclick: onClick }, label)),
        dismissible ? h('button', { class: 'link', onclick: onDismiss }, dismissLabel) : null)
      : null);
}

/**
 * Put the floating hint in `root` beside what it describes: above or below it
 * as asked (the other side when there's no room), centred on it, and kept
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
  const above = target.top - box.top - bubble.offsetHeight - gap;
  const below = target.bottom - box.top + gap;
  const side = bubble.dataset.side === 'above' ? (above >= 0 ? 'above' : 'below') : 'below';
  const left = Math.min(Math.max(target.left - box.left + target.width / 2 - bubble.offsetWidth / 2, 0), Math.max(0, box.width - bubble.offsetWidth));
  bubble.classList.toggle('coach-above', side === 'above');
  bubble.classList.toggle('coach-below', side === 'below');
  bubble.style.top = `${side === 'above' ? above : below}px`;
  bubble.style.left = `${left}px`;
  // The arrow points at the middle of the anchor, wherever the bubble ended up
  bubble.style.setProperty('--arrow-left', `${Math.min(Math.max(target.left - box.left + target.width / 2 - left, 16), bubble.offsetWidth - 16)}px`);
  bubble.classList.add('placed');
}
