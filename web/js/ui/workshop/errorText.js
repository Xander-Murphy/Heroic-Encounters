import { SCHOOL_LABELS } from '../../engine/types.js';

/**
 * Turns validation errors from content/schema.js ("abilities[0].name: is
 * required") into sentences for players ("Ability 1 needs a name").
 *
 * The schema keeps its exact, path-based wording because the server and
 * tests use it; only what players see is translated here.
 */

/** Plain names for the fields a definition can have. */
const FIELD_LABELS = Object.freeze({
  name: 'name',
  className: 'class type',
  specialization: 'specialization',
  lore: 'lore',
  portrait: 'portrait',
  theme: 'card color',
  author: 'creator name',
  health: 'health',
  attack: 'attack',
  defense: 'defense',
  speed: 'speed',
  resistances: 'resistances',
  basicAttackSchool: 'basic attack school',
  abilities: 'abilities',
  description: 'description',
  power: 'power',
  cooldown: 'cooldown',
  target: 'target',
  school: 'school',
  priority: 'priority',
  animation: 'animation',
  effects: 'effects',
  type: 'effect type',
  icon: 'icon',
  category: 'category',
  magnitude: 'strength',
  duration: 'duration',
  schools: 'schools',
  stat: 'stat',
  tickSchool: 'damage school',
  percent: 'heal percentage',
  categories: 'kinds of effect to remove',
  rank: 'rank',
  enemyType: 'enemy type',
  behavior: 'behavior',
  phases: 'phases',
  atHealthPercent: 'health trigger',
  message: 'message',
  waves: 'waves',
  min: 'minimum enemies',
  max: 'maximum enemies',
  enemies: 'enemies',
  boss: 'boss',
  difficulty: 'difficulty',
  scaling: 'difficulty scaling',
  restBetweenWaves: 'rest between waves',
  id: 'id',
});

/** List items that name a part of the definition ("Ability 2", "effect 1"). */
const PART_LABELS = Object.freeze({
  abilities: 'ability',
  effects: 'effect',
  phases: 'phase',
  waves: 'wave',
  enemies: 'enemy',
  schools: 'school',
});

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const article = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

/** "abilities[0].effects[1].status.duration" → { owner: 'Ability 1, effect 2', field: 'status duration' } */
function parsePath(path) {
  const parts = [];
  let field = '';
  let status = false;
  for (const segment of path.split('.')) {
    const [, key, index] = segment.match(/^(\w+)(?:\[(\d+)\])?$/) ?? [null, segment, undefined];
    if (index !== undefined && PART_LABELS[key]) parts.push(`${PART_LABELS[key]} ${Number(index) + 1}`);
    else if (key === 'deathRattle') parts.push('death rattle');
    else if (key === 'status') status = true;
    else if (key === 'resistances') field = 'resistances';
    else if (field === 'resistances' && SCHOOL_LABELS[key]) field = `${SCHOOL_LABELS[key]} resistance`;
    else field = FIELD_LABELS[key] ?? key;
  }
  if (status) field = field ? `status ${field}` : 'status effect';
  const owner = parts.length ? capitalize(parts.join(', ')) : '';
  return { owner, field };
}

/** "Ability 1's power", "Ability 1, effect 2: status duration", or "Health" at the top level. */
function subjectOf(owner, field) {
  if (!owner) return capitalize(field);
  if (!field) return owner;
  return owner.includes(',') ? `${owner}: ${field}` : `${owner}'s ${field}`;
}

function sentence(owner, field, message) {
  const subject = subjectOf(owner, field);
  let match;
  if (message === 'is required') {
    if (!field) return `${owner} is missing`;
    return owner ? `${owner} needs ${article(field)} ${field}` : `${capitalize(article(field))} ${field} is required`;
  }
  if ((match = message.match(/^must be at most (\d+) characters$/))) return `${subject} is too long (${match[1]} characters at most)`;
  if ((match = message.match(/^must be between (-?[\d.]+) and (-?[\d.]+)$/))) return `${subject} must be between ${match[1]} and ${match[2]}`;
  if ((match = message.match(/^must have (\d+) to (\d+) entries$/))) {
    return owner ? `${owner} needs ${match[1]} to ${match[2]} ${field}` : `Add ${match[1]} to ${match[2]} ${field}`;
  }
  if (message.startsWith('must be one of')) return `${subject} isn't a valid choice — pick one from the list`;
  if (message === 'must be a whole number' || message === 'must be a number' || message === 'must be text') return `${subject} ${message}`;
  if (message.startsWith('must be a valid id')) {
    return field === 'boss' ? 'Choose a boss' : `${subject} is missing or not valid`;
  }
  if (message === 'damage and healing need power above 0') return `${owner} needs power above 0 to deal damage or heal`;
  if (message === 'resistance effects need at least one school') return `${owner}: pick at least one school for the resistance change`;
  if (message === 'immunity needs at least one school') return `${owner}: pick at least one school to be immune to`;
  if (message === 'must be at least min') return `${owner}: the maximum enemies must be at least the minimum`;
  if (!field && /^must be an? /.test(message)) return `${owner} isn't set up correctly`;
  if (message === 'is not a damage school') return `${subject} isn't a damage school`;
  return `${subject} ${message}`;
}

/** A player-facing sentence for one schema error string. */
export function describeError(error) {
  const separator = error.indexOf(': ');
  if (separator < 0) return `${capitalize(error)}.`;
  const path = error.slice(0, separator);
  if (!/^[\w.[\]]+$/.test(path)) return capitalize(error);
  const { owner, field } = parsePath(path);
  return `${sentence(owner, field, error.slice(separator + 2))}.`;
}
