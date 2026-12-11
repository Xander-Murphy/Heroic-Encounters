import { ContentSource } from '../../content/ContentLibrary.js';
import { ratePower } from '../../content/powerBudget.js';
import { PublishState } from '../../sharing/ShareService.js';
import { h, plural } from '../dom.js';
import { Screen, screenHeader } from '../Screen.js';
import { Modal } from '../components/Modal.js';
import { definitionPreview, openShareDialog } from '../components/ShareDialogs.js';
import { tabsWithHelp } from '../components/Guide.js';
import { emptyState, tabs } from '../components/widgets.js';
import { followCoachHint, placeCoachHint, tourBubble } from '../components/CoachHint.js';
import { EDITOR_TOURS } from '../../progression/Onboarding.js';
import { WORKSHOP_GUIDE } from './screenGuides.js';

const KINDS = [
  { id: 'hero', label: 'Heroes', single: 'hero', icon: '🦸', editor: 'edit-hero' },
  { id: 'enemy', label: 'Enemies', single: 'enemy', icon: '👹', editor: 'edit-enemy' },
  { id: 'dungeon', label: 'Dungeons', single: 'dungeon', icon: '🏰', editor: 'edit-dungeon' },
];

/**
 * Everything the player made or imported, with create / edit / remix / share /
 * delete. The first visit gets a short tour (Onboarding.js WORKSHOP_TOUR).
 */
export class WorkshopScreen extends Screen {
  static nav = 'workshop';
  static title = 'Workshop';
  static guide = WORKSHOP_GUIDE;

  enter() {
    this.kind = this.params.kind ?? 'hero';
    this.disposers.push(this.services.library.subscribe(() => this.refresh()));
    const onResize = () => placeCoachHint(this.root, this.root);
    window.addEventListener('resize', onResize);
    this.disposers.push(() => window.removeEventListener('resize', onResize));
  }

  /** After every redraw, move the tour's hint (if any) beside what it describes. */
  refresh() {
    const root = super.refresh();
    followCoachHint(this.root);
    return root;
  }

  #tourHint(kind, hasItems) {
    return tourBubble({
      onboarding: this.services.onboarding,
      tour: 'workshop',
      context: { hasItems, kind: kind.single },
      anchors: {
        title: '.screen-workshop .screen-header h1',
        new: '.screen-workshop .workshop-new',
        tabs: '.screen-workshop .tabs',
        start: hasItems ? '.workshop-item .actions button' : '.screen-workshop .remix-builtin',
      },
      refresh: () => this.refresh(),
      actions: (step) => (this.#remixesForTour(kind, hasItems) && step.id === 'workshop-start'
        ? [{ label: `🎨 Remix ${EDITOR_TOURS[kind.id].short}`, onClick: () => this.#remixForTour(kind) }] : []),
    });
  }

  /** Whether the Workshop tour is on its last step with this tab empty, where Remix starts the guided remix. */
  #remixesForTour(kind, hasItems) {
    const { onboarding } = this.services;
    return !hasItems && onboarding.tourStep('workshop', { hasItems, kind: kind.single })?.id === 'workshop-start';
  }

  /** New: the first time, the editor's guided tour on a remix (Onboarding.js EDITOR_TOURS); after that, a blank form. */
  #openNew(kind) {
    if (this.services.onboarding.editorTourWaiting(kind.id)) this.#remixForTour(kind);
    else this.app.navigate(kind.editor);
  }

  /** Remixes this kind's built-in (EDITOR_TOURS) and walks through its editor; ends the Workshop tour if it's running. */
  #remixForTour(kind) {
    const { onboarding } = this.services;
    const { tour, remixOf } = EDITOR_TOURS[kind.id];
    if (onboarding.tourAvailable('workshop')) onboarding.endTour('workshop');
    onboarding.startTour(tour);
    this.app.navigate(kind.editor, { remixOf });
  }

  render() {
    const { library } = this.services;
    const kind = KINDS.find((entry) => entry.id === this.kind);
    const items = library.list(this.kind).filter((definition) => !library.isCore(definition.id));

    return [
      screenHeader(['Workshop', this.help('create')], 'Design your own heroes, enemies and dungeons. Everything is saved in this browser and works offline.', this.guideActions()),
      h('div', { class: 'row-left workshop-new' },
        KINDS.map((entry) => h('button', { class: entry.id === this.kind ? 'primary' : '', onclick: () => this.#openNew(entry) }, `${entry.icon} New ${entry.single}`))),
      tabsWithHelp(tabs(KINDS.map((entry) => ({
        id: entry.id, label: entry.label, count: library.list(entry.id).filter((definition) => !library.isCore(definition.id)).length,
      })), this.kind, (id) => { this.kind = id; this.refresh(); }), this.help('items')),
      items.length
        ? h('div', { class: 'workshop-list' }, items.map((definition) => this.#item(definition, kind)))
        : emptyState(kind.icon, `No custom ${kind.label.toLowerCase()} yet`,
          kind.id === 'dungeon'
            ? 'A dungeon is a few waves of enemies and a boss. Use built-in enemies or your own creations.'
            : `Start from scratch or remix a built-in ${kind.single} to learn how they work.`,
          h('div', { class: 'row' },
            h('button', { class: 'primary', onclick: () => this.#openNew(kind) }, `Create a ${kind.single}`),
            h('button', { class: 'remix-builtin', onclick: () => (this.#remixesForTour(kind, false) ? this.#remixForTour(kind) : this.#pickTemplate(kind)) }, 'Remix a built-in one'))),
      this.#tourHint(kind, items.length > 0),
    ];
  }

  #item(definition, kind) {
    const { library } = this.services;
    const meta = library.meta(definition.id);
    const imported = meta.source === ContentSource.IMPORTED;
    const rating = definition.kind === 'dungeon' ? null : ratePower(definition);
    const dependents = library.dependents(definition.id);

    return h('article', { class: 'workshop-item' },
      h('div', { class: 'workshop-preview' }, definitionPreview(definition, library)),
      h('div', { class: 'workshop-meta' },
        h('h3', {}, definition.name),
        h('div', { class: 'row-left' },
          h('span', { class: ['pill', imported ? 'pill-info' : 'pill-good'] }, imported ? `Imported${meta.origin?.author ? ` from ${meta.origin.author}` : ''}` : 'Your creation'),
          rating ? h('span', { class: 'pill', style: { borderColor: rating.tier.color, color: rating.tier.color }, title: `Power ${rating.score} (built-in average ${rating.baseline})` }, `⚖️ ${rating.tier.label}`) : null,
          meta.publishedCode ? h('span', { class: 'pill', title: 'Community code' }, `🌐 ${meta.publishedCode}`) : null,
          this.services.sharing.publishState(definition.id) === PublishState.CHANGED ? h('span', { class: 'pill pill-info', title: 'Press Share to update the community version' }, 'Unpublished changes') : null,
          definition.kind === 'dungeon' && !library.isPlayable(definition) ? h('span', { class: 'pill pill-bad' }, 'Missing enemies') : null),
        dependents.length ? h('small', { class: 'muted' }, `Used by ${dependents.map((item) => item.name).join(', ')}`) : null,
        h('div', { class: 'row-left actions' },
          imported
            ? h('button', { onclick: () => this.app.navigate(kind.editor, { remixOf: definition.id }) }, '🎨 Remix')
            : h('button', { class: 'primary', onclick: () => this.app.navigate(kind.editor, { id: definition.id }) }, '✏️ Edit'),
          h('button', { onclick: () => openShareDialog(this.app, definition.id) }, '🎁 Share'),
          h('button', { class: 'danger', onclick: () => this.#delete(definition, dependents) }, '🗑️ Delete'))));
  }

  async #delete(definition, dependents) {
    const warning = dependents.length
      ? `${dependents.map((item) => item.name).join(', ')} ${dependents.length === 1 ? 'uses' : 'use'} it and will stop working until it's back.`
      : 'This cannot be undone (unless you still have a share string for it).';
    const { library, sharing, api, account } = this.services;
    const code = library.meta(definition.id)?.publishedCode;
    const canUnpublish = code && api.available && account.user;
    const choice = await new Modal({
      title: `Delete ${definition.name}?`,
      body: h('div', {},
        h('p', {}, warning),
        code ? h('p', { class: 'muted' }, canUnpublish
          ? `It's also published to the community as ${code}. Players who imported it keep their copy either way.`
          : `Its community copy (${code}) stays published. Sign in and connect to the server to remove that too.`) : null),
      actions: [
        { label: 'Cancel', value: null },
        ...(canUnpublish ? [{ label: 'Delete from Workshop only', value: 'local' }, { label: 'Delete and remove from community', value: 'everywhere', danger: true }] : [{ label: 'Delete', value: 'local', danger: true }]),
      ],
    }).open();
    if (!choice) return;

    if (choice === 'everywhere') {
      try {
        await sharing.unpublish(code);
      } catch (error) {
        // Keep the local copy so nothing is half done; the player can retry or delete locally.
        this.app.toaster.error(error.message);
        return;
      }
    }
    library.remove(definition.id);
    this.app.toaster.show(choice === 'everywhere' ? `${definition.name} deleted and removed from the community.` : `${definition.name} deleted.`, { icon: '🗑️' });
  }

  async #pickTemplate(kind) {
    const { library } = this.services;
    const options = library.list(kind.id, { source: ContentSource.CORE });
    const choice = await new Modal({
      title: `Remix a built-in ${kind.single}`,
      wide: true,
      body: (close) => h('div', { class: 'template-grid' }, options.map((definition) => h('button', { class: 'template-option', onclick: () => close(definition.id) },
        h('span', { class: 'mini-portrait' }, definition.portrait ?? definition.icon), h('span', {}, definition.name),
        h('small', { class: 'muted' }, definition.className ?? (definition.abilities ? plural(definition.abilities.length, 'ability', 'abilities') : plural(definition.waves.length, 'wave')))))),
      actions: [{ label: 'Cancel', value: null }],
    }).open();
    if (choice) this.app.navigate(kind.editor, { remixOf: choice });
  }
}
