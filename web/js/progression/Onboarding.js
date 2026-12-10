/**
 * Where a player is in their introduction to the game, so the UI can offer
 * a new player the tutorial without getting in the way of exploring.
 *
 * Stages are worked out from the profile rather than stored: a stage is done
 * when its `isComplete` rule holds, much like the unlock rules in
 * UnlockPolicy.js. That keeps onboarding in step across devices for free
 * (the profile already syncs) and lets players who started before onboarding
 * existed skip it automatically. The only thing stored is when the tutorial
 * pop-up was shown (`tutorialPromptedAt`), so it appears once, not on every visit.
 *
 * Screens ask questions (`offersTutorial`, `shouldPromptTutorial`) and never
 * check the rules themselves, so adding or reordering a stage touches only this file.
 */

/**
 * The tutorial run: one starting damage hero plus a tank and a healer on
 * trial (like the Daily Challenge lends locked heroes), so it teaches what
 * the roles do by playing them.
 */
export const TUTORIAL_RUN = Object.freeze({
  dungeonId: 'core:emberdeep',
  heroIds: Object.freeze(['core:thorne', 'core:koryne', 'core:elara']),
});

const STAGES = Object.freeze([
  {
    // The tutorial is on offer until the player wins a run: the tutorial itself, or one of their own
    id: 'tutorial',
    isComplete: (profile) => profile.stat('runsWon') > 0,
  },
  {
    id: 'playing', // nothing left to introduce
    isComplete: () => false,
  },
]);

export class OnboardingService {
  /** `save()` persists the profile (and schedules a cloud sync). */
  constructor({ profile, save = () => {}, events = null }) {
    this.profile = profile;
    this.save = save;
    this.events = events;
  }

  /** The first stage the player hasn't completed. */
  get stage() {
    return STAGES.find((stage) => !stage.isComplete(this.profile)).id;
  }

  /** True while Home should offer the tutorial. */
  get offersTutorial() {
    return this.stage === 'tutorial';
  }

  /** True when the tutorial pop-up hasn't been shown yet (it appears once). */
  get shouldPromptTutorial() {
    return this.offersTutorial && !this.profile.data.tutorialPromptedAt;
  }

  /** The pop-up was answered: 'play' or 'explore'. */
  tutorialPrompted(choice) {
    if (this.profile.data.tutorialPromptedAt) return;
    this.profile.data.tutorialPromptedAt = Date.now();
    this.save();
    this.events?.emit('tutorial.prompted', { method: choice });
  }
}
