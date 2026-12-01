/**
 * Hero levels and skill points, in one place for balancing.
 *
 * Every hero in a party earns experience equal to the renown its run earned
 * (achievements and the daily bonus excluded). Each level after the first
 * gives one skill point to spend on a stat. Each stat has its own gain per
 * point and its own limit: defense comes off every hit, so it is capped low
 * to stop it being the only sensible choice.
 *
 * Trained stats apply to normal runs only. The daily challenge uses base
 * stats so it stays the same for every player.
 */
export const HERO_MAX_LEVEL = 10;

export const TRAINABLE_STATS = Object.freeze([
  { id: 'health', label: 'Health', icon: '❤️', perPoint: 3, maxPoints: 5 },
  { id: 'attack', label: 'Attack', icon: '⚔️', perPoint: 2, maxPoints: 5 },
  { id: 'speed', label: 'Speed', icon: '💨', perPoint: 2, maxPoints: 5 },
  { id: 'defense', label: 'Defense', icon: '🛡️', perPoint: 1, maxPoints: 2 },
]);

const statById = Object.fromEntries(TRAINABLE_STATS.map((stat) => [stat.id, stat]));

/** Experience needed to go from `level` to `level + 1`. */
export const xpForNextLevel = (level) => 150 + 75 * (level - 1);

/** { level, intoLevel, needed } from total experience; `needed` is null at the level cap. */
export function heroLevelInfo(xp) {
  let level = 1;
  let remaining = Math.max(0, xp);
  while (level < HERO_MAX_LEVEL && remaining >= xpForNextLevel(level)) {
    remaining -= xpForNextLevel(level);
    level += 1;
  }
  return level === HERO_MAX_LEVEL
    ? { level, intoLevel: 0, needed: null }
    : { level, intoLevel: remaining, needed: xpForNextLevel(level) };
}

export const pointsForLevel = (level) => Math.max(0, Math.min(level, HERO_MAX_LEVEL) - 1);

/**
 * Spent points cleaned up for a hero of `level`: only known stats, each
 * within its limit, and never more in total than the level has earned
 * (anything over is taken back from the last stats in the list first).
 */
export function normalizePoints(points, level) {
  let left = pointsForLevel(level);
  const result = {};
  for (const stat of TRAINABLE_STATS) {
    const raw = Number(points?.[stat.id]);
    const spent = Math.min(Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0, stat.maxPoints, left);
    if (spent > 0) result[stat.id] = spent;
    left -= spent;
  }
  return result;
}

export const pointsSpent = (points) => Object.values(points).reduce((sum, value) => sum + value, 0);

export const canTrain = (points, level, statId) => Boolean(statById[statId])
  && pointsSpent(points) < pointsForLevel(level)
  && (points[statId] ?? 0) < statById[statId].maxPoints;

/** The stat bonuses that `points` give, e.g. { health: 9, attack: 4 }. */
export function statBonuses(points) {
  return Object.fromEntries(Object.entries(points).map(([id, spent]) => [id, spent * statById[id].perPoint]));
}

/** Add trained stats to a freshly made hero (changes and returns it). */
export function applyTraining(hero, points) {
  const bonus = statBonuses(points);
  hero.maxHealth += bonus.health ?? 0;
  hero.health = hero.maxHealth;
  hero.attack += bonus.attack ?? 0;
  hero.speed += bonus.speed ?? 0;
  hero.defense += bonus.defense ?? 0;
  return hero;
}
