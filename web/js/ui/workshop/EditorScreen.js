import { ContentSource, newContentId } from '../../content/ContentLibrary.js';
import { validateDefinition } from '../../content/schema.js';
import { h, replaceChildren } from '../dom.js';
import { Screen, screenHeader } from '../Screen.js';
import { Modal } from '../components/Modal.js';
import { openShareDialog } from '../components/ShareDialogs.js';
import { attachTooltip } from '../components/Tooltip.js';
import { describeError } from './errorText.js';
import { focusFirstError, showFieldErrors } from './fieldErrors.js';

/**
 * Shared skeleton for the hero, enemy and dungeon editors (Template Method).
 *
 * The base class loads the draft (new, edit or remix), lays out the form
 * and the live preview, validates and saves. Subclasses supply:
 *   kind, label            — what is being edited
 *   blankDraft()           — starting point for "new"
 *   renderForm()           — the form controls (bound to this.draft)
 *   renderPreview(value)   — preview of the normalized definition
 *   prepareDraft()         — optional: fill in derived fields before validating
 *   previewWarnings(value) — optional: things worth knowing that don't block saving
 *   static guide           — optional: page help, with a `preview` topic for the ? beside Preview
 */
export class EditorScreen extends Screen {
  static nav = 'workshop';
  static kind = 'abstract';
  static label = 'item';

  enter() {
    const { library, profile } = this.services;
    const kind = this.constructor.kind;
    const { id, remixOf } = this.params;

    if (id && library.get(id) && library.meta(id).source === ContentSource.CREATED) {
      this.mode = 'edit';
      this.draft = structuredClone(library.get(id));
    } else if (remixOf && library.get(remixOf)) {
      this.mode = 'remix';
      const original = library.get(remixOf);
      this.draft = { ...structuredClone(original), id: newContentId(kind), name: `${original.name} Remix`.slice(0, 32) };
      delete this.draft.unlock;
    } else {
      this.mode = 'new';
      this.draft = { ...this.blankDraft(), id: newContentId(kind), kind };
    }
    this.draft.author = profile.data.playerName || this.draft.author || '';
    this.pulseIssues = false;
    this.showInlineErrors = false; // only after a save attempt, so a new blank form doesn't open full of errors
    this.formRoot = null;
    this.previewRoot = h('div', { class: 'editor-preview-body' });
    this.savedSnapshot = null; // the draft as it was opened, to tell whether anything changed
  }

  /** Whether the draft has changed since it was opened (or saved). */
  hasUnsavedChanges() {
    return this.savedSnapshot !== null && JSON.stringify(this.draft) !== this.savedSnapshot;
  }

  /** Called by the App before navigating away: unsaved changes need a yes first. */
  confirmLeave() {
    if (!this.hasUnsavedChanges()) return true;
    const name = this.draft.name?.trim() || `this ${this.constructor.label}`;
    return Modal.confirm('Leave without saving?', `Your changes to ${name} haven't been saved. If you leave now they will be lost.`,
      { confirmLabel: 'Discard changes', cancelLabel: 'Keep editing', danger: true });
  }

  blankDraft() {
    throw new Error('blankDraft() not implemented');
  }

  renderForm() {
    throw new Error('renderForm() not implemented');
  }

  renderPreview(_value) {
    return null;
  }

  /** Hook for fields worked out from the rest of the draft (e.g. a hero's role). */
  prepareDraft() {}

  /** Hook for notes that don't stop a save (e.g. "too strong for built-in dungeons"). */
  previewWarnings(_value) {
    return [];
  }

  /** Call after any change to the draft. */
  update = () => {
    this.#renderPreview();
  };

  render() {
    const { label } = this.constructor;
    const titles = { new: `New ${label}`, edit: `Edit ${this.draft.name || label}`, remix: `Remix ${label}` };
    this.#renderPreview();
    // After the first preview, so fields it fills in (like a hero's role) don't count as edits
    this.savedSnapshot ??= JSON.stringify(this.draft);
    this.formRoot = h('form', { class: 'editor-form', onsubmit: (event) => event.preventDefault(), novalidate: true },
      h('p', { class: 'muted required-note' }, 'Fields marked ', h('span', { class: 'required-mark' }, '*'), ' are required.'),
      this.renderForm());
    this.#showInlineErrors();
    return [
      screenHeader(titles[this.mode], this.mode === 'remix' ? 'You\'re working on a copy — the original stays as it is.' : null,
        [...this.guideActions(), h('button', { onclick: () => this.app.navigate('workshop', { kind: this.constructor.kind }) }, '← Back to Workshop')]),
      h('div', { class: 'editor-layout' },
        this.formRoot,
        h('aside', { class: 'editor-preview' }, this.previewRoot)),
    ];
  }

  /** Once a save has failed, keep each field's errors beside it, updating as the player fixes them. */
  #showInlineErrors(errors = this.#errors()) {
    if (!this.formRoot) return 0;
    return showFieldErrors(this.formRoot, this.showInlineErrors ? errors : []);
  }

  #errors() {
    const { valid, errors } = validateDefinition(this.draft);
    return valid ? [] : errors;
  }

  /** Re-render the whole form (after structural changes like adding an ability). */
  rebuild() {
    const scroll = window.scrollY;
    this.refresh();
    window.scrollTo({ top: scroll });
  }

  #renderPreview() {
    this.prepareDraft();
    const { valid, errors, value } = validateDefinition(this.draft);
    const { library, api, account } = this.services;
    const canUpdateCommunity = this.mode === 'edit' && library.meta(this.draft.id)?.publishedCode && api.available && account.user;
    let preview;
    try {
      preview = value ? this.renderPreview(value) : null;
    } catch {
      preview = h('p', { class: 'muted' }, 'Preview unavailable until the problems under ⚠️ are fixed.');
    }
    let warnings = [];
    try {
      warnings = value ? this.previewWarnings(value) : [];
    } catch {
      // The errors already explain what's wrong
    }
    this.#showInlineErrors(valid ? [] : errors);
    replaceChildren(this.previewRoot,
      h('div', { class: 'preview-heading' }, h('h2', {}, 'Preview', this.help('preview')), this.#issueIndicator(valid ? [] : errors, warnings)),
      preview,
      h('div', { class: 'editor-actions' },
        h('button', { class: 'primary', type: 'button', onclick: () => this.#save() }, '💾 Save'),
        canUpdateCommunity ? h('button', { type: 'button', onclick: () => this.#save({ update: true }) }, '🌐 Save & update community') : null,
        h('button', { type: 'button', onclick: () => this.#save({ share: true }) }, '🎁 Save & share')));
  }

  /**
   * A small ⚠️ beside the Preview heading instead of text in the panel, which
   * pushed the card and buttons down. It is a ✅ when all is well, amber for
   * warnings and red (with a count) for problems that block saving; hovering
   * or focusing it lists them. After a failed save it pulses once.
   */
  #issueIndicator(errors, warnings) {
    const pulse = this.pulseIssues;
    this.pulseIssues = false; // only on the render right after a failed save, not every keystroke after it
    const state = errors.length ? 'error' : warnings.length ? 'warning' : 'ok';
    const label = {
      error: `${errors.length} problem${errors.length === 1 ? '' : 's'} to fix before saving`,
      warning: `${warnings.length} thing${warnings.length === 1 ? '' : 's'} to know`,
      ok: 'Everything looks good',
    }[state];
    const button = h('button', {
      type: 'button',
      class: ['issue-indicator', `issue-${state}`, state === 'error' && pulse && 'attention'],
      'aria-label': label,
    }, state === 'ok' ? '✅' : '⚠️', errors.length ? h('span', { class: 'issue-count' }, String(errors.length)) : null);
    return attachTooltip(button, () => h('div', {},
      h('div', { class: 'tip-title' }, label),
      errors.length ? h('ul', { class: 'errors' }, errors.slice(0, 8).map((error) => h('li', {}, describeError(error)))) : null,
      errors.length > 8 ? h('div', { class: 'tip-meta' }, `…and ${errors.length - 8} more`) : null,
      warnings.length ? h('ul', { class: 'issue-warnings' }, warnings.map((warning) => h('li', {}, warning))) : null));
  }

  async #save({ share = false, update = false } = {}) {
    const { library, progression, sharing } = this.services;
    const isNew = !library.has(this.draft.id);
    this.prepareDraft();
    const result = library.save(this.draft, { source: ContentSource.CREATED });
    if (!result.ok) {
      this.pulseIssues = true;
      this.showInlineErrors = true;
      this.#renderPreview();
      const count = result.errors?.length ?? 0;
      const problems = count === 1 ? 'There is 1 problem' : `There are ${count || 'some'} problems`;
      if (focusFirstError(this.formRoot)) {
        this.app.toaster.error(`${problems} to fix before saving — they're marked in red.`);
      } else {
        // Nothing on the form to point at, so open the list instead
        this.previewRoot.querySelector('.issue-indicator')?.focus();
        this.app.toaster.error(`${problems} to fix before saving — see the ⚠️ next to Preview.`);
      }
      return;
    }
    progression.recordCreation(result.definition, { isNew });
    this.savedSnapshot = JSON.stringify(this.draft);
    this.app.toaster.show(`${result.definition.name} saved to your Workshop.`, { icon: '💾', tone: 'good' });
    this.app.navigate('workshop', { kind: this.constructor.kind });
    if (share) await openShareDialog(this.app, result.definition.id);
    if (update) {
      try {
        const { existing } = await sharing.publish(result.definition.id);
        if (!existing) this.app.toaster.show(`${result.definition.name} updated for everyone.`, { icon: '🌐', tone: 'good' });
      } catch (error) {
        // Still saved locally; the dialog shows what can be done with the community copy.
        this.app.toaster.error(error.message);
        await openShareDialog(this.app, result.definition.id);
      }
    }
  }
}
