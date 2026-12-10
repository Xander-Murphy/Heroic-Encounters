import { HERO_MAX_LEVEL, TRAINABLE_STATS } from '../../progression/HeroLevels.js';
import { MASTERY } from '../../progression/Profile.js';
import { CUSTOM_HERO_LEVEL, RENOWN } from '../../progression/ProgressionService.js';

/**
 * Page help for the main screens (see components/Guide.js): the ? beside
 * headings and the "How it works" guide. The editors' guides are in
 * workshop/editorGuides.js.
 */

const RETURN = 'Reopen this guide any time with How it works at the top of the page.';
const masteryTiers = MASTERY.map((tier) => `${tier.icon} ${tier.wins} ${tier.wins === 1 ? 'clear' : 'clears'}`).join(', ');
const trainingGains = TRAINABLE_STATS.map((stat) => `${stat.icon} ${stat.label} +${stat.perPoint} a point (up to ${stat.maxPoints} points)`);

export const HOME_GUIDE = Object.freeze({
  title: 'How to play',
  finish: 'Let\'s go',
  intro: {
    title: 'Welcome to Heroic Encounters',
    points: [
      'Pick a party of three heroes, fight through a dungeon\'s waves of enemies, and defeat the boss at the end.',
      'Every run earns renown, which raises your level and unlocks more heroes and dungeons.',
      'Every page has a How it works button like this one, and a ? beside headings for a quick reminder.',
    ],
  },
  topics: {
    journey: {
      title: 'Your journey',
      tip: 'Your level, earned with renown from every run, and your records so far.',
      steps: [
        `Renown comes from defeating enemies (${RENOWN.perEnemy} each), winning encounters (${RENOWN.perEncounter}) and beating the boss (${RENOWN.boss}). Harder dungeons pay more.`,
        `Clearing a dungeon without losing a hero adds ${RENOWN.flawless}, and your first visit each day adds ${RENOWN.firstVisitOfDay}.`,
        'Your level goes up as renown adds up. Levels, achievements and dungeon clears unlock new heroes and dungeons.',
      ],
    },
    daily: {
      title: 'Daily Challenge',
      tip: `The same dungeon, party and twist for every player today. Win it for +${RENOWN.dailyWin} renown and to keep your streak going.`,
      steps: [
        'Each day has one dungeon, a fixed party and a twist that changes the rules, the same for every player.',
        'Heroes you haven\'t unlocked yet can join as a trial. Everyone uses base stats, so training doesn\'t count here.',
        `Win to earn ${RENOWN.dailyWin} renown and grow your daily streak. You can replay it, but the bonus comes once a day.`,
      ],
    },
    goals: {
      title: 'Next goals',
      tip: 'The closest unlocks and achievements, and how far along you are.',
      steps: ['Next goals shows what you\'re closest to: the next hero or dungeon to unlock, and achievements in reach.'],
    },
    create: {
      title: 'Make it yours',
      tip: 'Design your own heroes, enemies and dungeons in the Workshop, and trade them with friends.',
      steps: [
        'The Workshop lets you design heroes, enemies and whole dungeons.',
        'Share them with a share string or link, or publish them to the community so anyone can find them.',
      ],
    },
  },
});

export const PLAY_GUIDE = Object.freeze({
  title: 'How choosing a party works',
  finish: 'Choose my party',
  intro: {
    title: 'Get ready for a run',
    points: [
      'Pick three heroes, choose a dungeon, then press the button at the bottom to go in.',
      'Your last party and dungeon are remembered for next time.',
      RETURN,
    ],
  },
  topics: {
    party: {
      title: 'Your party',
      tip: 'Three heroes go into the dungeon. Click a hero card to add them, and click them again (or their slot) to take them out.',
      steps: [
        'Click a hero\'s card to add them to the party. The number on the card is their slot.',
        'Click them again, or their slot at the top, to swap them out.',
        'Mix roles: damage dealers to take enemies down, a tank to soak hits, and a healer to keep everyone standing.',
      ],
    },
    heroes: {
      title: 'Heroes',
      tip: 'Filter by built-in heroes, your creations, or ones imported from friends. Locked heroes show what unlocks them.',
      steps: [
        'The tabs show all heroes, the built-in ones, the ones you made, or the ones you imported.',
        'A locked hero shows what unlocks them: a player level, an achievement or clearing a dungeon.',
        `Created and imported heroes join parties from player level ${CUSTOM_HERO_LEVEL}.`,
        'A ⬆️ Train button means that hero has skill points to spend. You can spend them here or in the Armory.',
      ],
    },
    dungeons: {
      title: 'Dungeons',
      tip: 'Stars show how hard it is, and harder dungeons pay more renown. Built-in dungeons take built-in heroes, or custom heroes rated Fair or below.',
      steps: [
        'Each dungeon has its waves, a boss, and stars for how hard it is. Every star above 1 gives 25% more renown.',
        'Locked dungeons show what unlocks them.',
        'Built-in dungeons take built-in heroes, or custom heroes rated Fair or below. Dungeons made by players take anyone.',
        'Your record shows how many times you\'ve cleared it and your fastest clear.',
      ],
    },
    start: {
      title: 'Starting the run',
      steps: [
        'The button at the bottom always says what\'s still missing.',
        'Once the party is full and a dungeon is picked, it becomes ⚔️ Enter and starts the run.',
      ],
    },
  },
});

export const COMBAT_GUIDE = Object.freeze({
  title: 'How combat works',
  finish: 'To battle',
  intro: {
    title: 'Fighting in rounds',
    points: [
      'Every round, you give each hero an order, then press Execute Round to play it out.',
      'Enemies choose their moves at the same time, and you can see what they intend before you decide.',
      'The fight is won when every enemy is down, and lost when every hero is.',
    ],
  },
  topics: {
    enemies: {
      title: 'Enemies',
      steps: [
        'An enemy\'s card says what it intends to do this round, like who it will attack.',
        'Hover a card for its stats and status effects. 💫 Stunned means it loses its turn.',
      ],
    },
    party: {
      title: 'Your party',
      steps: [
        'The highlighted hero is the one you\'re giving orders to. Click another hero to switch, or to change an order.',
        'Each card shows the order that hero has for this round.',
        'Health carries over between waves, so keep an eye on it.',
      ],
    },
    actions: {
      title: 'Abilities',
      steps: [
        'Pick an ability with a click or the number keys. Hover it to see what it does and how much it deals or heals.',
        'If it needs a target, the cards you can pick light up. Press Esc to cancel.',
        'After an ability is used, ⏳ shows how many rounds until it can be used again. Basic Attack is always ready.',
      ],
    },
    turnOrder: {
      title: 'Turn order',
      tip: 'Who acts first this round. Higher speed goes first, plus any ability\'s speed bonus. Heroes win ties.',
      steps: [
        'Actions happen fastest first: the character\'s speed plus the ability\'s speed bonus.',
        'Heroes go before enemies when their speed is equal.',
        'The turn order bar under your orders shows the planned order.',
      ],
    },
    log: {
      title: 'Battle log',
      tip: 'Everything that happened, in order: hits, heals, effects and who fell.',
      steps: ['The battle log lists every hit, heal and effect, so you can see exactly what happened in each round.'],
    },
    waves: {
      title: 'Waves, boss and retreat',
      steps: [
        'Clearing a wave brings the next one. Survivors heal a little in between, but fallen heroes stay down.',
        'The boss waits after the last wave.',
        'Retreat ends the run as a loss, but you keep the renown earned so far.',
      ],
    },
  },
});

export const ARMORY_GUIDE = Object.freeze({
  title: 'How the Armory works',
  finish: 'Got it',
  intro: {
    title: 'Train your heroes',
    points: [
      'Heroes get stronger the more they fight. Each level gives a skill point to spend on a stat.',
      'Click a hero, or their Train button, to spend their points.',
      RETURN,
    ],
  },
  topics: {
    levels: {
      title: 'Hero levels',
      tip: `Every hero in a party earns experience equal to the run's renown, up to level ${HERO_MAX_LEVEL}. Each level after the first gives a skill point.`,
      steps: [
        'After a run, every hero who took part earns experience equal to the renown it earned (achievement and daily bonuses don\'t count).',
        `Heroes go up to level ${HERO_MAX_LEVEL}, and each level after the first gives one skill point.`,
      ],
    },
    training: {
      title: 'Training',
      steps: [
        'Spend skill points on stats:',
        ...trainingGains,
        'Trained stats count in normal runs. The daily challenge uses base stats so it\'s the same for everyone.',
      ],
    },
    heroes: {
      title: 'Which heroes',
      tip: 'Base heroes are the built-in ones you\'ve unlocked. Created & imported are ones you made or got from friends. ⬆️ means points are waiting.',
      steps: [
        'Base heroes are the built-in heroes you\'ve unlocked. More unlock as you level up, earn achievements and clear dungeons.',
        'Created & imported are the heroes you made in the Workshop or got from friends. They level up too.',
        'A ⬆️ on a tab means a hero there has skill points to spend.',
      ],
    },
  },
});

export const WORKSHOP_GUIDE = Object.freeze({
  title: 'How the Workshop works',
  finish: 'Start creating',
  intro: {
    title: 'Make your own content',
    points: [
      'The Workshop holds every hero, enemy and dungeon you made or imported.',
      'Everything is saved in this browser and works offline.',
      RETURN,
    ],
  },
  topics: {
    create: {
      title: 'Creating',
      tip: 'Use the New buttons to start from scratch, or remix a built-in one to see how it\'s put together.',
      steps: [
        'The New hero, New enemy and New dungeon buttons open an editor with a working starting point.',
        'When a tab is empty, Remix a built-in one gives you a copy of a built-in hero, enemy or dungeon to change.',
        'Each editor has its own How it works guide.',
      ],
    },
    items: {
      title: 'Your creations',
      tip: 'Edit what you made, or remix what you imported. Tags show its power rating, community code and anything that needs attention.',
      steps: [
        'Edit changes something you made. Imported things can\'t be edited, but Remix makes your own copy.',
        '⚖️ is the power rating compared with built-in content. 🌐 is its community code once published.',
        '"Unpublished changes" means the community still has an older version. Press Share to update it.',
        '"Missing enemies" means a dungeon uses an enemy you no longer have.',
      ],
    },
    sharing: {
      title: 'Sharing and deleting',
      steps: [
        'Share gives you a share string and link that work for anyone, even offline.',
        `Sign in to publish to the community and get a short code. Heroes can be published from player level ${CUSTOM_HERO_LEVEL}.`,
        'Delete removes it from your Workshop. If it\'s published, you can also take it off the community.',
      ],
    },
  },
});

export const COMMUNITY_GUIDE = Object.freeze({
  title: 'How the community works',
  finish: 'Got it',
  intro: {
    title: 'Trade creations with other players',
    points: [
      'Get heroes, enemies and dungeons that other players made, and share your own.',
      'Anything you get goes into your Workshop, ready to play.',
      RETURN,
    ],
  },
  topics: {
    import: {
      title: 'Import from a friend',
      tip: 'Paste a share string, share link or community code. You\'ll see exactly what gets added before anything changes.',
      steps: [
        'Paste a share string (it starts with HE1.), a share link, or a community code like K7F2-QX9P.',
        'Share strings and links work offline. Community codes need the server.',
        'You\'ll see what\'s inside before anything is added.',
      ],
    },
    browse: {
      title: 'Browse community creations',
      tip: 'Search, filter and sort what players have published. Get adds it to your Workshop, and 👍 likes it.',
      steps: [
        'Filter by heroes, enemies or dungeons, search by title or creator, and sort by most popular or newest.',
        'Get adds it to your Workshop. If the creator has updated it since, Update gets the new version.',
        '👍 likes it, which helps good creations rise to the top.',
      ],
    },
    publish: {
      title: 'Publishing your own',
      steps: [
        'In the Workshop, press Share on something you made, then Publish to community.',
        `You need to be signed in. Heroes can be published from player level ${CUSTOM_HERO_LEVEL}.`,
        'Your uploads show "Your upload" here, with a Remove button that takes them off the community.',
      ],
    },
  },
});

export const PROFILE_GUIDE = Object.freeze({
  title: 'How your profile works',
  finish: 'Got it',
  intro: {
    title: 'Your progress in one place',
    points: [
      'Your level, achievements, hero mastery, the enemies you\'ve met and your lifetime stats.',
      RETURN,
    ],
  },
  topics: {
    level: {
      title: 'Level and renown',
      tip: 'Renown from runs, achievements and daily visits raises your level. Levels, achievements and clears unlock heroes and dungeons.',
      steps: [
        'All the renown you earn adds up toward your next level.',
        'Built-in heroes and dungeons unlock at a player level, with an achievement, or by clearing a dungeon. The Heroes tab shows what each hero needs.',
      ],
    },
    achievements: {
      title: 'Achievements',
      tip: 'Goals for fighting, collecting, daily play and the community. Each one gives renown, and the bar shows how close you are.',
      steps: [
        'Achievements are grouped into combat, collection, daily and community goals.',
        'Each one gives renown when earned. The bar shows how close you are.',
      ],
    },
    heroes: {
      title: 'Heroes and mastery',
      tip: `Clear dungeons with a hero to earn mastery: ${masteryTiers}.`,
      steps: [
        `Clearing a dungeon with a hero counts toward their mastery: ${masteryTiers}.`,
        'Locked heroes show what unlocks them.',
      ],
    },
    codex: {
      title: 'Codex',
      tip: 'Every enemy in the built-in dungeons. Meet one in a fight to discover it.',
      steps: ['The codex lists the enemies of each built-in dungeon. Fight one to discover it and see its card.'],
    },
    stats: {
      title: 'Stats',
      tip: 'Your lifetime totals and your record in every dungeon.',
      steps: ['Stats shows your lifetime totals, and your clears and fastest clear in each dungeon.'],
    },
  },
});
