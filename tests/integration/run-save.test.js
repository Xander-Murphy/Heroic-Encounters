import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolverFor } from '../../web/js/engine/targeting.js';
import { MemoryStorageAdapter } from '../../web/js/persistence/storage.js';
import { createServices } from '../../web/js/services.js';
import { GameSession } from '../../web/js/ui/GameSession.js';

/** Plays one round the way the combat screen does, aiming at the last valid target. */
function playRound(session) {
  const { combat } = session.run;
  for (const hero of combat.heroesAwaitingOrders()) {
    const ability = hero.usableAbilities()[0];
    const resolver = resolverFor(ability.target);
    const targets = resolver.requiresChoice ? [resolver.candidates(hero, combat.battlefield).at(-1)] : resolver.resolve(hero, combat.battlefield);
    assert.ok(combat.replaceAction(hero, ability, targets));
  }
  session.recordOrders();
  combat.beginRound();
  let step;
  while ((step = combat.executeNextAction()) !== null) session.run.record(step.results);
  const round = combat.roundNumber;
  session.run.record(combat.finishRound(), round);
  if (!combat.isOver()) combat.planEnemyActions();
  session.roundFinished();
  if (combat.heroesWon() && !session.run.isBossWave) session.continueToNextWave();
}

const snapshot = (run) => ({
  state: run.state,
  wave: run.waveIndex,
  round: run.combat?.roundNumber,
  party: run.party.map((hero) => [hero.health, hero.activeEffects.map((effect) => effect.name), hero.abilities.map((ability) => ability.currentCooldown)]),
  enemies: run.combat?.enemies.map((enemy) => [enemy.contentId, enemy.health, enemy.activeEffects.map((effect) => effect.name)]),
  intents: run.combat?.queuedActions().map((action) => action.describe()),
  log: run.log.flatMap((entry) => entry.lines),
});

describe('GameSession run saving', () => {
  const setup = () => {
    const adapter = new MemoryStorageAdapter();
    const services = createServices({ adapter, fetchImpl: async () => { throw new Error('offline'); } });
    return { adapter, services };
  };

  for (const kind of ['normal', 'daily']) {
    it(`restores a ${kind} run exactly as it was after a reload`, () => {
      const { adapter, services } = setup();
      const session = new GameSession(services);
      if (kind === 'daily') session.startDaily();
      else session.startRun({ dungeonId: 'core:emberdeep', heroIds: ['core:koryne', 'core:braeks', 'core:scatter'] });
      session.startEncounter();
      session.roundFinished();

      for (let i = 0; i < 6 && session.hasActiveRun && !session.run.combat.isOver(); i++) playRound(session);
      const before = snapshot(session.run);

      assert.ok(session.hasActiveRun && !session.run.combat.isOver(), 'the test run should still be going after six rounds');
      const reloaded = new GameSession(services, { adapter });
      assert.equal(reloaded.restore(), true);
      assert.deepEqual(snapshot(reloaded.run), before);
      assert.equal(reloaded.run.tags.daily, session.run.tags.daily);
    });
  }

  it('keeps the training the party had when the run started', () => {
    const { adapter, services } = setup();
    const session = new GameSession(services);
    const heroIds = ['core:koryne', 'core:braeks', 'core:scatter'];
    session.startRun({ dungeonId: 'core:emberdeep', heroIds });
    session.startEncounter();
    playRound(session);
    const before = snapshot(session.run);

    // Pretend the player trained a hero after starting: the restored run must not change
    const points = services.profile.heroPoints;
    services.profile.heroPoints = () => ({ health: 5, attack: 5 });
    const reloaded = new GameSession(services, { adapter });
    assert.equal(reloaded.restore(), true);
    assert.deepEqual(snapshot(reloaded.run), before);
    services.profile.heroPoints = points;
  });

  it('drops a save that no longer replays (content deleted)', () => {
    const { adapter, services } = setup();
    const session = new GameSession(services);
    session.startRun({ dungeonId: 'core:emberdeep', heroIds: ['core:koryne', 'core:braeks', 'core:scatter'] });
    session.startEncounter();
    playRound(session);

    const save = adapter.read('run');
    save.recipe.heroIds[0] = 'h-deleted';
    adapter.write('run', save);
    const reloaded = new GameSession(services, { adapter });
    assert.equal(reloaded.restore(), false);
    assert.equal(reloaded.run, null);
    assert.equal(adapter.read('run'), null);
  });

  it('clears the save when the run ends', () => {
    const { adapter, services } = setup();
    const session = new GameSession(services);
    session.startRun({ dungeonId: 'core:emberdeep', heroIds: ['core:koryne', 'core:braeks', 'core:scatter'] });
    assert.ok(adapter.read('run'));
    session.run.abandon();
    session.endRun();
    assert.equal(adapter.read('run'), null);
  });
});
