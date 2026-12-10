import { achievementById } from './achievements.js';

/**
 * Decides whether the player may use a built-in hero or dungeon.
 *
 * Built-in content carries an `unlock` rule; anything the player made or
 * imported is always available (it's theirs). Each rule type is a small
 * strategy object, so a new kind of unlock is one new entry.
 */
const RULES = Object.freeze({
  default: {
    isMet: () => true,
    describe: () => 'Available from the start',
  },
  level: {
    isMet: (rule, profile) => profile.level >= rule.value,
    describe: (rule) => `Reach level ${rule.value}`,
  },
  achievement: {
    isMet: (rule, profile) => profile.hasAchievement(rule.value),
    describe: (rule) => `Earn "${achievementById(rule.value)?.name ?? rule.value}"`,
  },
  clear: {
    isMet: (rule, profile) => profile.hasCleared(rule.value),
    describe: (rule, nameOf) => `Clear ${nameOf(rule.value) ?? rule.value}`,
  },
});

export class UnlockPolicy {
  /** `nameOf(id)` names the content a rule refers to (e.g. the dungeon to clear). */
  constructor(profile, { nameOf = () => null } = {}) {
    this.profile = profile;
    this.nameOf = nameOf;
  }

  #ruleFor(definition) {
    return RULES[definition.unlock?.type] ?? RULES.default;
  }

  isUnlocked(definition) {
    return this.#ruleFor(definition).isMet(definition.unlock ?? {}, this.profile);
  }

  requirement(definition) {
    return this.#ruleFor(definition).describe(definition.unlock ?? {}, this.nameOf);
  }
}
