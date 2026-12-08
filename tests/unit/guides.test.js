import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { guideSteps } from '../../web/js/ui/components/Guide.js';
import * as editorGuides from '../../web/js/ui/workshop/editorGuides.js';
import * as screenGuides from '../../web/js/ui/screens/screenGuides.js';

const GUIDES = { ...editorGuides, ...screenGuides };
const read = (path) => readFileSync(new URL(`../../web/js/ui/${path}`, import.meta.url), 'utf8');

/** Each screen file, the guide it uses, and the help('…') topics it asks for (including its base class's). */
const SCREENS = [
  ['screens/HomeScreen.js'], ['screens/PlayScreen.js'], ['screens/CombatScreen.js'], ['screens/ArmoryScreen.js'],
  ['screens/WorkshopScreen.js'], ['screens/CommunityScreen.js'], ['screens/ProfileScreen.js'],
  ['workshop/HeroEditorScreen.js', ['workshop/CharacterEditorScreen.js', 'workshop/EditorScreen.js']],
  ['workshop/EnemyEditorScreen.js', ['workshop/CharacterEditorScreen.js', 'workshop/EditorScreen.js']],
  ['workshop/DungeonEditorScreen.js', ['workshop/EditorScreen.js']],
];

describe('Page guides', () => {
  it('every guide has an intro and steps for every topic', () => {
    for (const [name, guide] of Object.entries(GUIDES)) {
      assert.ok(guide.title, `${name} has a title`);
      for (const step of guideSteps(guide)) {
        assert.ok(step.title, `${name}: a step has a title`);
        assert.ok(step.points?.length, `${name}: ${step.title} has points`);
        for (const point of step.points) assert.doesNotMatch(point, /undefined|NaN/, `${name}: ${point}`);
      }
      for (const topic of Object.values(guide.topics)) {
        if (topic.tip) assert.doesNotMatch(topic.tip, /undefined|NaN/, `${name}: ${topic.tip}`);
      }
    }
  });

  for (const [file, bases = []] of SCREENS) {
    it(`${file} has help for every ? it shows`, () => {
      const source = read(file);
      const guideName = source.match(/static guide = (\w+);/)?.[1];
      assert.ok(guideName && GUIDES[guideName], `${file} declares a guide`);
      const guide = GUIDES[guideName];
      const code = [source, ...bases.map(read)].join('\n');
      const topics = [...code.matchAll(/this\.help\('(\w+)'\)/g)].map((match) => match[1]);
      assert.ok(topics.length, `${file} shows at least one ?`);
      for (const topic of topics) assert.ok(guide.topics[topic]?.tip, `${guideName}.${topic} has a tooltip`);
    });
  }

  it('the profile has a ? for every tab', () => {
    const tabs = [...read('screens/ProfileScreen.js').matchAll(/\{ id: '(\w+)', label:/g)].map((match) => match[1]);
    assert.ok(tabs.length >= 4);
    for (const tab of tabs) assert.ok(screenGuides.PROFILE_GUIDE.topics[tab]?.tip, `profile tab ${tab} has a tooltip`);
  });
});
