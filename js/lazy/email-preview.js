import { h, openSheet } from '../ui.js';

export function previewEmail(request, entry, button) {
  openSheet('Demo: nothing is sent', h('div', { class: 'stack' },
    h('p', null, h('strong', null, entry.subject)),
    entry.body && h('p', null, entry.body),
    h('a', { class: 'btn primary', href: '#/status/' + request.id }, 'Open your request')), button);
}
