import { h, page } from '../ui.js';
import { fmtStamp } from '../model.js';
import { mailFor, mailSubject, mailUnread } from '../actions.js';
import * as store from '../store.js';
import { previewEmail } from './email-preview.js';

export function mailView(ctx) {
  const person = ctx.staff ? ctx.actingAs : null;
  const messages = ctx.manager ? [] : mailFor(store.requests(), person)
    .reverse().sort((a,b) => b.entry.at.localeCompare(a.entry.at));
  const open = (request, entry, id) => async event => {
    const button = event.currentTarget;
    if (mailUnread(entry, person)) {
      button.disabled = true;
      (entry.readBy ||= []).push(person || 'requester');
      if (!await store.save() || !button.isConnected) return;
      await ctx.refresh();
    }
    previewEmail(request, entry, document.getElementById(id), ctx.staff);
  };
  return page(
    h('h1', {tabindex:-1}, 'Demo mailbox'),
    h('p', {class:'note'}, 'This stands in for your normal email. In the real system these arrive in your inbox and you tap the link. Nothing is sent.'),
    ctx.staff && h('nav', {class:'tabs', 'aria-label':'Demo mailbox'},
      h('a', {id:'mail-mine', class:'tab', href:'#/mail', 'aria-current':'page'}, 'Mine'),
      h('a', {id:'mail-everyone', class:'tab', href:'#/staff/emails'}, 'Everyone')),
    !messages.length && h('p', {class:'surface'}, ctx.manager ?
      'Activity managers only edit hours. Switch to Requester or Marketing to see demo mail.' :
      ctx.staff ? 'No mail yet. Send a sample request to your team to see mail here.' :
      'No mail yet. Send a sample request to see your receipt here.'),
    messages.map(({request, entry}, index) => {
      const id = 'mail-item-' + index;
      return h('button', {id, class:'card mail-row', type:'button', 'data-test':'mail-item',
        'data-trigger':entry.trigger, onclick:open(request,entry,id)},
        h('strong', null, mailSubject(entry.trigger)), ' ',
        mailUnread(entry,person) && h('span', {class:'pill'}, 'Unread'),
        h('span', {class:'sub'}, request.id + ' · ' + request.event.title + ' · ' + fmtStamp(entry.at)));
    }));
}
