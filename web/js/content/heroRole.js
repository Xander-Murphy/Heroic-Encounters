import { EffectType, Stat, isFriendlyTarget } from '../engine/types.js';

/**
 * Works out a player-made hero's party role from what its abilities do,
 * instead of letting the creator pick one.
 *
 * Each ability gets one focus: healing, defense, damage or utility. The
 * hero's role is the focus that more than half of its abilities share; if
 * no focus has a majority (e.g. two heals and two attacks), it's a hybrid.
 * The basic attack is ignored, since every hero has the same one.
 */

export const AbilityFocus = Object.freeze({
  HEALING: 'healing',
  DEFENSE: 'defense',
  DAMAGE: 'damage',
  UTILITY: 'utility',
});

const ROLE_FOR_FOCUS = Object.freeze({
  [AbilityFocus.HEALING]: 'healer',
  [AbilityFocus.DEFENSE]: 'tank',
  [AbilityFocus.DAMAGE]: 'damage',
  [AbilityFocus.UTILITY]: 'support',
});

const DEFENSIVE_STATS = [Stat.DEFENSE, Stat.RESISTANCE];

/** The main thing one ability does. A heal wins over defense, and defense over damage. */
export function abilityFocus(ability) {
  const effects = Array.isArray(ability?.effects) ? ability.effects : [];
  const found = new Set();
  for (const effect of effects) {
    // An effect lands on the caster's side if the ability targets allies, or the effect is marked "self"
    const onOwnSide = effect?.self === true || isFriendlyTarget(ability.target);
    const status = effect?.type === 'status' ? effect.status ?? {} : null;
    if (effect?.type === 'heal') found.add(AbilityFocus.HEALING);
    else if (effect?.type === 'dispel' && effect.harmful !== false && onOwnSide) found.add(AbilityFocus.HEALING);
    else if (effect?.type === 'damage' || effect?.type === 'lifesteal') found.add(AbilityFocus.DAMAGE);
    else if (status) {
      if (status.type === EffectType.HEAL_OVER_TIME && onOwnSide) found.add(AbilityFocus.HEALING);
      else if (status.type === EffectType.TAUNT) found.add(AbilityFocus.DEFENSE);
      else if (status.type === EffectType.IMMUNITY && onOwnSide) found.add(AbilityFocus.DEFENSE);
      else if (status.type === EffectType.BUFF && onOwnSide && DEFENSIVE_STATS.includes(status.stat)) found.add(AbilityFocus.DEFENSE);
      else if (status.type === EffectType.DAMAGE_OVER_TIME && !onOwnSide) found.add(AbilityFocus.DAMAGE);
    }
  }
  return [AbilityFocus.HEALING, AbilityFocus.DEFENSE, AbilityFocus.DAMAGE].find((focus) => found.has(focus)) ?? AbilityFocus.UTILITY;
}

/** How many abilities have each focus, e.g. { healing: 2, damage: 1 }. */
export function focusCounts(definition) {
  const counts = {};
  for (const ability of Array.isArray(definition?.abilities) ? definition.abilities : []) {
    const focus = abilityFocus(ability);
    counts[focus] = (counts[focus] ?? 0) + 1;
  }
  return counts;
}

/** 'healer' | 'tank' | 'damage' | 'support' | 'hybrid' for a hero definition. */
export function deriveHeroRole(definition) {
  const counts = Object.entries(focusCounts(definition));
  const total = counts.reduce((sum, [, count]) => sum + count, 0);
  if (!total) return 'damage';
  const [focus, count] = counts.sort((a, b) => b[1] - a[1])[0];
  return count * 2 > total ? ROLE_FOR_FOCUS[focus] : 'hybrid';
}
