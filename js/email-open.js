import { h, toast } from './ui.js';

export function emailOpen(request, entry) {
  return h('button', {
    class: 'btn', type: 'button', 'data-test': 'email-open',
    onclick: async event => {
      const button = event.currentTarget;
      try {
        const { previewEmail } = await import('./lazy/email-preview.js');
        if (button.isConnected) previewEmail(request, entry, button);
      } catch {
        if (button.isConnected) toast('The email preview could not load. Try again.');
      }
    },
  }, 'See the email');
}
