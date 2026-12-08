import { CUSTOM_HERO_LEVEL } from '../../progression/ProgressionService.js';
import { LIMITS } from '../../content/schema.js';
import { h } from '../dom.js';
import { Modal } from '../components/Modal.js';
import { attachTooltip } from '../components/Tooltip.js';

/**
 * How the hero editor works, written once and shown two ways: a short
 * tooltip on the ? beside each section heading, and the full step-by-step
 * guide behind the "How it works" button.
 */

const [minAbilities, maxAbilities] = LIMITS.abilities;

/** Keyed by section. `tip` is the hover text; `steps` are the guide's longer points. */
export const HERO_HELP = Object.freeze({
  identity: {
    title: 'Identity',
    tip: 'Who your hero is: name, class type, portrait, card color and lore. Only the name and class type are required. The role is set for you from the abilities.',
    steps: [
      'Give your hero a name and a class type (like Bard or Paladin). Both show on the card.',
      'A specialization is optional flavor text under the class.',
      'Pick a portrait emoji and a card color, and add a line of lore if you like.',
      'The role is set by the abilities, so you don\'t pick it here.',
    ],
  },
  stats: {
    title: 'Stats',
    tip: `Health is how much damage your hero can take. Attack adds 1% to damage and healing per point. Defense takes a flat amount off every hit. Speed decides who acts first.`,
    steps: [
      `Health (${LIMITS.health.join('–')}): how much damage your hero can take before falling.`,
      `Attack (${LIMITS.attack.join('–')}): each point adds 1% to the damage and healing of every ability.`,
      `Defense (${LIMITS.defense.join('–')}): taken off every hit, so small numbers go a long way.`,
      `Speed (${LIMITS.speed.join('–')}): heroes and enemies with higher speed act earlier in the round.`,
      'Basic attack school: the damage type of the attack every hero can always use.',
    ],
  },
  resistances: {
    title: 'Resistances',
    tip: `Percent less damage from each school, from ${LIMITS.resistance[0]}% to ${LIMITS.resistance[1]}%. Negative numbers are weaknesses that make that school hurt more.`,
    steps: [
      `Each school can be set from ${LIMITS.resistance[0]}% to ${LIMITS.resistance[1]}%. 20% means 20% less damage from that school.`,
      'Negative numbers are weaknesses. They lower the power rating, which leaves room for stronger stats or abilities.',
    ],
  },
  abilities: {
    title: 'Abilities',
    tip: `${minAbilities} to ${maxAbilities} moves your hero picks from each round. Start from a template, then change the power, cooldown, targets and effects. They decide the hero's role.`,
    steps: [
      `Add ${minAbilities} to ${maxAbilities} abilities. Templates give you one that already works, ready to adjust.`,
      'Power sets how hard it hits or heals. Cooldown is how many rounds it needs before it can be used again.',
      'Targets picks who it affects: yourself, one ally, all allies, one enemy or all enemies.',
      'Speed bonus is added to your speed for that turn. 10 almost always goes first.',
      `Each ability can have up to ${LIMITS.effects[1]} effects: damage, healing, draining life, status effects (buffs, debuffs, damage or healing over time, stuns, taunts, immunity), or removing effects.`,
      'Role: whatever most abilities do. Mostly healing makes a healer, mostly defense makes a tank, and mostly attacks makes a damage dealer. An even mix makes a hybrid.',
    ],
  },
  deathRattle: {
    title: 'Death rattle',
    tip: 'Optional. Cast once, by itself, when your hero dies. It can help your side or be a drawback that balances a strong hero. It doesn\'t fire if that death ends the fight.',
    steps: [
      'A death rattle is cast automatically, once, when your hero dies.',
      'It hits a group (all allies, all enemies or everyone) or just the enemy that landed the killing blow.',
      'A helpful one raises the power rating. A drawback, like hurting everyone, lowers it.',
    ],
  },
  preview: {
    title: 'Preview',
    tip: 'Your card as players will see it, and its power rating against the built-in heroes. ✅ means it\'s ready to save, amber ⚠️ is a note, and red ⚠️ shows what to fix. Hover the icon for the list.',
    steps: [
      'The card updates as you type, exactly as it will look in a party.',
      'The power rating compares your hero with the built-in ones. Built-in dungeons only take heroes rated Fair or below. Stronger ones can still play dungeons made by players.',
      'The icon beside Preview shows ✅ when the hero is ready to save, an amber ⚠️ for something worth knowing, and a red ⚠️ with a count for things to fix. Hover or tab to it to see the list.',
    ],
  },
  saving: {
    title: 'Saving and sharing',
    steps: [
      'Save keeps the hero in your Workshop. Save & share also gives you a share string and link to send to friends.',
      `Created and imported heroes can join your party, and be uploaded to the community, from player level ${CUSTOM_HERO_LEVEL}. Every run earns renown toward it.`,
      'Heroes level up and learn stats in the Armory, just like built-in ones.',
    ],
  },
});

/** A ? that explains one section on hover or keyboard focus. */
export function helpIcon(topic) {
  const help = HERO_HELP[topic];
  const icon = h('span', {
    class: 'help-icon',
    tabindex: '0',
    role: 'img',
    'aria-label': `About ${help.title}: ${help.tip}`,
    // Inside a <summary>, a click would fold the section; the ? is only for reading
    onclick: (event) => event.preventDefault(),
  }, '?');
  return attachTooltip(icon, () => h('div', {}, h('div', { class: 'tip-title' }, help.title), h('div', {}, help.tip)));
}

const GUIDE_STEPS = [
  {
    title: 'Welcome to the hero editor',
    points: [
      'Build a hero from scratch: who they are, their stats, and the abilities they use in a fight.',
      'Work down the form on the left. The preview on the right updates as you go.',
      'Look for a ? beside each section heading for a quick reminder, and reopen this guide any time with How it works at the top.',
    ],
  },
  ...['identity', 'stats', 'resistances', 'abilities', 'deathRattle', 'preview', 'saving']
    .map((topic) => ({ title: HERO_HELP[topic].title, points: HERO_HELP[topic].steps })),
];

/** The step-by-step guide, in a dialog with Back / Next. */
export function openHeroGuide() {
  let step = 0;
  return new Modal({
    title: 'How the hero editor works',
    body: (close) => {
      const root = h('div', { class: 'guide' });
      const render = () => {
        const { title, points } = GUIDE_STEPS[step];
        const last = step === GUIDE_STEPS.length - 1;
        root.replaceChildren(
          h('div', { class: 'guide-progress', 'aria-hidden': 'true' }, GUIDE_STEPS.map((_, index) => h('span', { class: ['guide-dot', index === step && 'current'] }))),
          h('small', { class: 'muted' }, `Step ${step + 1} of ${GUIDE_STEPS.length}`),
          h('h3', {}, title),
          h('ul', { class: 'guide-points' }, points.map((point) => h('li', {}, point))),
          h('div', { class: 'guide-nav' },
            h('button', { type: 'button', disabled: step === 0, onclick: () => { step -= 1; render(); } }, '← Back'),
            h('button', { type: 'button', class: 'primary', onclick: () => { if (last) close(); else { step += 1; render(); } } }, last ? 'Start building' : 'Next →')));
        root.querySelector('.guide-nav .primary').focus();
      };
      render();
      queueMicrotask(() => root.querySelector('.guide-nav .primary')?.focus()); // once the dialog is open
      return root;
    },
  }).open();
}
