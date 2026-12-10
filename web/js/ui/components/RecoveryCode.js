import { copyToClipboard, h } from '../dom.js';
import { Modal } from './Modal.js';

/**
 * Shows a new recovery code once, with Copy and Download. There is no email
 * on accounts, so this code is the only way back in after a forgotten password.
 */
export function showRecoveryCode({ username, code, reason = 'new' }) {
  const status = h('p', { class: 'muted', role: 'status' });
  const intro = {
    new: 'Your account is ready. If you ever forget your password, this code lets you set a new one. There is no email reset, so keep it somewhere safe, like a password manager or a note.',
    reset: 'Your password is changed. Your old recovery code is used up; here is a new one. Keep it somewhere safe.',
    replaced: 'Here is your new recovery code. The old one no longer works. Keep this one somewhere safe.',
  }[reason];

  const download = () => {
    const text = `Heroic Encounters recovery code\n\nUsername: ${username}\nRecovery code: ${code}\n\nUse it under Settings → Account → "Forgot password?" to set a new password.\n`;
    const link = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: `heroic-encounters-recovery-${username}.txt` });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    status.textContent = 'Downloaded.';
  };

  return new Modal({
    title: 'Save your recovery code',
    body: h('div', { class: 'recovery-code' },
      h('p', {}, intro),
      h('p', { class: 'recovery-code-value' }, code),
      h('div', { class: 'row-left' },
        h('button', { type: 'button', onclick: async () => { status.textContent = await copyToClipboard(code) ? 'Copied to your clipboard.' : 'Could not copy: select the code and copy it.'; } }, '📋 Copy'),
        h('button', { type: 'button', onclick: download }, '💾 Download as a file')),
      status),
    actions: [{ label: 'I\'ve saved it', value: true, primary: true }],
  }).open();
}
