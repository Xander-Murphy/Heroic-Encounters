import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mergeSaves } from '../../web/js/persistence/cloudSave.js';
import { MemoryStorageAdapter } from '../../web/js/persistence/storage.js';
import { RunState } from '../../web/js/engine/DungeonRun.js';
import { OnboardingService, TUTORIAL_RUN } from '../../web/js/progression/Onboarding.js';
import { ACHIEVEMENTS } from '../../web/js/progression/achievements.js';
import { Profile } from '../../web/js/progression/Profile.js';
import { nextGoals } from '../../web/js/ui/components/widgets.js';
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
    assert.equal(services.onboarding.stage, 'account', 'next: create an account');
  });

  it('gives players without an account only Home and Play, and everything once signed in', () => {
    const profile = new Profile();
    const account = { user: null };
    const onboarding = new OnboardingService({ profile, account });
    assert.deepEqual(['home', 'play', 'armory', 'workshop', 'community', 'profile', 'settings'].filter((id) => onboarding.inMenu(id)), ['home', 'play']);
    for (const id of ['combat', 'summary', 'settings']) assert.ok(onboarding.canOpen(id), `${id} stays reachable`);
    for (const id of ['workshop', 'edit-hero', 'community', 'armory', 'profile']) assert.equal(onboarding.canOpen(id), false, id);

    account.user = { id: 'u1', username: 'tester' };
    assert.ok(['armory', 'workshop', 'community', 'profile', 'settings'].every((id) => onboarding.inMenu(id) && onboarding.canOpen(id)));
    assert.equal(onboarding.stage, 'tutorial', 'signed in, still offered the tutorial before the first win');
    profile.incrementStat('runsWon');
    assert.equal(onboarding.stage, 'playing');
  });

  it('keeps the daily challenge, and daily and community goals, for players with an account', () => {
    const { services } = setup();
    const categories = () => nextGoals(services, 100).map((goal) => ACHIEVEMENTS.find((achievement) => achievement.name === goal.title)?.category).filter(Boolean);
    assert.equal(services.onboarding.canPlayDaily, false);
    assert.ok(!categories().some((category) => ['daily', 'community'].includes(category)), 'no daily or community goals without an account');

    services.account.state = { token: 't', user: { id: 'u1', username: 'tester' }, lastSyncedAt: null };
    assert.equal(services.onboarding.canPlayDaily, true);
    assert.ok(categories().includes('daily'));
  });

  it('asks for an account after the first win only, and only without one', () => {
    const profile = new Profile();
    const account = { user: null };
    const onboarding = new OnboardingService({ profile, account });
    const won = { state: RunState.WON };
    profile.incrementStat('runsWon');
    assert.equal(onboarding.shouldPromptAccountAfter(won), true);
    assert.equal(onboarding.shouldPromptAccountAfter({ state: RunState.LOST }), false);
    profile.incrementStat('runsWon');
    assert.equal(onboarding.shouldPromptAccountAfter(won), false, 'not on every win');
    profile.data.stats.runsWon = 1;
    account.user = { id: 'u1', username: 'tester' };
    assert.equal(onboarding.shouldPromptAccountAfter(won), false, 'already signed in');
  });

  it('congratulates on finishing the tutorial and sends a "not now" back Home', () => {
    const profile = new Profile();
    const account = { user: null };
    const onboarding = new OnboardingService({ profile, account });
    profile.incrementStat('runsWon');
    const tutorial = onboarding.accountPromptAfter({ state: RunState.WON, tags: { tutorial: true } });
    assert.match(tutorial.title, /Tutorial complete/);
    assert.match(tutorial.message, /more to discover/);
    assert.equal(tutorial.declineToHome, true);
    const firstWin = onboarding.accountPromptAfter({ state: RunState.WON, tags: {} });
    assert.equal(firstWin.declineToHome, false, 'a first win of their own stays on the summary');
    assert.equal(onboarding.accountPromptAfter({ state: RunState.LOST, tags: { tutorial: true } }), null, 'not after losing');
    account.user = { id: 'u1', username: 'tester' };
    assert.equal(onboarding.accountPromptAfter({ state: RunState.WON, tags: { tutorial: true } }), null, 'not when signed in');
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

  it('is one gentle wave, then the dungeon\'s boss at full strength', () => {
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
    assert.equal(run.waveLabel, 'Wave 1 of 1');
    const boss = session.continueToNextWave();
    assert.equal(run.isBossWave, true, 'straight to the boss after the first wave');
    assert.deepEqual(boss.enemies.map((enemy) => enemy.contentId), [services.library.get(TUTORIAL_RUN.dungeonId).boss]);
    assert.ok(boss.enemies.every((enemy) => enemy.attack >= services.library.instantiate(enemy.contentId).attack), 'not softened');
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

    // The boss gets a hint of its own when it appears
    const boss = onboarding.combatHint(context({ bossFight: true, enemyName: 'Kragmor the Ravenous', heroName: 'Koryne', heroRole: 'damage', choosingAbility: false }));
    assert.equal(boss.id, 'boss');
    assert.match(boss.text, /Kragmor the Ravenous is a boss/);
    onboarding.combatEvent({ type: 'abilityChosen', role: 'damage', bossFight: true });
    assert.ok(steps.includes('boss'));
  });

  it('starts over for each tutorial run', () => {
    const { services } = setup();
    services.onboarding.dismissHint('intent');
    new GameSession(services).startTutorial();
    assert.equal(services.onboarding.combatHint(context()).id, 'intent');
  });
});
