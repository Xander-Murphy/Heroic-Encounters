import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { HERO_HELP } from '../../web/js/ui/workshop/heroGuide.js';

describe('Hero editor guide', () => {
  it('has help for every section the editor asks about', () => {
    const editors = ['CharacterEditorScreen.js', 'HeroEditorScreen.js']
      .map((file) => readFileSync(new URL(`../../web/js/ui/workshop/${file}`, import.meta.url), 'utf8'))
      .join('\n');
    const topics = [...editors.matchAll(/(?:sectionHelp|helpIcon)\('(\w+)'\)/g)].map((match) => match[1]);
    assert.ok(topics.length >= 6, `found ${topics.join(', ')}`);
    for (const topic of topics) {
      assert.ok(HERO_HELP[topic]?.tip, `${topic} has a tooltip`);
      assert.ok(HERO_HELP[topic].steps.length, `${topic} has guide steps`);
    }
  });
});
