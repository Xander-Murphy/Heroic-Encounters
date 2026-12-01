import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { EventBus } from '../../web/js/EventBus.js';
import { DungeonRun, RunState } from '../../web/js/engine/DungeonRun.js';
import { Random } from '../../web/js/engine/Random.js';
import { mergeSaves, sanitizeSave } from '../../web/js/persistence/cloudSave.js';
import { HERO_MAX_LEVEL, heroLevelInfo, normalizePoints, xpForNextLevel } from '../../web/js/progression/HeroLevels.js';
import { Profile } from '../../web/js/progression/Profile.js';
import { ProgressionService } from '../../web/js/progression/ProgressionService.js';
import { GameSession } from '../../web/js/ui/GameSession.js';
import { makeLibrary } from '../helpers.js';

/** Total experience needed to reach `level` from level 1. */
const xpToReach = (level) => Array.from({ length: level - 1 }, (_, index) => xpForNextLevel(index + 1)).reduce((a, b) => a + b, 0);

describe('HeroLevels', () => {
  it('levels up from experience and stops at the cap', () => {
    assert.deepEqual(heroLevelInfo(0), { level: 1, intoLevel: 0, needed: xpForNextLevel(1) });
    assert.equal(heroLevelInfo(xpToReach(3) + 5).level, 3);
    assert.equal(heroLevelInfo(xpToReach(3) + 5).intoLevel, 5);
    assert.deepEqual(heroLevelInfo(xpToReach(HERO_MAX_LEVEL) * 10), { level: HERO_MAX_LEVEL, intoLevel: 0, needed: null });
  });

  it('keeps spent points within each stat limit and the points the level has earned', () => {
    assert.deepEqual(normalizePoints({ health: 9, defense: 9, bogus: 3 }, HERO_MAX_LEVEL), { health: 5, defense: 2 });
    // Level 3 has earned 2 points: anything over is taken back from later stats first
    assert.deepEqual(normalizePoints({ health: 1, attack: 1, defense: 1 }, 3), { health: 1, attack: 1 });
    assert.deepEqual(normalizePoints({ health: -2, attack: 'x' }, 5), {});
  });
});

describe('Profile hero training', () => {
  it('spends earned points, respects limits and resets for free', () => {
    const profile = new Profile();
    assert.equal(profile.trainStat('h', 'health'), false, 'level 1 has no points');
    assert.equal(profile.addHeroXp('h', xpToReach(4)), 3);
    assert.equal(profile.unspentPoints('h'), 3);
    assert.ok(profile.trainStat('h', 'defense'));
    assert.ok(profile.trainStat('h', 'defense'));
    assert.equal(profile.trainStat('h', 'defense'), false, 'defense is capped at 2 points');
    assert.ok(profile.trainStat('h', 'attack'));
    assert.equal(profile.trainStat('h', 'health'), false, 'no points left');
    assert.deepEqual(profile.heroPoints('h'), { defense: 2, attack: 1 });
    assert.ok(profile.resetHeroPoints('h'));
    assert.deepEqual(profile.heroPoints('h'), {});
    assert.equal(profile.unspentPoints('h'), 3);
  });
});

describe('Hero progression in runs', () => {
  const setup = () => {
    const { library } = makeLibrary();
    const events = new EventBus();
    const profile = new Profile();
    const progression = new ProgressionService({ profile, library, events, store: null });
    return { library, profile, progression, session: new GameSession({ library, progression }) };
  };
  const team = ['core:koryne', 'core:genjo', 'core:braeks'];

  it('gives every hero in the party the run renown as experience, not achievement renown', () => {
    const { library, profile, progression } = setup();
    const run = new DungeonRun({
      dungeon: library.get('core:emberdeep'), party: team.map((id) => library.instantiate(id)),
      enemyFactory: library.enemyFactory, rng: new Random(1),
    });
    run.state = RunState.WON;
    run.waveIndex = run.dungeon.waves.length;
    Object.assign(run.stats, { enemiesDefeated: 10, encountersWon: 4, rounds: 20, bossDefeated: true });

    const report = progression.completeRun(run);
    const runRenown = report.lines.filter((line) => !line.label.startsWith('Achievement')).reduce((sum, line) => sum + line.amount, 0);
    assert.ok(report.achievements.length > 0, 'the first clear also earns achievements');
    assert.deepEqual(report.heroXp.map((entry) => entry.id), team);
    for (const entry of report.heroXp) {
      assert.equal(entry.xp, runRenown);
      assert.equal(profile.heroLevelInfo(entry.id).level, heroLevelInfo(runRenown).level);
    }
  });

  it('uses trained stats in normal runs but base stats in the daily challenge', () => {
    const { library, profile, progression, session } = setup();
    for (const hero of library.heroes({ source: 'core' })) {
      profile.addHeroXp(hero.id, xpToReach(3));
      progression.trainStat(hero.id, 'health');
      progression.trainStat(hero.id, 'attack');
    }
    const base = library.instantiate('core:koryne');
    const [koryne] = session.startRun({ dungeonId: 'core:emberdeep', heroIds: team }).party;
    assert.equal(koryne.maxHealth, base.maxHealth + 3);
    assert.equal(koryne.health, koryne.maxHealth);
    assert.equal(koryne.attack, base.attack + 2);

    // Compare with an untrained player's daily: the day's twist can change stats too (e.g. +12 attack)
    const untrained = setup().session.startDaily().party;
    session.startDaily().party.forEach((hero, index) => {
      assert.equal(hero.contentId, untrained[index].contentId);
      assert.equal(hero.maxHealth, untrained[index].maxHealth);
      assert.equal(hero.attack, untrained[index].attack);
    });
  });
});

describe('hero progress in cloud saves', () => {
  it('keeps the most experience and the most recently changed points', () => {
    const merged = mergeSaves(
      { profile: { heroProgress: { h: { xp: 5000, points: { health: 5, attack: 4 }, pointsAt: 100 } } } },
      { profile: { heroProgress: { h: { xp: 200, points: { defense: 1 }, pointsAt: 200 } } } },
    );
    assert.deepEqual(merged.profile.heroProgress.h, { xp: 5000, points: { defense: 1 }, pointsAt: 200 });
  });

  it('drops impossible allocations when sanitizing', () => {
    const { profile } = sanitizeSave({ profile: { heroProgress: { h: { xp: 0, points: { health: 5 }, pointsAt: 1 }, 'bad id!': { xp: 1 } } } });
    assert.deepEqual(profile.heroProgress, { h: { xp: 0, points: {}, pointsAt: 1 } });
  });
});
