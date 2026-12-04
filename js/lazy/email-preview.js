import { h, openSheet } from '../ui.js';
import { mailMessage } from '../actions.js';
import { TEAMS } from '../config.js';
import { teamsOf } from '../model.js';

export function previewEmail(request, entry, button, staff = false) {
  const receipt = ['received','opened-for-you'].includes(entry.trigger);
  const teams = receipt && (entry.teams || teamsOf(request)).map(team => TEAMS[team]).join(', ');
  openSheet('Demo: nothing is sent', h('div', { class: 'stack' },
    h('p', null, h('strong', null, entry.subject)),
    h('p', null, 'To: ' + entry.to.join(', ')),
    h('p', null, mailMessage(entry.trigger)),
    receipt && h('p', null, teams ? 'Teams told: ' + teams : 'Calendar only'),
    entry.body && h('p', null, entry.body),
    h('a', { class: 'btn primary', href: (staff ? '#/staff/' : '#/status/') + request.id }, staff ? 'Open the request' : 'Open your request')), button);
}
