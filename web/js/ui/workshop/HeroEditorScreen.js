import { deriveHeroRole } from '../../content/heroRole.js';
import { LIMITS } from '../../content/schema.js';
import { h } from '../dom.js';
import { ROLE_ICONS } from '../themes.js';
import { textField } from './fields.js';
import { CharacterEditorScreen } from './CharacterEditorScreen.js';
import { helpIcon, openHeroGuide } from './heroGuide.js';
import { ABILITY_PRESETS } from './presets.js';

const preset = (id) => ABILITY_PRESETS.find((entry) => entry.id === id).build();
const roleLabel = (role) => `${ROLE_ICONS[role] ?? ''} ${role[0].toUpperCase()}${role.slice(1)}`;

export class HeroEditorScreen extends CharacterEditorScreen {
  static kind = 'hero';
  static label = 'hero';
  static title = 'Hero editor';

  blankDraft() {
    return {
      name: '', className: 'Adventurer', specialization: '', role: 'damage', portrait: '🦸', theme: 'arcane', lore: '',
      health: 90, attack: 20, defense: 1, speed: 6, resistances: {}, basicAttackSchool: 'physical',
      abilities: [preset('strike'), preset('aoe')],
    };
  }

  sectionHelp(topic) {
    return helpIcon(topic);
  }

  previewHelp() {
    return helpIcon('preview');
  }

  headerActions() {
    return [h('button', { onclick: () => openHeroGuide() }, '📖 How it works')];
  }

  /** The role comes from the abilities, so it is recalculated on every change. */
  prepareDraft() {
    this.draft.role = deriveHeroRole(this.draft);
    if (this.roleDisplay) this.roleDisplay.textContent = roleLabel(this.draft.role);
  }

  renderIdentityExtras() {
    const { draft, update } = this;
    this.prepareDraft();
    this.roleDisplay = h('output', { class: 'role-display' }, roleLabel(draft.role));
    return [
      textField({ label: 'Class', draft, key: 'className', max: LIMITS.shortText, onChange: update, help: 'e.g. Bard, Paladin, Alchemist' }),
      textField({ label: 'Specialization (optional)', draft, key: 'specialization', max: LIMITS.shortText, onChange: update }),
      h('div', { class: 'field' },
        h('label', {}, 'Role'),
        this.roleDisplay,
        h('small', { class: 'help' }, 'Set by what most abilities do: healing makes a healer, defense a tank, attacks a damage dealer. An even mix makes a hybrid.')),
    ];
  }
}
