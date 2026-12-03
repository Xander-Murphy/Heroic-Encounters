import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { validateDefinition } from '../../web/js/content/schema.js';
import { describeError } from '../../web/js/ui/workshop/errorText.js';

describe('Player-facing validation errors', () => {
  it('names fields and abilities the way players see them', () => {
    assert.equal(describeError('className: is required'), 'A class type is required.');
    assert.equal(describeError('name: is required'), 'A name is required.');
    assert.equal(describeError('abilities[0].name: is required'), 'Ability 1 needs a name.');
    assert.equal(describeError('abilities[2].power: damage and healing need power above 0'), 'Ability 3 needs power above 0 to deal damage or heal.');
    assert.equal(describeError('health: must be between 1 and 500'), 'Health must be between 1 and 500.');
    assert.equal(describeError('resistances.fire: must be between -50 and 75'), 'Fire resistance must be between -50 and 75.');
    assert.equal(describeError('abilities[0].effects[1].status.duration: must be between 1 and 5'), 'Ability 1, effect 2: status duration must be between 1 and 5.');
    assert.equal(describeError('waves[0].enemies[1]: must be a valid id (letters, numbers, : _ -)'), 'Wave 1, enemy 2 is missing or not valid.');
    assert.equal(describeError('abilities: must have 1 to 4 entries'), 'Add 1 to 4 abilities.');
  });

  it('leaves no code-style paths in what a blank hero reports', () => {
    const { errors } = validateDefinition({
      kind: 'hero', id: 'h-blank-test', name: '', className: '',
      abilities: [{ name: '', target: 'single_enemy', effects: [{ type: 'damage' }] }],
    });
    assert.ok(errors.length >= 3);
    for (const error of errors) {
      const text = describeError(error);
      assert.doesNotMatch(text, /\[\d\]|\w\.\w|className/, `"${error}" became "${text}"`);
    }
  });
});
