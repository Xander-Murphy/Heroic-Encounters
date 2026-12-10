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
 * (`tutorialPromptedAt`) and when the Armory tour ended (`armoryTourAt`), so
 * each appears once, not on every visit.
 *
 * Once the Armory opens (level 2, with an account), a bubble on the menu
 * invites the player in, and their first visit gives a short tour of hero
 * upgrades (ARMORY_HINTS): earning skill points, and spending them. Once the
 * Daily Challenge opens (level 3), Home tours its panel (DAILY_TOUR).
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
const featureOfScreen = (screenId) => Object.keys(FEATURES).find((id) => FEATURES[id].screens.includes(screenId)) ?? null;
/** Screens that also wait for the tutorial to be won (with an account), by App id. */
const AFTER_TUTORIAL = Object.freeze({ profile: { name: 'Profile', icon: '🏅' } });
/** Achievement categories that need an account (the daily challenge, and creating and sharing), so they aren't suggested as goals without one. */
const ACCOUNT_GOAL_CATEGORIES = Object.freeze(new Set(['daily', 'community']));
/** What an account unlocks, for prompts. */
export const ACCOUNT_UNLOCKS = 'your Profile, then the Armory at level 2, the Daily Challenge at level 3, and the Workshop and Community at level 5';
/** What opens the moment the player signs in (the rest waits for levels). */
export const OPEN_WITH_ACCOUNT = 'your Profile';
/** The menu bubble once the Armory opens (see App.js). */
export const ARMORY_INVITE = 'The Armory is open! Visit it to see how your heroes grow stronger.';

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

export class OnboardingService {
  /** `save()` persists the profile (and schedules a cloud sync). `account` is the AccountService (or anything with `user`). */
  constructor({ profile, account = null, save = () => {}, events = null }) {
    this.profile = profile;
    this.account = account;
    this.save = save;
    this.events = events;
    this.hintsDone = new Set(); // combat hints done in this tutorial run
    this.armoryTour = null; // hint ids done while the Armory tour runs, or null
    this.armoryInviteHidden = false; // "Later" on the menu bubble, until the next visit to the game
    this.dailyStep = 0; // the Daily tour's current step (from the start again on the next visit, if unfinished)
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
    if (this.profile.level >= level) return null;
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
    return this.hasAccount && !this.featureLock('armory') && !this.profile.data.armoryTourAt;
  }

  /** Whether heroes can be trained (it's the Armory's job, so it opens with it). */
  get canTrain() {
    return this.canOpen('armory');
  }

  /** Show the menu bubble inviting the player to the Armory (until they visit it, or choose "Later"). */
  get showsArmoryInvite() {
    return this.shouldTourArmory && !this.armoryTourActive && !this.armoryInviteHidden;
  }

  hideArmoryInvite() {
    this.armoryInviteHidden = true;
    this.events?.emit('tutorial.step', { id: 'armory-invite-later' });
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
    if (this.profile.data.armoryTourAt) return;
    this.profile.data.armoryTourAt = Date.now();
    this.save();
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

  /** The Daily Challenge is open and its tour hasn't run (after the Armory invite, so one bubble at a time). */
  get showsDailyTour() {
    return this.canPlayDaily && !this.profile.data.dailyTourAt && !this.showsArmoryInvite;
  }

  /** The Daily tour's current step, as { id, anchor, text, last }, or null. */
  dailyTourHint(context) {
    if (!this.showsDailyTour) return null;
    const step = DAILY_TOUR[this.dailyStep];
    return { id: step.id, anchor: step.anchor, text: step.text(context), last: this.dailyStep === DAILY_TOUR.length - 1 };
  }

  /** "Next" (or "Got it" on the last step). */
  nextDailyHint() {
    if (!this.showsDailyTour) return;
    this.events?.emit('tutorial.step', { id: DAILY_TOUR[this.dailyStep].id });
    this.dailyStep += 1;
    if (this.dailyStep >= DAILY_TOUR.length) this.endDailyTour();
  }

  /** Ends the Daily tour for good: finished, skipped, or the player took the challenge. */
  endDailyTour() {
    if (this.profile.data.dailyTourAt) return;
    this.profile.data.dailyTourAt = Date.now();
    this.save();
  }

  /** The pop-up was answered: 'play' or 'explore'. */
  tutorialPrompted(choice) {
    if (this.profile.data.tutorialPromptedAt) return;
    this.profile.data.tutorialPromptedAt = Date.now();
    this.save();
    this.events?.emit('tutorial.prompted', { method: choice });
  }
}
