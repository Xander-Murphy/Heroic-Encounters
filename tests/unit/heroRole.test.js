import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ContentSource } from '../../web/js/content/ContentLibrary.js';
import { abilityFocus, deriveHeroRole } from '../../web/js/content/heroRole.js';
import { validateDefinition } from '../../web/js/content/schema.js';
import { Profile, renownForNextLevel } from '../../web/js/progression/Profile.js';
import { CUSTOM_HERO_LEVEL, ProgressionService } from '../../web/js/progression/ProgressionService.js';
import { ShareService } from '../../web/js/sharing/ShareService.js';
import { ABILITY_PRESETS } from '../../web/js/ui/workshop/presets.js';
import { heroDef, makeLibrary } from '../helpers.js';

const preset = (id) => ABILITY_PRESETS.find((entry) => entry.id === id).build();
const heroWith = (...presetIds) => heroDef({ abilities: presetIds.map(preset) });

describe('Hero roles from abilities', () => {
  it('gives each ability one focus', () => {
    assert.equal(abilityFocus(preset('heal')), 'healing');
    assert.equal(abilityFocus(preset('cleanse')), 'healing');
    assert.equal(abilityFocus(preset('taunt')), 'defense');
    assert.equal(abilityFocus(preset('aoe_taunt')), 'defense');
    assert.equal(abilityFocus(preset('immunity')), 'defense');
    assert.equal(abilityFocus(preset('team_buff')), 'defense', 'a party defense buff');
    assert.equal(abilityFocus(preset('strike')), 'damage');
    assert.equal(abilityFocus(preset('dot')), 'damage');
    assert.equal(abilityFocus(preset('lifesteal')), 'damage');
    assert.equal(abilityFocus(preset('buff')), 'utility', 'an attack buff');
  });

  it('uses the focus most abilities share', () => {
    assert.equal(deriveHeroRole(heroWith('heal', 'group_heal', 'strike')), 'healer');
    assert.equal(deriveHeroRole(heroWith('taunt', 'immunity', 'strike')), 'tank');
    assert.equal(deriveHeroRole(heroWith('strike', 'aoe', 'heal')), 'damage');
    assert.equal(deriveHeroRole(heroWith('buff', 'buff', 'strike')), 'support');
    assert.equal(deriveHeroRole(heroWith('heal')), 'healer');
  });

  it('calls an even spread a hybrid', () => {
    assert.equal(deriveHeroRole(heroWith('heal', 'taunt', 'strike')), 'hybrid');
    assert.equal(deriveHeroRole(heroWith('heal', 'heal', 'strike', 'strike')), 'hybrid');
    assert.equal(deriveHeroRole(heroWith('heal', 'taunt')), 'hybrid');
  });

  it('accepts hybrid as a valid role', () => {
    const { valid, value } = validateDefinition(heroDef({ role: 'hybrid' }));
    assert.ok(valid);
    assert.equal(value.role, 'hybrid');
  });
});

describe('Custom hero rules', () => {
  const setup = (level = 1) => {
    const { library } = makeLibrary();
    const profile = new Profile();
    let renown = 0;
    for (let l = 1; l < level; l++) renown += renownForNextLevel(l);
    profile.addRenown(renown);
    const progression = new ProgressionService({ profile, library, events: null, store: null });
    const save = (definition) => library.save(definition, { source: ContentSource.CREATED }).definition;
    return { library, profile, progression, save };
  };
  const fair = () => heroDef({ name: 'Fair', className: 'Test', health: 90, attack: 20, defense: 1, speed: 6, abilities: [preset('strike'), preset('aoe')] });
  const overtuned = () => heroDef({ name: 'Brute', className: 'Test', health: 500, attack: 60, defense: 20, speed: 20, abilities: [preset('strike'), preset('aoe'), preset('heal'), preset('aoe_taunt')] });

  it(`needs level ${CUSTOM_HERO_LEVEL} to use created or imported heroes`, () => {
    const low = setup(CUSTOM_HERO_LEVEL - 1);
    const hero = low.save(fair());
    assert.equal(low.progression.isHeroAvailable(hero), false);
    assert.match(low.progression.heroRequirement(hero), new RegExp(`level ${CUSTOM_HERO_LEVEL}`));
    assert.ok(low.progression.availableHeroes().every((definition) => definition.id !== hero.id));

    const high = setup(CUSTOM_HERO_LEVEL);
    assert.equal(high.progression.isHeroAvailable(high.save(fair())), true);
  });

  it(`needs level ${CUSTOM_HERO_LEVEL} to upload heroes, but not dungeons`, async () => {
    const low = setup(1);
    const hero = low.save(fair());
    assert.match(low.progression.publishBlockedReason(hero), /level/);
    assert.equal(low.progression.publishBlockedReason({ kind: 'dungeon' }), null);

    const calls = [];
    const sharing = new ShareService({
      library: low.library,
      api: { available: true, publish: async (upload) => { calls.push(upload); return { code: 'AAAA-BBBB' }; } },
      publishBlockedReason: (definition) => low.progression.publishBlockedReason(definition),
    });
    await assert.rejects(sharing.publish(hero.id), /level/);
    assert.equal(calls.length, 0, 'nothing reached the server');

    assert.equal(setup(CUSTOM_HERO_LEVEL).progression.publishBlockedReason(hero), null);
  });

  it('keeps built-in dungeons to built-in heroes and custom heroes rated Fair or below', () => {
    const { library, progression, save } = setup(CUSTOM_HERO_LEVEL);
    const emberdeep = library.get('core:emberdeep');
    const fairHero = save(fair());
    const strongHero = save(overtuned());
    assert.equal(progression.heroFitsDungeon(library.get('core:thorne'), emberdeep), true);
    assert.equal(progression.heroFitsDungeon(fairHero, emberdeep), true);
    assert.equal(progression.heroFitsDungeon(strongHero, emberdeep), false);
    assert.equal(progression.partyProblem(emberdeep, ['core:koryne', 'core:genjo', fairHero.id]), null);
    assert.match(progression.partyProblem(emberdeep, ['core:koryne', 'core:genjo', strongHero.id]), /too strong/);

    // A dungeon the player made takes anyone
    const custom = save({ ...structuredClone(emberdeep), id: 'd-test-custom', name: 'My Dungeon' });
    assert.equal(progression.partyProblem(custom, ['core:koryne', 'core:genjo', strongHero.id]), null);
  });

  it('turns away a party with a locked custom hero', () => {
    const { library, progression, save } = setup(1);
    const hero = save(fair());
    assert.match(progression.partyProblem(library.get('core:emberdeep'), ['core:koryne', 'core:genjo', hero.id]), /level/);
  });
});
