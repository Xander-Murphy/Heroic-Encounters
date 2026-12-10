import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mergeSaves } from '../../web/js/persistence/cloudSave.js';
import { MemoryStorageAdapter } from '../../web/js/persistence/storage.js';
import { TUTORIAL_RUN } from '../../web/js/progression/Onboarding.js';
import { createServices } from '../../web/js/services.js';
import { GameSession } from '../../web/js/ui/GameSession.js';

const offline = async () => { throw new Error('offline'); };
const setup = () => {
  const adapter = new MemoryStorageAdapter();
  const services = createServices({ adapter, fetchImpl: offline });
  return { adapter, services };
};

describe('Onboarding', () => {
  it('offers the tutorial until the player wins a run', () => {
    const { services } = setup();
    assert.equal(services.onboarding.offersTutorial, true);
    services.profile.incrementStat('runsFinished');
    assert.equal(services.onboarding.offersTutorial, true, 'a loss is not enough');
    services.profile.incrementStat('runsWon');
    assert.equal(services.onboarding.offersTutorial, false);
    assert.equal(services.onboarding.shouldPromptTutorial, false);
    assert.equal(services.onboarding.stage, 'playing');
  });

  it('shows the tutorial pop-up once, but keeps offering the tutorial', () => {
    const { adapter, services } = setup();
    const emitted = [];
    services.events.on('tutorial.prompted', (payload) => emitted.push(payload.method));
    assert.equal(services.onboarding.shouldPromptTutorial, true);
    services.onboarding.tutorialPrompted('explore');
    services.onboarding.tutorialPrompted('play');
    assert.deepEqual(emitted, ['explore']);
    assert.equal(services.onboarding.shouldPromptTutorial, false);
    assert.equal(services.onboarding.offersTutorial, true);
    assert.equal(createServices({ adapter, fetchImpl: offline }).onboarding.shouldPromptTutorial, false, 'saved');
  });

  it('keeps the pop-up seen on another device when saves merge', () => {
    const merged = mergeSaves({ profile: { tutorialPromptedAt: 0 } }, { profile: { tutorialPromptedAt: 1234 } });
    assert.equal(merged.profile.tutorialPromptedAt, 1234);
  });

  it('starts the tutorial with a balanced party, including heroes not unlocked yet', () => {
    const { adapter, services } = setup();
    const session = new GameSession(services);
    const run = session.startTutorial();
    session.startEncounter();
    assert.deepEqual(run.party.map((hero) => hero.role).sort(), ['damage', 'healer', 'tank']);
    assert.deepEqual(run.party.map((hero) => hero.contentId), [...TUTORIAL_RUN.heroIds]);
    assert.equal(run.dungeon.id, TUTORIAL_RUN.dungeonId);
    assert.equal(run.tags.tutorial, true);
    assert.ok(TUTORIAL_RUN.heroIds.some((id) => !services.progression.isHeroAvailable(services.library.get(id))), 'some heroes are on trial');

    // A refresh, even before the first round, brings the tutorial run back
    const restored = new GameSession(services, { adapter });
    assert.equal(restored.restore(), true);
    assert.equal(restored.run.tags.tutorial, true);
    assert.deepEqual(restored.run.combat.enemies.map((enemy) => enemy.health), run.combat.enemies.map((enemy) => enemy.health));
  });

  it('makes the tutorial\'s first wave a gentle warm-up, and only the first', () => {
    const { services } = setup();
    const session = new GameSession(services);
    const run = session.startTutorial();
    const first = session.startEncounter();
    assert.ok(first.enemies.length <= TUTORIAL_RUN.modifier.params.maxEnemies);
    for (const enemy of first.enemies) {
      const base = services.library.instantiate(enemy.contentId);
      assert.ok(enemy.attack < base.attack, `${enemy.name} hits softer`);
    }
    first.enemies.forEach((enemy) => { enemy.health = 0; });
    const second = session.continueToNextWave();
    assert.equal(run.waveIndex, 1);
    assert.ok(second.enemies.every((enemy) => enemy.attack >= services.library.instantiate(enemy.contentId).attack));
  });
});

describe('Tutorial combat hints', () => {
  const context = (overrides = {}) => ({
    heroName: 'Thorne', heroRole: 'tank', choosingAbility: true, choosingTarget: false, friendlyTarget: false,
    readyToResolve: false, enemyName: 'Ashen Brute', intent: 'Brute Smash → Elara', ...overrides,
  });

  it('shows one hint at a time, each until the player does what it describes', () => {
    const { services } = setup();
    const { onboarding } = services;
    const steps = [];
    services.events.on('tutorial.step', ({ id }) => steps.push(id));
    onboarding.startTutorialHints();

    assert.equal(onboarding.combatHint(context()).id, 'intent');
    onboarding.dismissHint('intent');
    const act = onboarding.combatHint(context());
    assert.equal(act.id, 'act-tank');
    assert.match(act.text, /Pick an action for Thorne/);

    onboarding.combatEvent({ type: 'abilityChosen', role: 'tank' });
    assert.equal(onboarding.combatHint(context({ choosingAbility: false, choosingTarget: true })).id, 'target');
    onboarding.combatEvent({ type: 'targetChosen' });

    const healer = onboarding.combatHint(context({ heroName: 'Elara', heroRole: 'healer' }));
    assert.equal(healer.id, 'act-healer');
    assert.doesNotMatch(healer.text, /Pick an action/, 'only the first role hint says how to pick');

    assert.equal(onboarding.combatHint(context({ choosingAbility: false, readyToResolve: true })).id, 'execute');
    onboarding.combatEvent({ type: 'roundExecuted' });
    assert.deepEqual(steps, ['intent', 'act-tank', 'target', 'execute']);
  });

  it('starts over for each tutorial run', () => {
    const { services } = setup();
    services.onboarding.dismissHint('intent');
    new GameSession(services).startTutorial();
    assert.equal(services.onboarding.combatHint(context()).id, 'intent');
  });
});
