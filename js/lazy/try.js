import { h, page } from '../ui.js';
import { STAFF, MANAGERS, TEAMS, STORAGE_LIMIT } from '../config.js';
import { addedRequests, trialDataCard } from './trial-data.js';
import { practiceButton } from './practice.js';
import * as store from '../store.js';

function choose(ctx, side) {
  ctx.setStaff(side !== 'requester');
  if (side === 'requester') return;
  const manager = side === 'hours';
  store.pref('role', manager ? MANAGERS.find(person => person.demo).id : 'marketing');
  if (!manager && side !== 'lead') store.pref('actingAs', STAFF.find(person => person.team === side).id);
}

const queue = '#/staff';
const all = '#/staff?team=all&show=all';
const done = '#/staff?team=all&show=done';
const calendar = '#/calendar';
const mail = '#/mail';
const other = '#/other';
const request = '#/request';

function paths(staff, status, sample) {
  return [
    ['One event, three teams, start to finish', [
      ['Requester. From Home, choose Start a request, then Fill with sample answers and Continue.', 'Home', '#/', 'requester'],
      ['On About the event, change the day to two weeks from now, read the late note, and continue.', 'Request form', request, 'requester'],
      ['Tick Flyers or posters, Flash magazine listing and Help getting sponsors, read how it used to work, add a picture, then continue and send.', 'Request form', request, 'requester'],
      ['Note your one number and read the receipt in Mail (demo).', 'Mail (demo)', mail, 'requester'],
      ['Switch to Marketing as Maya Chen in Design and find your new, late request near the top of the queue, below the two high-priority samples.', 'Design queue', queue, 'design'],
      ['Open it, choose Take it on the flyers part, and set Priority to High.', 'Open the request', staff, 'design'],
      ['Write “Which sizes do you want, and how many?”, choose Flyers or posters under About, tick This needs an answer, and reply.', 'Reply to requester', staff, 'design'],
      ['Add Taylor Reed under Collaborators.', 'Collaborators', staff, 'design'],
      ['Switch to Requester, open the question in Mail (demo), and send an answer from the box under the question.', 'Requester mail', mail, 'requester'],
      ['Switch to Marketing, open the card marked New reply, and attach a sample file to a reply saying “Proof attached” while the flyers part is In progress.', 'Design queue', queue, 'design'],
      ['Act as Priya Nair in Flash, open the request from her queue, take the Flash part, and set it to Done.', 'Flash queue', queue, 'flash'],
      ['Act as Marcus Bell in Sponsorship, take the sponsors part, and set it to Declined with a short reason.', 'Sponsorship queue', queue, 'sponsorship'],
      ['Act as Maya Chen again, set flyers to Done, and set Calendar status to Good to go.', 'Open as Maya Chen', staff, 'design'],
      ['Find your request under Done, then search for its title from Open and follow Show them.', 'Done requests', done, 'design'],
      ['Switch to Requester, open the finished email, and check Complete, the results for each part, the decline reason and the proof download.', 'Requester mail', mail, 'requester'],
      ['Open the Calendar, find your event marked Good to go, then download Rolling Calendar (.csv) and find its row.', 'Calendar', calendar],
      ['Print the request from either side.', 'Check status and print', status, 'requester'],
    ]],
    ['Outside customer and print with no event', [
      ['Start an event request, choose Outside organization on step 2, and add a sample organization.', 'Start an event request', request, 'requester'],
      ['Start a printing or design request with no event and give the same sample organization.', 'Something that isn’t an event', other, 'requester'],
      ['Switch to Marketing and filter Everything by Outside customers to find both requests.', 'All requests', all, 'lead'],
    ]],
    ['A late request', [
      ['Send a sample event dated two weeks from now and read the late note before sending.', 'Start an event request', request, 'requester'],
      ['Switch to Design and look for the Late request label on the card.', 'Design queue', queue, 'design'],
    ]],
    ['Working together', [
      ['Take a flyers part, add a helper under Collaborators, and change Priority.', 'Open the request', staff, 'design'],
      ['Choose Add practice requests, then open a duplicate. Under Merge a duplicate, enter the other request’s number.', 'All requests', all, 'lead'],
      ['Open the merged request and try moving a part to a different service.', 'All requests', all, 'lead'],
    ]],
    ['Finding finished work and exporting', [
      ['Find a finished request under Done and look for its history.', 'Done requests', done, 'lead'],
      ['Download the request CSV with the Done filter still in place.', 'Done requests', done, 'lead'],
    ]],
    ['The calendar', [
      ['Open an event as Marketing and set Calendar status to Good to go.', 'Open the event', sample, 'design'],
      ['Cancel the event with a sample reason, and look for the cancelled event in the list.', 'Open the event', sample, 'design'],
      ['Download the sheet and find the event and its status.', 'Calendar', calendar],
      ['Open the read-only link in another window of this browser, then print the calendar list.', 'Calendar list', '#/calendar?view=list'],
    ]],
    ['The lead’s view', [
      ['As Marketing lead, try All teams, Everything and a facility filter.', 'All requests', all, 'lead'],
      ['Open Reports and check the counts across the teams.', 'Reports', '#/staff/reports', 'lead'],
      ['Open Activities or the feedback inbox from the Marketing tools.', 'Activities', '#/activities', 'lead'],
    ]],
    ['Your test work', [
      ['Download a copy of your test work.', 'Save my test work', '#trial-save'],
      ['Reset the demo and check that the samples are back.', 'Reset demo data', '#reset-demo'],
      ['Choose the saved file and confirm to bring your requests back.', 'Load saved work', '#trial-load'],
    ]],
  ];
}

export function tryView(ctx) {
  const latest = addedRequests(store.requests()).findLast(r => !r.practice);
  const staff = '#/staff/' + encodeURIComponent(latest?.id || store.exampleId());
  const status = '#/status/' + encodeURIComponent(latest?.id || store.exampleId());
  const sample = '#/staff/' + encodeURIComponent(store.exampleId());
  const role = (label, href, side) => h('a', {class:'card btn', href, 'data-test':'try-role',
    onclick: () => choose(ctx, side)}, label);
  const progress = store.pref('guideProgress') || {};
  const walkthroughs = paths(staff, status, sample).map(([title, steps], i) =>
    h('section', {class:'surface stack', 'data-test':'try-path'},
      h('h2', null, title),
      h('ol', null, steps.map(([sentence, name, href, side], j) => {
        const key = 'try-' + i + '-' + j;
        const link = h('a', {class:'btn', href, onclick: event => {
          if (!href.startsWith('#/')) {
            event.preventDefault();
            document.querySelector(href)?.focus();
          }
          if (side) {
            event.preventDefault();
            choose(ctx, side);
            ctx.go(href);
          }
        }}, name);
        const tick = h('input', {id:key, type:'checkbox', checked:!!progress[key], 'aria-describedby':key + '-step', onchange: event => {
          store.pref('guideProgress', {...store.pref('guideProgress'), [key]:event.target.checked});
        }});
        return h('li', {class:'try-step'}, h('p', {id:key + '-step'}, sentence),
          h('div', {class:'row wrap'}, link, h('label', {class:'try-tick', for:key}, tick, 'Tried it')));
      }))));
  return page(
    h('h1', {tabindex:-1}, 'Try the whole process'),
    h('p', {class:'note'}, 'On a computer, open two windows of this browser side by side, one for each side. On a phone, use one tab and the Switch button.'),
    h('button', {class:'btn', type:'button', onclick:() => window.print()}, 'Print this guide'),
    h('section', {class:'surface stack try-roles'}, h('h2', null, 'Pick a side'),
      h('div', {class:'row wrap'},
        role('Requester (activity manager)', '#/request', 'requester'),
        role('Requester (outside customer)', '#/request', 'requester'),
        Object.entries(TEAMS).map(([team, label]) => role('Marketing — ' + label, queue, team)),
        role('Marketing lead (all teams)', all, 'lead'),
        role('Activity manager (hours)', '#/manager', 'hours'))),
    h('section', {class:'surface stack'}, h('h2', null, 'Practice requests'),
      h('p', null, 'Add five sample requests to try the outside customer, merge and finished-work steps.'),
      practiceButton(ctx)),
    walkthroughs,
    h('p', {class:'note', id:'storage-limit-note'}, STORAGE_LIMIT),
    trialDataCard(ctx),
    h('section', {class:'surface stack'}, h('h2', null, 'What is pretend here'),
      h('p', null, 'Mail (demo) stands in for email and the role switch stands in for logins. A calendar link shows the data in whichever browser opens it. Sample attachments stay here and are never uploaded.')));
}
