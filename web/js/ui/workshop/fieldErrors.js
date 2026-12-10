import { h } from '../dom.js';
import { describeError } from './errorText.js';

/**
 * Shows each validation error beside the field it is about.
 *
 * Fields carry data-key and the blocks around them data-part (see fields.js),
 * which together spell out the path the schema uses in its errors. An error
 * whose exact field isn't on the form goes to the nearest block that is
 * ("abilities[0].effects: must have 1 to 3 entries" → Ability 1). Errors
 * with no place on the form at all stay in the ⚠️ list only.
 */

const CONTROL = 'input:not([type=range]):not([type=checkbox]), select, textarea';
const FOCUSABLE = 'input:not([type=range]), select, textarea, button, summary';

/** The schema path of a field or block: its data-part ancestors, then its own key. */
function pathOf(element, root) {
  const parts = [];
  for (let node = element; node && node !== root; node = node.parentElement) {
    if (node.dataset.part) parts.unshift(node.dataset.part);
    if (node === element && node.dataset.key) parts.push(node.dataset.key);
  }
  return parts.join('.');
}

function index(root) {
  const places = new Map();
  for (const element of root.querySelectorAll('[data-key], [data-part]')) {
    const path = pathOf(element, root);
    if (path && !places.has(path)) places.set(path, element);
  }
  return places;
}

/** "abilities[0].effects[1].type" → "abilities[0].effects[1]" → "abilities[0].effects" → … */
function placeFor(path, places) {
  for (let current = path; current; current = current.replace(/(\.[^.[\]]+|\[\d+\])$/, '')) {
    if (places.has(current)) return places.get(current);
    if (!/(\.[^.[\]]+|\[\d+\])$/.test(current)) break;
  }
  return null;
}

/** The control the error is about, for aria-invalid and focus. */
function controlOf(place) {
  if (!place.classList.contains('field')) return null;
  return place.querySelector(CONTROL);
}

function clear(root) {
  for (const message of root.querySelectorAll('.field-error')) message.remove();
  for (const place of root.querySelectorAll('.has-error')) place.classList.remove('has-error');
  for (const control of root.querySelectorAll('[aria-invalid]')) control.removeAttribute('aria-invalid');
  for (const described of root.querySelectorAll('[aria-describedby*="field-error-"]')) {
    const ids = described.getAttribute('aria-describedby').split(' ').filter((id) => !id.startsWith('field-error-'));
    if (ids.length) described.setAttribute('aria-describedby', ids.join(' '));
    else described.removeAttribute('aria-describedby');
  }
}

let errorCounter = 0;

/**
 * Replace the inline errors in `root` with `errors` (schema error strings).
 * Returns how many errors found a place on the form.
 */
export function showFieldErrors(root, errors) {
  clear(root);
  const places = index(root);
  const grouped = new Map();
  for (const error of errors) {
    const separator = error.indexOf(': ');
    const place = separator > 0 ? placeFor(error.slice(0, separator), places) : null;
    if (!place) continue;
    if (!grouped.has(place)) grouped.set(place, []);
    grouped.get(place).push(describeError(error));
  }

  for (const [place, messages] of grouped) {
    const id = `field-error-${++errorCounter}`;
    const message = h('div', { class: 'field-error', id }, messages.length === 1 ? messages[0] : h('ul', {}, messages.map((text) => h('li', {}, text))));
    place.classList.add('has-error');
    // Right under the control, or under a block's title, so it is seen with what it's about
    const help = place.querySelector(':scope > .help');
    const title = place.querySelector(':scope > legend, :scope > summary');
    if (help) help.before(message);
    else if (title) title.after(message);
    else if (place.classList.contains('field')) place.append(message);
    else place.prepend(message);

    const control = controlOf(place);
    const described = control ?? place;
    if (control) control.setAttribute('aria-invalid', 'true');
    described.setAttribute('aria-describedby', [described.getAttribute('aria-describedby'), id].filter(Boolean).join(' '));
  }
  return grouped.size;
}

/** Open, scroll to and focus the first field with an error. Returns false if there is none. */
export function focusFirstError(root) {
  const place = root.querySelector('.has-error');
  if (!place) return false;
  for (let node = place; node && node !== root; node = node.parentElement) {
    if (node.tagName === 'DETAILS') node.open = true;
  }
  const target = controlOf(place) ?? place.querySelector(CONTROL) ?? place.querySelector(FOCUSABLE) ?? place;
  if (target === place) place.setAttribute('tabindex', '-1');
  place.scrollIntoView({ block: 'center', behavior: 'smooth' });
  target.focus({ preventScroll: true });
  return true;
}
