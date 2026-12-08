import { CUSTOM_HERO_LEVEL } from '../../progression/ProgressionService.js';
import { LIMITS } from '../../content/schema.js';

/**
 * Page help for the hero, enemy and dungeon editors (see components/Guide.js):
 * the ? beside each section heading and the "How it works" guide.
 */

const [minAbilities, maxAbilities] = LIMITS.abilities;
const range = (limits, suffix = '') => `${limits[0]}${suffix}–${limits[1]}${suffix}`;
const percentRange = (limits) => `${limits[0] * 100}%–${limits[1] * 100}%`;

const resistances = {
  title: 'Resistances',
  tip: `Percent less damage from each school, from ${LIMITS.resistance[0]}% to ${LIMITS.resistance[1]}%. Negative numbers are weaknesses that make that school hurt more.`,
  steps: [
    `Each school can be set from ${LIMITS.resistance[0]}% to ${LIMITS.resistance[1]}%. 20% means 20% less damage from that school.`,
    'Negative numbers are weaknesses. They lower the power rating, which leaves room for stronger stats or abilities.',
  ],
};

const abilitySteps = [
  'Power sets how hard it hits or heals. Cooldown is how many rounds it needs before it can be used again.',
  'Targets picks who it affects: yourself, one ally, all allies, one enemy or all enemies.',
  'Speed bonus is added to your speed for that turn. 10 almost always goes first.',
  `Each ability can have up to ${LIMITS.effects[1]} effects: damage, healing, draining life, status effects (buffs, debuffs, damage or healing over time, stuns, taunts, immunity), or removing effects.`,
];

const deathRattle = (who) => ({
  title: 'Death rattle',
  tip: `Optional. Cast once, by itself, when ${who} dies. It can help its side or be a drawback that balances a strong card. It doesn't fire if that death ends the fight.`,
  steps: [
    `A death rattle is cast automatically, once, when ${who} dies.`,
    'It hits a group (all allies, all enemies or everyone) or just the one that landed the killing blow.',
    'A helpful one raises the power rating. A drawback, like hurting everyone, lowers it.',
  ],
});

const saving = (extra) => ({
  title: 'Saving and sharing',
  steps: [
    'Save keeps it in your Workshop. Save & share also gives you a share string and link to send to friends.',
    ...extra,
  ],
});

export const HERO_GUIDE = Object.freeze({
  title: 'How the hero editor works',
  finish: 'Start building',
  intro: {
    title: 'Welcome to the hero editor',
    points: [
      'Build a hero from scratch: who they are, their stats, and the abilities they use in a fight.',
      'Work down the form on the left. The preview on the right updates as you go.',
      'Look for a ? beside each section heading for a quick reminder, and reopen this guide any time with How it works at the top.',
    ],
  },
  topics: {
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
      tip: 'Health is how much damage your hero can take. Attack adds 1% to damage and healing per point. Defense takes a flat amount off every hit. Speed decides who acts first.',
      steps: [
        `Health (${range(LIMITS.health)}): how much damage your hero can take before falling.`,
        `Attack (${range(LIMITS.attack)}): each point adds 1% to the damage and healing of every ability.`,
        `Defense (${range(LIMITS.defense)}): taken off every hit, so small numbers go a long way.`,
        `Speed (${range(LIMITS.speed)}): heroes and enemies with higher speed act earlier in the round.`,
        'Basic attack school: the damage type of the attack every hero can always use.',
      ],
    },
    resistances,
    abilities: {
      title: 'Abilities',
      tip: `${minAbilities} to ${maxAbilities} moves your hero picks from each round. Start from a template, then change the power, cooldown, targets and effects. They decide the hero's role.`,
      steps: [
        `Add ${minAbilities} to ${maxAbilities} abilities. Templates give you one that already works, ready to adjust.`,
        ...abilitySteps,
        'Role: whatever most abilities do. Mostly healing makes a healer, mostly defense makes a tank, and mostly attacks makes a damage dealer. An even mix makes a hybrid.',
      ],
    },
    deathRattle: deathRattle('your hero'),
    preview: {
      title: 'Preview',
      tip: 'Your card as players will see it, and its power rating against the built-in heroes. ✅ means it\'s ready to save, amber ⚠️ is a note, and red ⚠️ shows what to fix. Hover the icon for the list.',
      steps: [
        'The card updates as you type, exactly as it will look in a party.',
        'The power rating compares your hero with the built-in ones. Built-in dungeons only take heroes rated Fair or below. Stronger ones can still play dungeons made by players.',
        'The icon beside Preview shows ✅ when the hero is ready to save, an amber ⚠️ for something worth knowing, and a red ⚠️ with a count for things to fix. Hover or tab to it to see the list.',
      ],
    },
    saving: saving([
      `Created and imported heroes can join your party, and be uploaded to the community, from player level ${CUSTOM_HERO_LEVEL}. Every run earns renown toward it.`,
      'Heroes level up and learn stats in the Armory, just like built-in ones.',
    ]),
  },
});

export const ENEMY_GUIDE = Object.freeze({
  title: 'How the enemy editor works',
  finish: 'Start building',
  intro: {
    title: 'Welcome to the enemy editor',
    points: [
      'Make a monster for your dungeons: who it is, its stats, how it fights and how it picks its moves.',
      'Work down the form on the left. The preview on the right updates as you go.',
      'Look for a ? beside each section heading for a quick reminder, and reopen this guide any time with How it works at the top.',
      'Enemies only appear in dungeons, so build a dungeon with it afterwards to fight it.',
    ],
  },
  topics: {
    identity: {
      title: 'Identity',
      tip: 'Name, rank, type, behavior, portrait, card color and lore. Rank sets how tough it should be, and behavior decides how it picks moves and targets.',
      steps: [
        'Give your enemy a name, a portrait emoji and a card color, and add a line of lore if you like.',
        `Rank: minion, elite or boss. Bosses can have up to ${LIMITS.bossHealth[1]} health and boss phases. The power rating compares it with built-in enemies of the same rank.`,
        'Type (brute or caster) is shown on the card.',
        'Behavior is how it fights: Unpredictable picks at random, Ferocious hits the most wounded hero, Protector heals or shields its allies first, and Cunning goes after your strongest attacker.',
      ],
    },
    stats: {
      title: 'Stats',
      tip: 'Health is how much damage it can take. Attack adds 1% to damage and healing per point. Defense takes a flat amount off every hit. Speed decides who acts first.',
      steps: [
        `Health (${range(LIMITS.health)}, or up to ${LIMITS.bossHealth[1]} for a boss): how much damage it can take.`,
        `Attack (${range(LIMITS.attack)}): each point adds 1% to its damage and healing. Dungeons can raise it wave by wave.`,
        `Defense (${range(LIMITS.defense)}): taken off every hit, so small numbers go a long way.`,
        `Speed (${range(LIMITS.speed)}): higher speed acts earlier in the round.`,
        'Basic attack school: the damage type of the attack it can always use.',
      ],
    },
    resistances,
    phases: {
      title: 'Boss phases',
      tip: `Bosses only. When the boss first drops below a health percentage it announces itself and gains an effect. Up to ${LIMITS.phases[1]} phases.`,
      steps: [
        `Bosses can have up to ${LIMITS.phases[1]} phases. Each one triggers the first time the boss drops below its health percentage.`,
        'The announcement shows in the battle log, so players know something changed.',
        'The effect is a status effect on the boss, like a damage buff. Give it a long duration to make it last the rest of the fight.',
      ],
    },
    abilities: {
      title: 'Abilities',
      tip: `${minAbilities} to ${maxAbilities} moves it picks from each round, chosen by its behavior. Start from a template, then change the power, cooldown, targets and effects.`,
      steps: [
        `Add ${minAbilities} to ${maxAbilities} abilities. Templates give you one that already works, ready to adjust.`,
        ...abilitySteps,
        'During a fight, players see what each enemy intends to do before they give their orders.',
      ],
    },
    deathRattle: deathRattle('this enemy'),
    preview: {
      title: 'Preview',
      tip: 'Its card as players will see it, and its power rating against built-in enemies of the same rank. ✅ means it\'s ready to save, amber ⚠️ is a note, and red ⚠️ shows what to fix.',
      steps: [
        'The card updates as you type, exactly as it will look in a fight.',
        'The power rating compares it with built-in enemies of the same rank, so you can tell an easy minion from a nasty one.',
        'The icon beside Preview shows ✅ when it\'s ready to save and a red ⚠️ with a count for things to fix. Hover or tab to it to see the list.',
      ],
    },
    saving: saving([
      'Your enemies show up in the dungeon editor, in every wave\'s pool and, for bosses, in the boss list.',
      'When you share a dungeon, the custom enemies in it are bundled with it.',
    ]),
  },
});

export const DUNGEON_GUIDE = Object.freeze({
  title: 'How the dungeon editor works',
  finish: 'Start building',
  intro: {
    title: 'Welcome to the dungeon editor',
    points: [
      'A dungeon is a few waves of enemies followed by a boss. Use built-in enemies, your own, or ones from friends.',
      'Work down the form on the left. The preview on the right updates as you go.',
      'Look for a ? beside each section heading for a quick reminder, and reopen this guide any time with How it works at the top.',
    ],
  },
  topics: {
    identity: {
      title: 'Identity',
      tip: 'The name, icon, color and description players see when they choose a dungeon.',
      steps: [
        'Give your dungeon a name, an icon and a color.',
        'The description shows on the dungeon card, so tell players what they\'re walking into.',
      ],
    },
    rules: {
      title: 'Rules',
      tip: 'Difficulty sets the stars and the renown reward. Attack growth makes each wave hit harder. Healing between waves is how much health survivors get back.',
      steps: [
        `Difficulty (${range(LIMITS.difficulty)} stars): each star above 1 gives 25% more renown.`,
        `Enemy attack growth per wave (${percentRange(LIMITS.scaling)}): every wave's enemies hit that much harder than the last.`,
        `Healing between waves (${percentRange(LIMITS.rest)}): survivors get that share of their health back after each wave. Fallen heroes stay down.`,
      ],
    },
    waves: {
      title: 'Waves',
      tip: `${range(LIMITS.waves)} waves. Each picks a random number of enemies, between fewest and most, from its pool. Click enemies to add or remove them.`,
      steps: [
        `A dungeon has ${range(LIMITS.waves)} waves, fought in order.`,
        `Each wave sends between its fewest and most enemies (${range(LIMITS.waveCount)}), picked at random from its pool.`,
        `Click enemies to add them to the pool or take them out. A pool holds up to ${LIMITS.wavePool[1]}.`,
      ],
    },
    boss: {
      title: 'Boss',
      tip: 'The last fight of the dungeon. Any enemy can be the boss, but enemies with the Boss rank can have more health and phases.',
      steps: [
        'After the last wave, the party fights the boss.',
        'Any enemy can be the boss. Make one with the Boss rank in the enemy editor for more health and boss phases.',
      ],
    },
    preview: {
      title: 'Preview',
      tip: 'The dungeon card, a summary of each wave and the boss. ✅ means it\'s ready to save, and red ⚠️ shows what to fix.',
      steps: [
        'The preview shows the dungeon card, what each wave can send, and the boss.',
        'The icon beside Preview shows ✅ when it\'s ready to save and a red ⚠️ with a count for things to fix. Hover or tab to it to see the list.',
      ],
    },
    saving: saving([
      'Your dungeons show on the Play page, open to any party, including heroes rated above Fair.',
      'Custom enemies are bundled automatically when you share, so friends get everything they need.',
    ]),
  },
});
