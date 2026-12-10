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
  });
});
