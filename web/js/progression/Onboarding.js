/**
 * Where a player is in their introduction to the game, and which screens
 * they can open, so a new player sees one clear path instead of everything:
 *
 *   tutorial  until the first win  Home and Play only; the tutorial is the only run
 *   account   won, no account      Home and Play only; asked to create an account
 *   playing   signed in            every screen
 *
 * The Daily Challenge also needs an account. With an account, some features
 * also wait for a player level (FEATURES below): they stay visible, marked
 * with a lock and the level, so players can see what's coming.
 *
 * Players without an account only ever get Home and Play (plus the screens a
 * run passes through, and Settings, where the account form lives). Signing in
 * opens the full menu, whatever the stage.
 *
 * Stages are worked out from the profile and the account rather than stored:
 * a stage is done when its `isComplete` rule holds, much like the unlock rules
 * in UnlockPolicy.js. That keeps onboarding in step across devices for free.
 * The only things stored are when the tutorial pop-up was shown
 * (`tutorialPromptedAt`) and which tours have run (`toursDone`), so each
 * appears once, not on every visit.
 *
 * Once the Armory opens (level 2, with an account), a bubble on the menu
 * invites the player in, and their first visit gives a short tour of hero
 * upgrades (ARMORY_HINTS): earning skill points, and spending them. The
 * Workshop and Community get the same invite in turn (MENU_INVITES), and a
 * step-by-step tour on the first visit (STEP_TOURS). Once the Daily Challenge
 * opens (level 3), Home tours its panel the same way.
 *
 * Screens ask questions (`stage`, `canOpen`, `inMenu`, ...) and never check
 * the rules themselves, so adding or reordering a stage touches only this file.
 */

import { RunState } from '../engine/DungeonRun.js';
import { renownForNextLevel } from './Profile.js';

/** Screens a player without an account can open: the menu's Home and Play, the screens a run passes through, and Settings (for the account form). */
const GUEST_SCREENS = Object.freeze(new Set(['home', 'play', 'combat', 'summary', 'settings']));
/** Menu items a player without an account sees. */
const GUEST_MENU = Object.freeze(new Set(['home', 'play']));
/**
 * Features that open at a player level, once the player has an account.
 * `screens` are the App screens that belong to the feature; `goals` the
 * achievement category that isn't suggested until it opens.
 */
export const FEATURES = Object.freeze({
  armory: { name: 'Armory', icon: '🛖', level: 2, screens: ['armory'], goals: null },
  daily: { name: 'Daily Challenge', icon: '📅', level: 3, screens: [], goals: 'daily' },
  workshop: { name: 'Workshop', icon: '🛠️', level: 5, screens: ['workshop', 'edit-hero', 'edit-enemy', 'edit-dungeon'], goals: 'community' },
  community: { name: 'Community', icon: '🌐', level: 5, screens: ['community'], goals: null },
});
/**
 * TESTING ONLY: features to open whatever the player's level (an account is
 * still needed), e.g. ['workshop', 'community']. Keep it empty when shipping.
 */
export const TEMPORARILY_UNLOCKED = Object.freeze([]);
const featureOfScreen = (screenId) => Object.keys(FEATURES).find((id) => FEATURES[id].screens.includes(screenId)) ?? null;
/** Screens that also wait for the tutorial to be won (with an account), by App id. */
const AFTER_TUTORIAL = Object.freeze({ profile: { name: 'Profile', icon: '🏅' } });
/** Achievement categories that need an account (the daily challenge, and creating and sharing), so they aren't suggested as goals without one. */
const ACCOUNT_GOAL_CATEGORIES = Object.freeze(new Set(['daily', 'community']));
/** What an account unlocks, for prompts. */
export const ACCOUNT_UNLOCKS = 'your Profile, then the Armory at level 2, the Daily Challenge at level 3, and the Workshop and Community at level 5';
/** What opens the moment the player signs in (the rest waits for levels). */
export const OPEN_WITH_ACCOUNT = 'your Profile';
/** Menu bubbles inviting the player to a screen once it opens, one at a time in this order, until its tour has run (see App.js). */
const MENU_INVITES = Object.freeze([
  { id: 'armory', text: 'The Armory is open! Visit it to see how your heroes grow stronger.' },
  { id: 'workshop', text: 'The Workshop is open! Visit it to design your own heroes, enemies and dungeons.' },
  { id: 'community', text: 'The Community is open! Visit it to play what other players made, and share your own.' },
]);

/**
 * The tutorial run: one starting damage hero plus a tank and a healer on
 * trial (like the Daily Challenge lends locked heroes), so it teaches what
 * the roles do by playing them.
 */
export const TUTORIAL_RUN = Object.freeze({
  dungeonId: 'core:emberdeep',
  heroIds: Object.freeze(['core:thorne', 'core:koryne', 'core:elara']),
  // Short: the guided first wave, then straight to the dungeon's boss
  waves: 1,
  // A gentle first wave while the hints walk the player through it (see RunModifier.js)
  modifier: Object.freeze({ id: 'tutorial', params: Object.freeze({ maxEnemies: 2, attackPercent: 60 }) }),
});

/**
 * What each role does, in a few words (the tutorial pop-up and the combat hints).
 */
export const ROLE_JOBS = Object.freeze({ tank: 'takes the hits', damage: 'defeats enemies', healer: 'keeps everyone standing' });

const ROLE_TIPS = Object.freeze({
  tank: 'A tank takes the hits: a taunt makes enemies attack the tank instead of the rest of the party.',
  damage: 'A damage dealer defeats enemies: some actions hit one enemy hard, others hit every enemy at once.',
  healer: 'A healer keeps everyone standing: heal whoever is hurt before they fall, or attack when nobody needs it.',
});

/**
 * The tutorial's combat hints, shown one at a time next to the thing they
 * describe. The first whose `when` holds and that isn't done yet is shown;
 * each is done once the player does what it describes (`doneBy`), or
 * presses "Got it" when it is `dismissible`.
 *
 * The combat screen passes a context:
 *   { heroName, heroRole, choosingAbility, choosingTarget, friendlyTarget, readyToResolve, enemyName, intent, bossFight }
 * and reports events: { type: 'abilityChosen', role, bossFight } | { type: 'targetChosen' } | { type: 'roundExecuted' }.
 * `anchor` names what the hint points at: 'intent' | 'abilities' | 'target' | 'execute'.
 */
const roleHint = (role) => ({
  id: `act-${role}`,
  anchor: 'abilities',
  when: (context) => context.choosingAbility && context.heroRole === role,
  doneBy: (event) => event.type === 'abilityChosen' && event.role === role,
  text: (context, done) => `${done.has('act-tank') || done.has('act-damage') || done.has('act-healer') ? '' : `Pick an action for ${context.heroName}. `}`
    + `${context.heroName} is your ${role}. ${ROLE_TIPS[role]}`,
});

const COMBAT_HINTS = Object.freeze([
  {
    // First, so it shows as the boss appears (the first wave's hints are all done by then)
    id: 'boss',
    anchor: 'intent',
    dismissible: true,
    when: (context) => context.bossFight && Boolean(context.intent),
    doneBy: (event) => event.type === 'abilityChosen' && event.bossFight,
    text: (context) => `${context.enemyName} is a boss: much tougher than the last fight, and it gets fiercer as it loses health. Keep your tank taunting and your healer healing.`,
  },
  {
    id: 'intent',
    anchor: 'intent',
    dismissible: true,
    when: (context) => Boolean(context.intent),
    doneBy: (event) => event.type === 'abilityChosen',
    text: (context) => `Enemies show what they'll do next. This ${context.enemyName} intends: ${context.intent}. Plan around it!`,
  },
  roleHint('tank'),
  roleHint('damage'),
  roleHint('healer'),
  {
    id: 'target',
    anchor: 'target',
    when: (context) => context.choosingTarget,
    doneBy: (event) => event.type === 'targetChosen',
    text: (context) => `Now click ${context.friendlyTarget ? 'an ally' : 'an enemy'} to aim it. The glowing cards are the ones you can pick.`,
  },
  {
    id: 'execute',
    anchor: 'execute',
    when: (context) => context.readyToResolve,
    doneBy: (event) => event.type === 'roundExecuted',
    text: () => 'Everyone has orders. Execute Round plays them out, fastest first. You can still click a hero to change their action.',
  },
]);

const STAGES = Object.freeze([
  {
    // The tutorial is on offer until the player wins a run: the tutorial itself, or one of their own
    id: 'tutorial',
    isComplete: (onboarding) => onboarding.profile.stat('runsWon') > 0,
  },
  {
    id: 'account', // asked to create an account, which opens the full menu
    isComplete: (onboarding) => onboarding.hasAccount,
  },
  {
    id: 'playing', // nothing left to introduce
    isComplete: () => false,
  },
]);

/**
 * The Armory tour, in order; the first not yet done whose `when` holds is shown.
 * `context` is { heroName, unspent, dialogOpen }; `doneBy` takes an event
 * ({ type: 'statTrained' }). The last hint ends the tour.
 */
const ARMORY_HINTS = Object.freeze([
  {
    id: 'armory-train', // on the hero's Train button, until a point is spent (or the dialog's hint dismissed)
    when: ({ dialogOpen }) => !dialogOpen,
    doneBy: (event) => event.type === 'statTrained',
    text: ({ heroName, unspent }) => (unspent
      ? `Heroes earn experience (XP) from every run and a skill point each time they level up. ${heroName} has ${unspent === 1 ? 'a point' : `${unspent} points`} waiting: press Train to spend ${unspent === 1 ? 'it' : 'them'}.`
      : `Heroes earn experience (XP) from every run and a skill point each time they level up. Press Train to see how ${heroName} can grow.`),
  },
  {
    id: 'armory-stats', // in the training dialog
    when: ({ dialogOpen }) => dialogOpen,
    doneBy: (event) => event.type === 'statTrained',
    dismissible: ({ unspent }) => !unspent,
    text: ({ unspent }) => `Each point raises a stat: ❤️ Health to last longer, ⚔️ Attack to hit harder, 💨 Speed to act sooner, 🛡️ Defense to take less damage. ${unspent
      ? 'Press a + button to spend one.'
      : 'Once a point is waiting, press a + button to spend it.'} Resetting is free, so experiment!`,
  },
  {
    id: 'armory-done', // back on the Armory
    when: ({ dialogOpen }) => !dialogOpen,
    doneBy: () => false,
    dismissible: () => true,
    text: () => 'Trained stats count in every run. As heroes level up, ⬆️ marks the ones with points to spend, here and when you pick your party.',
  },
]);

/**
 * The Daily Challenge tour on Home, one step at a time ("Next"). `anchor`
 * names the part of the Daily panel it points at; `context` is
 * { twist, trialHeroes: [names], reward }.
 */
const DAILY_TOUR = Object.freeze([
  {
    id: 'daily-intro',
    anchor: 'head',
    text: () => 'The Daily Challenge is open! Every day brings a new one: the same dungeon, party and twist for every player.',
  },
  {
    id: 'daily-twist',
    anchor: 'twist',
    text: ({ twist }) => `Each day has a twist that changes the rules. Today's is ${twist}, so plan your fight around it.`,
  },
  {
    id: 'daily-team',
    anchor: 'team',
    text: ({ trialHeroes }) => [
      'The party is chosen for you.',
      trialHeroes.length ? `Heroes you haven't unlocked yet join on Trial (today: ${trialHeroes.join(' and ')}), so it's a chance to try them.` : null,
      'Everyone fights at base stats, without training, so it\'s fair for all.',
    ].filter(Boolean).join(' '),
  },
  {
    id: 'daily-reward',
    anchor: 'start',
    text: ({ reward }) => `Win for +${reward} renown, and win on days in a row to build a streak 🔥. Lost? Try again: the bonus comes with your first win each day.`,
  },
]);

/** The Workshop tour; `context` is { hasItems, kind } (the open tab's kind, e.g. 'hero'). */
const WORKSHOP_TOUR = Object.freeze([
  {
    id: 'workshop-intro',
    anchor: 'title',
    text: () => 'Welcome to the Workshop! Design your own heroes, enemies and dungeons here. Everything you make is saved in this browser and works offline.',
  },
  {
    id: 'workshop-new',
    anchor: 'new',
    text: () => 'Start something new with these buttons. The first time you open each editor, we\'ll remix a built-in one together and walk through every part of it.',
  },
  {
    id: 'workshop-list',
    anchor: 'tabs',
    text: () => 'What you make or import is listed here by kind. ⚖️ rates a creation\'s power against the built-in ones, and 🎁 Share sends it to friends or the community.',
  },
  {
    id: 'workshop-start',
    anchor: 'start',
    text: ({ hasItems, kind }) => {
      if (hasItems) return 'Pick up where you left off: Edit opens a creation in its editor, and Remix makes your own copy of something you imported.';
      return `Not sure where to start? Let's remix ${EDITOR_TOURS[kind].name} together: you get your own copy to change, and a walk through every part of the ${kind} editor.`;
    },
  },
]);

/**
 * Each Workshop editor's guided tour, and the built-in it remixes to show
 * it: the first time the player opens an editor with New (editorTourWaiting),
 * or from the Workshop tour's last step.
 */
export const EDITOR_TOURS = Object.freeze({
  hero: Object.freeze({ tour: 'hero-editor', remixOf: 'core:koryne', name: 'Koryne', short: 'Koryne' }),
  enemy: Object.freeze({ tour: 'enemy-editor', remixOf: 'core:kragmor', name: 'Kragmor the Ravenous', short: 'Kragmor' }),
  dungeon: Object.freeze({ tour: 'dungeon-editor', remixOf: 'core:emberdeep', name: 'Emberdeep Chasm', short: 'Emberdeep' }),
});

const introStep = (prefix) => ({
  id: `${prefix}-intro`,
  anchor: 'title',
  text: ({ name, original }) => `Let's learn this editor on a real example: ${name}, your own copy of ${original}. Change anything you like, the original stays as it is. Work down the form on the left; the preview on the right updates as you go.`,
});

/**
 * The parts heroes and enemies share (they share an editor). `context`
 * describes the draft as it stands (see CharacterEditorScreen.tourContext),
 * so the numbers match what's on screen.
 */
const characterSteps = (prefix, { who, power, save }) => [
  {
    id: `${prefix}-stats`,
    anchor: 'stats',
    text: ({ health, attack, defense, speed, school }) => `Stats: ${health} health is how much damage it takes to fall. ${attack} attack adds ${attack}% to all its damage and healing, ${defense} defense comes off every hit, and ${speed} speed decides who acts first. Its basic attack, always available, does ${school} damage.`,
  },
  {
    id: `${prefix}-resistances`,
    anchor: 'resistances',
    text: ({ name, resistances }) => `Resistances cut damage from a school by that percentage${resistances ? `: ${name} takes ${resistances}` : ''}. Negative numbers are weaknesses, a fair trade for a stronger ${who}.`,
  },
  {
    id: `${prefix}-abilities`,
    anchor: 'abilities',
    text: ({ abilities, maxAbilities }) => `Abilities are the moves your ${who} picks from each round${abilities ? ` (${abilities})` : ''}. Each has targets, a school, power (boosted by attack), a cooldown in rounds and a speed bonus. You can have up to ${maxAbilities}: add more from the templates at the bottom.`,
  },
  {
    id: `${prefix}-effects`,
    anchor: 'effects',
    text: ({ firstAbility, firstEffects }) => `Effects happen in order: ${firstAbility} ${firstEffects}. Try changing its power and watch the card in the preview change with it.`,
  },
  {
    id: `${prefix}-death-rattle`,
    anchor: 'deathRattle',
    text: ({ name, deathRattle }) => `A death rattle is cast once, by itself, when the card dies: a last blow, a buff for allies, or a drawback that balances a strong card. ${deathRattle ? `${name} has one.` : `${name} has none: pick a template if you'd like one.`}`,
  },
  { id: `${prefix}-power`, anchor: 'power', text: power },
  { id: `${prefix}-save`, anchor: 'save', text: save },
];

/** A walk through the hero editor, on a remix of Koryne. */
const HERO_EDITOR_TOUR = Object.freeze([
  introStep('hero-editor'),
  {
    id: 'hero-editor-identity',
    anchor: 'identity',
    text: ({ role }) => `Identity is who your hero is: a name and class (both required), an optional specialization, then a portrait emoji, card color and a line of lore. The role (${role}) isn't picked here: it comes from what the abilities do.`,
  },
  ...characterSteps('hero-editor', {
    who: 'hero',
    power: () => 'The power rating compares your hero with the built-in ones. Rated above Fair, it can only enter dungeons made by players. The ✅ beside Preview turns to ⚠️ when something needs fixing before you can save.',
    save: () => 'Happy with it? 💾 Save adds your hero to the Workshop, ready to play. 🎁 Save & share also sends it to friends or the community.',
  }),
]);

/** A walk through the enemy editor, on a remix of Kragmor (a boss, so phases are shown too). */
const ENEMY_EDITOR_TOUR = Object.freeze([
  introStep('enemy-editor'),
  {
    id: 'enemy-editor-identity',
    anchor: 'identity',
    text: ({ rank, behavior }) => `Identity: a name, portrait, card color and lore, plus what kind of enemy it is. Rank (${rank}) sets how tough it can be: minions and elites fill a dungeon's waves, and a boss ends it, with more health and phases. Behavior (${behavior}) is how it picks its moves in a fight.`,
  },
  ...characterSteps('enemy-editor', {
    who: 'enemy',
    power: ({ rank }) => `The power rating compares your enemy with built-in ${{ Boss: 'bosses', Elite: 'elites' }[rank] ?? 'minions'}, so you can tell whether it's a fair fight. The ✅ beside Preview turns to ⚠️ when something needs fixing before you can save.`,
    save: () => 'Happy with it? 💾 Save adds your enemy to the Workshop. To fight it, put it in a dungeon: in a wave, or as the boss if its rank is Boss.',
  }).flatMap((step) => (step.anchor === 'deathRattle' ? [step, {
    id: 'enemy-editor-phases',
    anchor: 'phases',
    text: ({ name, boss, phases }) => (boss
      ? `Boss phases: the first time ${name} drops below a health mark, it announces it and gains an effect${phases ? ` (${phases})` : ''}. Give it a long duration to make it last the rest of the fight.`
      : 'Only bosses have phases: set Rank to Boss, and a Boss phases section appears to make it change mid-fight.'),
  }] : [step])),
]);

/** A walk through the dungeon editor, on a remix of Emberdeep Chasm. `context`: see DungeonEditorScreen.tourContext. */
const DUNGEON_EDITOR_TOUR = Object.freeze([
  introStep('dungeon-editor'),
  {
    id: 'dungeon-editor-identity',
    anchor: 'identity',
    text: () => 'Identity: a name, icon, color and description, shown on the dungeon\'s card when players pick where to go.',
  },
  {
    id: 'dungeon-editor-rules',
    anchor: 'rules',
    text: ({ difficulty, scaling, rest }) => `Rules: ${difficulty} star${difficulty === 1 ? '' : 's'} of difficulty (more stars, more renown). Enemies' attack grows ${scaling}% with each wave, and the party heals ${rest}% of their health between waves.`,
  },
  {
    id: 'dungeon-editor-waves',
    anchor: 'waves',
    text: ({ waves, maxWaves }) => `Waves: ${waves} of them here, up to ${maxWaves}, fought in order before the boss. Each wave draws a random number of enemies, between its fewest and most, from its pool.`,
  },
  {
    id: 'dungeon-editor-pool',
    anchor: 'pool',
    text: ({ firstPool }) => `Click enemies to add them to a wave's pool or take them out${firstPool ? `: wave 1 draws from ${firstPool}` : ''}. Your own enemies are listed first, so what you make in the enemy editor can fill your waves.`,
  },
  {
    id: 'dungeon-editor-boss',
    anchor: 'boss',
    text: ({ boss }) => `The final boss${boss ? `, ${boss},` : ''} waits after the last wave. Any enemy can be one, but a boss made in the enemy editor (rank Boss) brings more health and phases.`,
  },
  {
    id: 'dungeon-editor-preview',
    anchor: 'preview',
    text: () => 'The preview shows the dungeon\'s card, what each wave draws from and the boss, as players will see them. The ✅ beside Preview turns to ⚠️ when something needs fixing before you can save.',
  },
  {
    id: 'dungeon-editor-save',
    anchor: 'save',
    text: () => 'Happy with it? 💾 Save adds your dungeon to the Workshop, ready to play. When you share it, any of your own enemies in it come along.',
  },
]);

/** The Community tour; `context` is { online } (whether the community server is connected). */
const COMMUNITY_TOUR = Object.freeze([
  {
    id: 'community-intro',
    anchor: 'title',
    text: () => 'Welcome to the Community! Play what other players made, and share what you make.',
  },
  {
    id: 'community-import',
    anchor: 'import',
    text: () => 'Got a share string, link or code from a friend? Paste it here. You\'ll see exactly what\'s inside before anything is added to your Workshop.',
  },
  {
    id: 'community-browse',
    anchor: 'browse',
    text: ({ online }) => (online
      ? 'Browse what players have published: filter by kind, search and sort. 📥 Get adds it to your Workshop, ready to play, and 👍 likes it.'
      : 'Once the community server is connected, you can browse what players have published here.'),
  },
  {
    id: 'community-share',
    anchor: 'browse',
    text: () => 'To share your own creations, press 🎁 Share on them in the Workshop: send a share string to a friend, or publish them here with a short code anyone can type in.',
  },
]);

/** Step-by-step tours (Next / Skip), by id: the screen or panel they explain. */
const STEP_TOURS = Object.freeze({
  daily: DAILY_TOUR,
  workshop: WORKSHOP_TOUR,
  community: COMMUNITY_TOUR,
  'hero-editor': HERO_EDITOR_TOUR,
  'enemy-editor': ENEMY_EDITOR_TOUR,
  'dungeon-editor': DUNGEON_EDITOR_TOUR,
});

/** Step tours that only run when something starts them (startTour), not on a first visit. */
const ON_REQUEST_TOURS = Object.freeze(Object.values(EDITOR_TOURS).map(({ tour }) => tour));

export class OnboardingService {
  /** `save()` persists the profile (and schedules a cloud sync). `account` is the AccountService (or anything with `user`). */
  /** `temporarilyUnlocked` lists features open at any level (TEMPORARILY_UNLOCKED; tests pass [] for the real rules). */
  constructor({ profile, account = null, save = () => {}, events = null, temporarilyUnlocked = TEMPORARILY_UNLOCKED }) {
    this.temporarilyUnlocked = temporarilyUnlocked;
    this.profile = profile;
    this.account = account;
    this.save = save;
    this.events = events;
    this.hintsDone = new Set(); // combat hints done in this tutorial run
    this.armoryTour = null; // hint ids done while the Armory tour runs, or null
    this.invitesHidden = new Set(); // "Later" on a menu invite, until the next visit to the game
    this.tourSteps = {}; // step tour id → its current step (from the start again on the next visit, if unfinished)
    this.startedTours = new Set(); // on-request tours running now (ON_REQUEST_TOURS)
  }

  /** The first stage the player hasn't completed. */
  get stage() {
    return STAGES.find((stage) => !stage.isComplete(this)).id;
  }

  get hasAccount() {
    return Boolean(this.account?.user);
  }

  /** Whether the player may open a screen (by its App id). */
  canOpen(screenId) {
    return this.lockFor(screenId) === null;
  }

  /**
   * Why a screen can't be opened, or null if it can: { type: 'account' },
   * { type: 'tutorial', name, icon } or { type: 'level', feature, name, icon, level, renownToGo }.
   */
  lockFor(screenId) {
    if (!this.hasAccount) return GUEST_SCREENS.has(screenId) ? null : { type: 'account' };
    if (AFTER_TUTORIAL[screenId] && this.requiresTutorial) return { type: 'tutorial', ...AFTER_TUTORIAL[screenId] };
    const feature = featureOfScreen(screenId);
    return feature ? this.featureLock(feature) : null;
  }

  /** null when a feature (a key of FEATURES) is open, else the level lock: { type: 'level', feature, name, icon, level, renownToGo }. */
  featureLock(feature) {
    const { name, icon, level } = FEATURES[feature];
    if (this.profile.level >= level || this.temporarilyUnlocked.includes(feature)) return null;
    return { type: 'level', feature, name, icon, level, renownToGo: this.renownToLevel(level) };
  }

  /** Renown still needed to reach a level (0 once reached). */
  renownToLevel(level) {
    let needed = 0;
    for (let step = 1; step < level; step += 1) needed += renownForNextLevel(step);
    return Math.max(0, needed - this.profile.renown);
  }

  /** Features still waiting for a level (with an account), soonest first, as featureLock() describes them. */
  upcomingFeatures() {
    if (!this.hasAccount) return [];
    return Object.keys(FEATURES).map((id) => this.featureLock(id)).filter(Boolean).sort((a, b) => a.level - b.level);
  }

  /** Features that open at exactly this level, as FEATURES entries (for the level-up toast). */
  featuresAtLevel(level) {
    return this.hasAccount ? Object.values(FEATURES).filter((feature) => feature.level === level) : [];
  }

  /** Whether a menu item is shown (by its App id). Level-locked items are shown, with their lock (see lockFor). */
  inMenu(screenId) {
    return this.hasAccount || GUEST_MENU.has(screenId);
  }

  /** The Daily Challenge is hidden without an account, and locked until its level. */
  get showsDaily() {
    return this.hasAccount;
  }

  get canPlayDaily() {
    return this.hasAccount && !this.featureLock('daily');
  }

  /** Whether achievements in this category can be suggested as goals (not for features still locked). */
  canPursue(category) {
    if (!this.hasAccount) return !ACCOUNT_GOAL_CATEGORIES.has(category);
    return !Object.keys(FEATURES).some((id) => FEATURES[id].goals === category && this.featureLock(id));
  }

  /** True when a finished run completed the tutorial, or was the player's first win, and they have no account: time to ask for one. */
  shouldPromptAccountAfter(run) {
    return run?.state === RunState.WON && !this.hasAccount && (Boolean(run.tags?.tutorial) || this.profile.stat('runsWon') === 1);
  }

  /**
   * The account pop-up after such a run, as { title, message, declineToHome }, or null.
   * After the tutorial, "Not now" goes to Home, where a bar keeps the offer open.
   */
  accountPromptAfter(run) {
    if (!this.shouldPromptAccountAfter(run)) return null;
    const perks = `take on a new challenge every day, design your own heroes and dungeons, see every hero in the Armory, and share with friends`;
    return run.tags?.tutorial
      ? {
        title: '🎉 Tutorial complete!',
        message: `Well fought! You beat the boss and finished the tutorial, and there's much more to discover. Create a free account to unlock ${ACCOUNT_UNLOCKS}: ${perks}.`,
        declineToHome: true,
      }
      : {
        title: '🎉 You cleared your first dungeon!',
        message: `Create a free account to keep your progress safe and unlock ${ACCOUNT_UNLOCKS}: ${perks}.`,
        declineToHome: false,
      };
  }

  /** True while Home and Play should offer the tutorial (until the first win, with or without an account). */
  get offersTutorial() {
    return this.profile.stat('runsWon') === 0;
  }

  /** New players play the tutorial before choosing their own party (until it's won, or any run was won before this rule). */
  get requiresTutorial() {
    return this.offersTutorial;
  }

  /** True when the tutorial pop-up hasn't been shown yet (it appears once). */
  get shouldPromptTutorial() {
    return this.offersTutorial && !this.profile.data.tutorialPromptedAt;
  }

  /** Each tutorial run teaches from the start. */
  startTutorialHints() {
    this.hintsDone.clear();
  }

  /** The combat hint to show now, as { id, anchor, text, dismissible }, or null. */
  combatHint(context) {
    const hint = COMBAT_HINTS.find((candidate) => !this.hintsDone.has(candidate.id) && candidate.when(context));
    return hint ? { id: hint.id, anchor: hint.anchor, text: hint.text(context, this.hintsDone), dismissible: Boolean(hint.dismissible) } : null;
  }

  /** Something happened in the tutorial fight; finishes the hints it describes. */
  combatEvent(event) {
    COMBAT_HINTS.filter((hint) => !this.hintsDone.has(hint.id) && hint.doneBy(event)).forEach((hint) => this.#hintDone(hint.id));
  }

  /** The break after the tutorial's first wave: congratulations, then on to the boss. */
  tutorialInterlude(bossName) {
    return {
      title: '🎉 You won your first fight!',
      text: `Next comes the final challenge: ${bossName}, the boss of this dungeon.`,
    };
  }

  /** "Got it" on a dismissible hint. */
  dismissHint(id) {
    if (!this.hintsDone.has(id)) this.#hintDone(id);
  }

  #hintDone(id) {
    this.hintsDone.add(id);
    // Analytics: how far new players get through the tutorial
    this.events?.emit('tutorial.step', { id });
  }

  /** The Armory is open and its tour hasn't run yet: the next visit starts it. */
  get shouldTourArmory() {
    return this.hasAccount && !this.featureLock('armory') && !this.tourDone('armory');
  }

  /** Whether heroes can be trained (it's the Armory's job, so it opens with it). */
  get canTrain() {
    return this.canOpen('armory');
  }

  /** Whether a tour ('armory', 'daily', 'workshop', 'community') has run. */
  tourDone(id) {
    return Boolean(this.profile.data.toursDone?.[id]);
  }

  #markTourDone(id) {
    if (this.tourDone(id)) return;
    this.profile.data.toursDone = { ...this.profile.data.toursDone, [id]: Date.now() };
    this.save();
    this.events?.emit('tour.done', { id }); // the next menu invite can show
  }

  /**
   * The menu bubble to show now, as { id, text } (id: the screen it invites to),
   * or null: the first screen that's open and not toured yet, unless put off with "Later".
   */
  get menuInvite() {
    if (!this.hasAccount || this.armoryTourActive) return null;
    const invite = MENU_INVITES.find(({ id }) => this.canOpen(id) && !this.tourDone(id) && !this.invitesHidden.has(id));
    return invite ? { ...invite } : null;
  }

  /** "Later" on a menu invite: hidden until the next visit to the game. */
  hideMenuInvite(id) {
    this.invitesHidden.add(id);
    this.events?.emit('tutorial.step', { id: `${id}-invite-later` });
  }

  startArmoryTour() {
    this.armoryTour = new Set();
  }

  get armoryTourActive() {
    return this.armoryTour !== null;
  }

  /** The Armory hint to show now, as { id, text, dismissible }, or null. */
  armoryHint(context) {
    if (!this.armoryTour) return null;
    const hint = ARMORY_HINTS.find((candidate) => !this.armoryTour.has(candidate.id) && candidate.when(context));
    return hint ? { id: hint.id, text: hint.text(context), dismissible: Boolean(hint.dismissible?.(context)) } : null;
  }

  /** Something happened in the Armory ({ type: 'statTrained' }); finishes the hints it describes. */
  armoryEvent(event) {
    if (!this.armoryTour) return;
    ARMORY_HINTS.filter((hint) => !this.armoryTour.has(hint.id) && hint.doneBy(event)).forEach((hint) => this.#armoryHintDone(hint.id));
  }

  /** "Got it" on an Armory hint. The last one ends the tour. */
  dismissArmoryHint(id) {
    if (this.armoryTour && !this.armoryTour.has(id)) this.#armoryHintDone(id);
  }

  /** Ends the tour for good (finished, or the player left the Armory). */
  endArmoryTour() {
    if (!this.armoryTour) return;
    this.armoryTour = null;
    this.#markTourDone('armory');
  }

  #armoryHintDone(id) {
    this.armoryTour.add(id);
    this.events?.emit('tutorial.step', { id });
    // A hint done out of order also finishes the ones before it (e.g. training straight from the card)
    for (const hint of ARMORY_HINTS) {
      if (hint.id === id) break;
      this.armoryTour.add(hint.id);
    }
    if (ARMORY_HINTS.every((hint) => this.armoryTour.has(hint.id))) this.endArmoryTour();
  }

  /**
   * Whether a step tour (STEP_TOURS) should show: its screen is open and it
   * hasn't run. The Daily tour on Home also waits for any menu invite, so
   * only one bubble shows at a time.
   */
  tourAvailable(id) {
    if (ON_REQUEST_TOURS.includes(id)) return this.startedTours.has(id);
    if (!STEP_TOURS[id] || this.tourDone(id)) return false;
    if (id === 'daily') return this.canPlayDaily && !this.menuInvite;
    return this.hasAccount && this.canOpen(id);
  }

  /** A step tour's current step, as { id, anchor, text, last }, or null. */
  tourStep(id, context) {
    if (!this.tourAvailable(id)) return null;
    const steps = STEP_TOURS[id];
    const index = this.tourSteps[id] ?? 0;
    const step = steps[index];
    return { id: step.id, anchor: step.anchor, text: step.text(context), last: index === steps.length - 1 };
  }

  /** "Next" (or "Got it" on the last step). */
  nextTourStep(id) {
    if (!this.tourAvailable(id)) return;
    const steps = STEP_TOURS[id];
    const index = this.tourSteps[id] ?? 0;
    this.events?.emit('tutorial.step', { id: steps[index].id });
    this.tourSteps[id] = index + 1;
    if (index + 1 >= steps.length) this.endTour(id);
  }

  /**
   * The guided tour (EDITOR_TOURS entry) an editor still has to give, or
   * null: the Workshop's New buttons start it the first time instead of a
   * blank form. Finishing, skipping or leaving it marks it done.
   */
  editorTourWaiting(kind) {
    const tour = EDITOR_TOURS[kind];
    if (!tour || !this.hasAccount || !this.canOpen('workshop')) return null;
    return this.tourDone(tour.tour) || this.startedTours.has(tour.tour) ? null : tour;
  }

  /** Starts an on-request tour from its first step, e.g. the hero editor's when the Workshop tour remixes Koryne. */
  startTour(id) {
    if (!ON_REQUEST_TOURS.includes(id)) return;
    this.startedTours.add(id);
    this.tourSteps[id] = 0;
  }

  /** Ends a step tour for good: finished, skipped, (the Daily one) the player took the challenge, or (an on-request one) they left its screen. */
  endTour(id) {
    this.startedTours.delete(id);
    this.#markTourDone(id);
  }

  /** The pop-up was answered: 'play' or 'explore'. */
  tutorialPrompted(choice) {
    if (this.profile.data.tutorialPromptedAt) return;
    this.profile.data.tutorialPromptedAt = Date.now();
    this.save();
    this.events?.emit('tutorial.prompted', { method: choice });
  }
}
