import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mergeSaves } from '../../web/js/persistence/cloudSave.js';
import { MemoryStorageAdapter } from '../../web/js/persistence/storage.js';
import { RunState } from '../../web/js/engine/DungeonRun.js';
import { OnboardingService, TUTORIAL_RUN } from '../../web/js/progression/Onboarding.js';
import { ACHIEVEMENTS } from '../../web/js/progression/achievements.js';
import { Profile, renownForNextLevel } from '../../web/js/progression/Profile.js';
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
  it('makes the tutorial the first run, until the player wins it', () => {
    const { services } = setup();
    assert.equal(services.onboarding.offersTutorial, true);
    assert.equal(services.onboarding.requiresTutorial, true, 'the first run is the tutorial');
    services.profile.incrementStat('runsFinished');
    assert.equal(services.onboarding.offersTutorial, true, 'a loss is not enough');
    assert.equal(services.onboarding.requiresTutorial, true, 'losing it means another go');
    services.profile.incrementStat('runsWon');
    assert.equal(services.onboarding.offersTutorial, false);
    assert.equal(services.onboarding.requiresTutorial, false, 'then any party and dungeon');
    assert.equal(services.onboarding.shouldPromptTutorial, false);
    assert.equal(services.onboarding.stage, 'account', 'next: create an account');
  });

  it('gives players without an account only Home and Play, and the full menu once signed in', () => {
    const profile = new Profile();
    const account = { user: null };
    const onboarding = new OnboardingService({ profile, account });
    assert.deepEqual(['home', 'play', 'armory', 'workshop', 'community', 'profile', 'settings'].filter((id) => onboarding.inMenu(id)), ['home', 'play']);
    for (const id of ['combat', 'summary', 'settings']) assert.ok(onboarding.canOpen(id), `${id} stays reachable`);
    for (const id of ['workshop', 'edit-hero', 'community', 'armory', 'profile']) assert.equal(onboarding.canOpen(id), false, id);

    account.user = { id: 'u1', username: 'tester' };
    assert.ok(['armory', 'workshop', 'community', 'profile', 'settings'].every((id) => onboarding.inMenu(id)), 'every item is in the menu');
    assert.ok(onboarding.canOpen('settings'));
    assert.deepEqual(onboarding.lockFor('profile'), { type: 'tutorial', name: 'Profile', icon: '🏅' }, 'Profile waits for the tutorial');
    assert.equal(onboarding.stage, 'tutorial', 'signed in, still offered the tutorial before the first win');
    profile.incrementStat('runsWon');
    assert.equal(onboarding.canOpen('profile'), true);
    assert.equal(onboarding.stage, 'playing');
  });

  it('locks the Armory until level 2, the Daily Challenge until 3, and the Workshop and Community until 5', () => {
    const profile = new Profile();
    const onboarding = new OnboardingService({ profile, account: { user: { id: 'u1', username: 'tester' } } });
    const levelUpTo = (level) => { while (profile.level < level) profile.addRenown(10); };

    assert.equal(onboarding.canOpen('armory'), false);
    assert.equal(onboarding.canTrain, false, 'training is the Armory\'s');
    assert.equal(onboarding.canPlayDaily, false);
    assert.equal(onboarding.showsDaily, true, 'shown, but locked');
    const workshop = onboarding.lockFor('edit-dungeon');
    assert.deepEqual([workshop.type, workshop.name, workshop.level], ['level', 'Workshop', 5], 'the editors belong to the Workshop');
    assert.equal(workshop.renownToGo, renownForNextLevel(1) + renownForNextLevel(2) + renownForNextLevel(3) + renownForNextLevel(4));
    assert.deepEqual(onboarding.upcomingFeatures().map((lock) => lock.name), ['Armory', 'Daily Challenge', 'Workshop', 'Community']);

    levelUpTo(2);
    assert.equal(onboarding.canOpen('armory'), true);
    assert.equal(onboarding.canTrain, true);

    levelUpTo(3);
    assert.equal(onboarding.canPlayDaily, true);
    assert.equal(onboarding.canOpen('community'), false);
    assert.deepEqual(onboarding.featuresAtLevel(5).map((feature) => feature.name), ['Workshop', 'Community']);
    levelUpTo(5);
    assert.ok(['workshop', 'edit-hero', 'community'].every((id) => onboarding.canOpen(id)));
    assert.deepEqual(onboarding.upcomingFeatures(), []);
  });

  it('suggests goals only for what the player can do, and the next unlock first', () => {
    const { services } = setup();
    const categories = () => nextGoals(services, 100).map((goal) => ACHIEVEMENTS.find((achievement) => achievement.name === goal.title)?.category).filter(Boolean);
    assert.ok(!categories().some((category) => ['daily', 'community'].includes(category)), 'no daily or community goals without an account');

    services.account.state = { token: 't', user: { id: 'u1', username: 'tester' }, lastSyncedAt: null };
    assert.equal(nextGoals(services)[0].title, 'Unlock the Armory');
    while (services.profile.level < 2) services.profile.addRenown(10);
    assert.equal(nextGoals(services)[0].title, 'Unlock the Daily Challenge');
    assert.ok(!categories().includes('daily'), 'not before level 3');
    while (services.profile.level < 3) services.profile.addRenown(10);
    assert.ok(categories().includes('daily'));
    assert.equal(nextGoals(services)[0].title, 'Unlock the Workshop');
    assert.ok(!categories().includes('community'), 'creating and sharing wait for level 5');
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
    const merged = mergeSaves({ profile: { tutorialPromptedAt: 0, armoryTourAt: 99, dailyTourAt: 0 } }, { profile: { tutorialPromptedAt: 1234, armoryTourAt: 0, dailyTourAt: 7 } });
    assert.equal(merged.profile.tutorialPromptedAt, 1234);
    assert.equal(merged.profile.armoryTourAt, 99, 'the Armory tour runs once across devices');
    assert.equal(merged.profile.dailyTourAt, 7);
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

  it('invites the player to the Armory once it opens, and tours hero training there once', () => {
    const profile = new Profile();
    const account = { user: null };
    const steps = [];
    const onboarding = new OnboardingService({ profile, account, events: { emit: (name, { id }) => steps.push(id) } });
    while (profile.level < 2) profile.addRenown(10);
    assert.equal(onboarding.showsArmoryInvite, false, 'needs an account');
    account.user = { id: 'u1', username: 'tester' };
    assert.equal(onboarding.shouldTourArmory, true);
    assert.equal(onboarding.showsArmoryInvite, true);
    assert.equal(onboarding.armoryHint({ heroName: 'Koryne', unspent: 1, dialogOpen: false }), null, 'nothing until the tour starts');

    onboarding.startArmoryTour();
    assert.equal(onboarding.showsArmoryInvite, false, 'not while visiting');
    const onCard = onboarding.armoryHint({ heroName: 'Koryne', unspent: 1, dialogOpen: false });
    assert.equal(onCard.id, 'armory-train');
    assert.match(onCard.text, /Koryne has a point waiting: press Train/);
    const inDialog = onboarding.armoryHint({ heroName: 'Koryne', unspent: 1, dialogOpen: true });
    assert.equal(inDialog.id, 'armory-stats');
    assert.equal(inDialog.dismissible, false, 'spend the point to go on');
    onboarding.armoryEvent({ type: 'statTrained' });
    const last = onboarding.armoryHint({ heroName: 'Koryne', unspent: 0, dialogOpen: false });
    assert.equal(last.id, 'armory-done');
    onboarding.dismissArmoryHint('armory-done');
    assert.deepEqual(steps, ['armory-train', 'armory-stats', 'armory-done']);
    assert.equal(onboarding.armoryTourActive, false);
    assert.ok(profile.data.armoryTourAt > 0);
    assert.equal(onboarding.shouldTourArmory, false, 'only once');
    assert.equal(onboarding.showsArmoryInvite, false);
  });

  it('keeps the Armory invite closed for the session after "Later", and locked below level 2', () => {
    const profile = new Profile();
    const onboarding = new OnboardingService({ profile, account: { user: { id: 'u1', username: 'tester' } } });
    assert.equal(onboarding.showsArmoryInvite, false, 'the Armory is still locked');
    while (profile.level < 2) profile.addRenown(10);
    assert.equal(onboarding.showsArmoryInvite, true);
    onboarding.hideArmoryInvite();
    assert.equal(onboarding.showsArmoryInvite, false);
    assert.equal(new OnboardingService({ profile, account: { user: { id: 'u1', username: 'tester' } } }).showsArmoryInvite, true, 'back on the next visit');
  });

  it('lets a hero with no points skip ahead, and ends the tour on leaving the Armory', () => {
    const profile = new Profile();
    const onboarding = new OnboardingService({ profile, account: { user: { id: 'u1', username: 'tester' } } });
    while (profile.level < 2) profile.addRenown(10);
    onboarding.startArmoryTour();
    const inDialog = onboarding.armoryHint({ heroName: 'Koryne', unspent: 0, dialogOpen: true });
    assert.equal(inDialog.dismissible, true);
    onboarding.dismissArmoryHint('armory-stats');
    assert.equal(onboarding.armoryHint({ heroName: 'Koryne', unspent: 0, dialogOpen: false }).id, 'armory-done', 'the Train hint is done too');
    onboarding.endArmoryTour();
    assert.equal(onboarding.armoryHint({ heroName: 'Koryne', unspent: 0, dialogOpen: false }), null);
    assert.equal(onboarding.shouldTourArmory, false);
  });

  it('tours the Daily Challenge on Home once it opens, one step at a time', () => {
    const profile = new Profile();
    const steps = [];
    const onboarding = new OnboardingService({ profile, account: { user: { id: 'u1', username: 'tester' } }, events: { emit: (name, { id }) => steps.push(id) } });
    const context = { twist: 'Swift Foes', trialHeroes: ['Thorne', 'Morwen'], reward: 75 };
    profile.data.armoryTourAt = 1; // the Armory invite is done with
    while (profile.level < 2) profile.addRenown(10);
    assert.equal(onboarding.dailyTourHint(context), null, 'not before the Daily Challenge opens');
    while (profile.level < 3) profile.addRenown(10);

    const seen = [];
    for (let hint = onboarding.dailyTourHint(context); hint; hint = onboarding.dailyTourHint(context)) {
      seen.push(hint);
      onboarding.nextDailyHint();
    }
    assert.deepEqual(seen.map((hint) => hint.anchor), ['head', 'twist', 'team', 'start']);
    assert.match(seen[1].text, /Today's is Swift Foes/);
    assert.match(seen[2].text, /join on Trial \(today: Thorne and Morwen\)/);
    assert.match(seen[3].text, /\+75 renown/);
    assert.deepEqual(seen.map((hint) => hint.last), [false, false, false, true]);
    assert.deepEqual(steps, ['daily-intro', 'daily-twist', 'daily-team', 'daily-reward']);
    assert.ok(profile.data.dailyTourAt > 0, 'only once');
  });

  it('waits for the Armory invite, and ends when skipped or the challenge is taken', () => {
    const profile = new Profile();
    const onboarding = new OnboardingService({ profile, account: { user: { id: 'u1', username: 'tester' } } });
    const context = { twist: 'Swift Foes', trialHeroes: [], reward: 75 };
    while (profile.level < 3) profile.addRenown(10);
    assert.equal(onboarding.showsDailyTour, false, 'one bubble at a time: the Armory invite first');
    onboarding.hideArmoryInvite();
    assert.equal(onboarding.dailyTourHint(context).id, 'daily-intro');
    onboarding.nextDailyHint();
    assert.doesNotMatch(onboarding.dailyTourHint(context).text, /Trial/, 'no trial heroes today');
    onboarding.nextDailyHint();
    assert.doesNotMatch(onboarding.dailyTourHint(context).text, /Trial/);
    onboarding.endDailyTour();
    assert.equal(onboarding.dailyTourHint(context), null);
  });
});
