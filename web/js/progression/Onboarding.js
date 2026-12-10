/**
 * Where a player is in their introduction to the game, and which screens
 * they can open, so a new player sees one clear path instead of everything:
 *
 *   tutorial  until the first win  Home and Play only; the tutorial is on offer
 *   account   won, no account      Home and Play only; asked to create an account
 *   playing   signed in            every screen
 *
 * The Daily Challenge also needs an account.
 *
 * Players without an account only ever get Home and Play (plus the screens a
 * run passes through, and Settings, where the account form lives). Signing in
 * opens the full menu, whatever the stage.
 *
 * Stages are worked out from the profile and the account rather than stored:
 * a stage is done when its `isComplete` rule holds, much like the unlock rules
 * in UnlockPolicy.js. That keeps onboarding in step across devices for free.
 * The only thing stored is when the tutorial pop-up was shown
 * (`tutorialPromptedAt`), so it appears once, not on every visit.
 *
 * Screens ask questions (`stage`, `canOpen`, `inMenu`, ...) and never check
 * the rules themselves, so adding or reordering a stage touches only this file.
 */

import { RunState } from '../engine/DungeonRun.js';

/** Screens a player without an account can open: the menu's Home and Play, the screens a run passes through, and Settings (for the account form). */
const GUEST_SCREENS = Object.freeze(new Set(['home', 'play', 'combat', 'summary', 'settings']));
/** Menu items a player without an account sees. */
const GUEST_MENU = Object.freeze(new Set(['home', 'play']));
/** Achievement categories that need an account (the daily challenge, and creating and sharing), so they aren't suggested as goals without one. */
const ACCOUNT_GOAL_CATEGORIES = Object.freeze(new Set(['daily', 'community']));
/** What an account unlocks, for prompts. */
export const ACCOUNT_UNLOCKS = 'the Daily Challenge, Workshop, Armory, Community and Profile';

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

export class OnboardingService {
  /** `save()` persists the profile (and schedules a cloud sync). `account` is the AccountService (or anything with `user`). */
  constructor({ profile, account = null, save = () => {}, events = null }) {
    this.profile = profile;
    this.account = account;
    this.save = save;
    this.events = events;
    this.hintsDone = new Set(); // combat hints done in this tutorial run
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
    return this.hasAccount || GUEST_SCREENS.has(screenId);
  }

  /** Whether a menu item is shown (by its App id). */
  inMenu(screenId) {
    return this.hasAccount || GUEST_MENU.has(screenId);
  }

  /** The Daily Challenge needs an account (it's hidden from new players). */
  get canPlayDaily() {
    return this.hasAccount;
  }

  /** Whether achievements in this category can be suggested as goals. */
  canPursue(category) {
    return this.hasAccount || !ACCOUNT_GOAL_CATEGORIES.has(category);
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

  /** The pop-up was answered: 'play' or 'explore'. */
  tutorialPrompted(choice) {
    if (this.profile.data.tutorialPromptedAt) return;
    this.profile.data.tutorialPromptedAt = Date.now();
    this.save();
    this.events?.emit('tutorial.prompted', { method: choice });
  }
}
