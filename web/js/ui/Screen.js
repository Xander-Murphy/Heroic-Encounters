import { h } from './dom.js';
import { guideButton, helpIcon } from './components/Guide.js';
import { hideTooltip } from './components/Tooltip.js';

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Base class for every screen (State pattern: the App holds one current
 * screen and swaps it on navigation, like the original GameState enum).
 *
 * Subclasses override render() and, when needed, enter()/leave().
 */
export class Screen {
  /** Which nav item to highlight. */
  static nav = null;
  /** Document title suffix. */
  static title = '';
  /** Whether navigating here should add a browser-history entry. */
  static historyEnabled = true;
  /** Page help (see components/Guide.js): a ? beside headings and a "How it works" button. */
  static guide = null;

  constructor(app, params = {}) {
    this.app = app;
    this.services = app.services;
    this.params = params;
    this.root = h('section', { class: ['screen', `screen-${this.constructor.name.replace(/Screen$/, '').toLowerCase()}`] });
    this.disposers = [];
    /** A CSS selector to focus after the next refresh (set by a screen that knows where focus should go). */
    this.focusAfterRefresh = null;
  }

  /** Called once before the first render. */
  enter() {}

  /** Called when navigating away. */
  leave() {
    this.disposers.forEach((dispose) => dispose());
  }

  /** Subscribe to an event bus event for as long as the screen is shown. */
  listen(event, handler) {
    this.disposers.push(this.services.events.on(event, handler));
  }

  /** A ? explaining one topic of this screen's guide, or null. */
  help(topic) {
    return helpIcon(this.constructor.guide, topic);
  }

  /** The "How it works" button for the page header, or nothing if the screen has no guide. */
  guideActions() {
    return this.constructor.guide ? [guideButton(this.constructor.guide)] : [];
  }

  render() {
    return h('p', {}, 'Empty screen');
  }

  /**
   * Redraw the screen. Everything is rebuilt, so keyboard focus would fall
   * back to <body>; instead the focused element is found again in the new
   * DOM (by its data-focus-key, id, card uid or position) and refocused.
   * A screen can send focus somewhere specific with focusAfterRefresh.
   */
  refresh() {
    const active = document.activeElement;
    const hadFocus = Boolean(active && active !== document.body && this.root.contains(active));
    // Focus already lost to <body> (e.g. the focused button was disabled), or on <main> after
    // navigating, still counts as ours; focus somewhere else (the nav, a dialog) is left alone.
    const focusIsFree = hadFocus || !active || active === document.body || active.contains(this.root);
    const key = hadFocus ? focusKeyOf(active, this.root) : null;

    hideTooltip(); // whatever it was describing is about to be replaced
    this.root.replaceChildren(...[this.render()].flat(Infinity).filter(Boolean));

    // Not on the page yet (first render): App.navigate() applies focusAfterRefresh once it is attached.
    if (!this.root.isConnected) return this.root;
    const wanted = this.focusAfterRefresh;
    this.focusAfterRefresh = null;
    if (!focusIsFree) return this.root;
    const target = (wanted && this.root.querySelector(wanted)) || (key && findByKey(this.root, key));
    if (target && isFocusable(target)) target.focus({ preventScroll: !wanted });
    return this.root;
  }
}

/** Header with a title and optional subtitle/actions, shared by most screens. */
export function screenHeader(title, subtitle = null, actions = null) {
  return h('header', { class: 'screen-header' },
    h('div', {}, h('h1', {}, title), subtitle ? h('p', { class: 'muted' }, subtitle) : null),
    actions ? h('div', { class: 'header-actions' }, actions) : null);
}

// --- Finding the focused element again after a redraw -------------------------------

function focusKeyOf(element, root) {
  if (element.dataset.focusKey) return { selector: `[data-focus-key="${CSS.escape(element.dataset.focusKey)}"]` };
  if (element.id) return { selector: `#${CSS.escape(element.id)}` };
  if (element.dataset.uid) return { selector: `[data-uid="${CSS.escape(element.dataset.uid)}"]` };
  // Otherwise its position: the path of child indexes from the screen root
  const path = [];
  for (let node = element; node && node !== root; node = node.parentElement) {
    path.unshift([...node.parentElement.children].indexOf(node));
  }
  return { path, tag: element.tagName };
}

function findByKey(root, key) {
  if (key.selector) return root.querySelector(key.selector);
  let node = root;
  for (const index of key.path) {
    node = node?.children[index];
  }
  return node?.tagName === key.tag ? node : null;
}

function isFocusable(element) {
  return element.matches(FOCUSABLE) && !element.disabled && !element.closest('[inert], [hidden]');
}
