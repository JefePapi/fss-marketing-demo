// Staff queue: one card per request, never one per lane.
import { h, page, field, input, pill, select } from '../ui.js';
import { OUTSIDE, isOutside, eventFacilityName, STAFF, TEAMS, OVERALL, activities, facility, JOB_STATUS, staffName } from '../config.js';
import { overallStatus, teamsOf, fmtDay, ymd, addDays } from '../model.js';
import * as store from '../store.js';

import { queueLanes as lanes, isDone, matchesFacility, finishedAt } from '../queue.js';
import { isMine, openLane as laneOpen } from '../actions.js';
import { download, toCSV, requestRows } from '../export.js';
const SHOWS = { open: 'Open', mine: 'Mine', unassigned: 'Unassigned', done: 'Done', all: 'Everything', overdue:'Overdue', duesoon:'Due in 7 days' };
const OPEN = ['new', 'inprogress', 'waiting', 'onhold'];
let q = '', status='any', priority='any', facilityId='';

export function staffQueue(ctx) {
  const today=ymd(ctx.now);
  const facilities = activities().filter(activity => !activity.archived);
  if (facilityId !== OUTSIDE && !facilities.some(activity => activity.id === facilityId)) facilityId = '';
  const explicit = ctx.params.has('team') || ctx.params.has('show');
  const requestedTeam = ctx.params.get('team');
  const actingTeam = STAFF.find(person => person.id === ctx.actingAs).team;
  const team = explicit ? (Object.hasOwn(TEAMS, requestedTeam) ? requestedTeam : 'all')
    : actingTeam;
  const show = Object.hasOwn(SHOWS, ctx.params.get('show')) ? ctx.params.get('show') : 'open';
  const href = (t, s) => `#/staff?team=${t}&show=${s}`;

  const inShow = (r, t, view) => {
    if (r.mergedInto || !matchesFacility(r, facilityId)) return false;
    const mine = lanes(r, t);
    if(status!=='any' && !mine.some(j=>j.status===status)) return false;
    if(priority!=='any' && (r.priority || 'medium')!==priority) return false;
    if (view === 'mine') {
      return (t === 'all' || t === actingTeam || mine.length > 0) && isMine(r, mine, ctx.actingAs);
    }
    if (t !== 'all' && !mine.length) return false;
    if (view === 'done') return isDone(mine);
    if(view==='overdue') return mine.some(j=>laneOpen(j) && j.due && j.due<today);
    if(view==='duesoon') return mine.some(j=>laneOpen(j) && j.due>=today && j.due<=addDays(today,7));
    if (view === 'all') return true;
    if (view === 'unassigned') return mine.some(j => !j.owner && laneOpen(j));
    return mine.some(laneOpen);
  };
  // Late or untouched requests first (newest on top), then by event date.
  const urgent = r => { const o = overallStatus(r); return (r.late && OPEN.includes(o)) || o === 'new'; };
  const sorted = (t, view = show) => store.requests().filter(r => inShow(r, t, view)).sort((a, b) =>
    view === 'done' ? finishedAt(b, lanes(b, t)).localeCompare(finishedAt(a, lanes(a, t))) :
    (['critical','high','medium','low'].indexOf(a.priority || 'medium')-['critical','high','medium','low'].indexOf(b.priority || 'medium')) || urgent(b) - urgent(a) || (urgent(a) ? b.submittedAt.localeCompare(a.submittedAt) : a.event.date.localeCompare(b.event.date)));

  const card = r => {
    const overall = overallStatus(show === 'done' ? {jobs:lanes(r, team)} : r), teams = teamsOf(r).sort((a, b) => (b === team) - (a === team));
    return h('a', { class: 'card qcard', 'data-band': r.jobs[0]?.team, href: '#/staff/' + r.id, 'data-test': 'queue-card', 'data-request': r.id },
      h('div', { class: 'qmain' }, h('span', { class: 'eyebrow' }, r.id), h('strong', null, r.event.title), h('span', { class: 'sub' }, isOutside(r.event) ? eventFacilityName(r.event) : r.kind === 'other' ? 'Non-event request' : facility(r.event.facilityId).name),
        r.mergedOutsideOrgs?.length > 0 && h('span', { class: 'sub' }, r.mergedOutsideOrgs.join(', '))),
      h('div', { class: 'qmeta' }, h('span', null, r.kind === 'other' ? 'Non-event request' : 'Event: ' + fmtDay(r.event.date)), h('span', { class: 'sub' }, 'From: ' + r.requester.name),
        r.files?.length > 0 && h('span', {class:'sub'}, r.files.length + (r.files.length === 1 ? ' file' : ' files'))),
      h('div', { class: 'qstatus' }, pill(overall, OVERALL[overall]), ['high','critical'].includes(r.priority) && pill(r.priority,r.priority[0].toUpperCase()+r.priority.slice(1)),
        r.newReply && h('span',{'data-test':'new-reply',class:'pill'},'New reply'),
        lanes(r,team).some(j=>laneOpen(j) && j.due && j.due<today) && h('span',{'data-test':'overdue',class:'pill'},'Overdue'), r.late && pill('late', 'Late request'),
        (isOutside(r.event) || r.mergedOutsideOrgs?.length > 0) && pill('new', 'Outside customer'),
        r.calendar.status === 'cancelled' && pill('cancelled', 'Cancelled')),
      h('div', { class: 'qlanes' }, teams.map(t => {
        const jobs = lanes(r, t);
        const s = overallStatus({ jobs });
        const owners = [...new Set(jobs.map(j => staffName(j.owner)))].join(', ');
        return h('span', { class: 'dot s-' + s }, `${TEAMS[t]}: ${OVERALL[s]} · ${owners}`);
      })));
  };

  const list = h('div', { class: 'stack', id: 'queue-list', 'data-test': 'queue-list' });
  const filtered = view => {
    const needle = q.trim().toLowerCase();
    return sorted(team, view).filter(r => !needle ||
      (JSON.stringify([r.id,r.requester,r.cc,r.event,r.mergedOutsideOrgs,r.jobs.map(j=>j.details),r.thread.map(t=>t.text)]) +
        ' ' + (isOutside(r.event) ? eventFacilityName(r.event) : facility(r.event.facilityId).name)).toLowerCase().includes(needle));
  };
  const more = h('div');
  const draw = () => {
    const rows = filtered();
    list.replaceChildren(...(rows.length ? rows.map(card) :
      [h('p', {class:'surface'}, 'Nothing here. Try Done or Everything.')]));
    const count = q.trim() && ['open','mine','unassigned'].includes(show) ? filtered('done').length : 0;
    more.replaceChildren(...(count ? [h('p', {class:'surface'},
      count + (count === 1 ? ' finished request matches. ' : ' finished requests match. '),
      h('a', {class:'btn', id:'queue-more', href:href(team, 'done')}, 'Show them'))] : []));
  };
  draw();

  const tab = (id, label, active, to, count) => h('a', { class: 'tab', href: to, id, 'aria-current': active ? 'true' : null },
    label, count !== undefined && h('span', { class: 'count' }, String(count)));

  return page(
    h('div', { class: 'surface stack queue-controls' },
      h('div', {class:'queue-start'},
        h('h1', {tabindex:'-1'}, team === 'all' ? 'Queue' : TEAMS[team] + ' queue'),
        h('a', {id:'new-for-caller', class:'btn', href:'#/request?caller=1'}, 'New request for a caller')),
      h('div', {class:'queue-tools'}, h('a',{id:'go-emails',href:'#/staff/emails'},'Email log'), h('a',{id:'go-notices',href:'#/staff/notifications'},'Notifications'),
      h('a',{id:'go-reports',href:'#/staff/reports'},'Reports'),
      h('a',{id:'go-feedback',href:'#/staff/feedback'},'Feedback', h('span',{class:'count',id:'feedback-count','aria-label':'Unread feedback'},store.feedbackEntries().filter(e=>!e.read).length)),
      h('button',{id:'export-requests',class:'btn',type:'button',onclick:()=>download('requests-demo.csv','text/csv;charset=utf-8',toCSV(requestRows(filtered())))},'Download requests (CSV)')),
      h('div', {class:'queue-tabs'}, h('nav', { class: 'tabs', 'aria-label': 'Team' }, [['all', 'All teams'], ...Object.entries(TEAMS)].map(([t, l]) => tab('team-' + t, l, t === team, href(t, show), sorted(t).length))),
      h('nav', { class: 'tabs small', 'aria-label': 'Show' }, Object.entries(SHOWS).map(([s, l]) => tab('show-' + s, l, s === show, href(team, s))))),
      h('div', {class:'queue-fields'}, field('queue-status','Status',select('queue-status',[['any','Any status'],...Object.entries(JOB_STATUS)],status,e=>{
        status=e.target.value;
        if (show === 'open' && ['done','declined'].includes(status)) {
          const hasOpenMatches = filtered('open').length > 0;
          ctx.go(href(team, hasOpenMatches ? 'all' : 'done'));
        } else draw();
      })),
      field('queue-priority','Priority',select('queue-priority',[['any','Any priority'],...['critical','high','medium','low'].map(x=>[x,x[0].toUpperCase()+x.slice(1)])],priority,e=>{priority=e.target.value;draw();})),
      field('queue-facility', 'Facility', select('queue-facility',
        [['', 'Any facility'], ...facilities.map(a => [a.id, a.name]), [OUTSIDE, 'Outside customers']],
        facilityId, e => { facilityId = e.target.value; draw(); })),
      field('queue-search', 'Search requests', input('queue-search', 'search', q, e => { q = e.target.value; draw(); }, { autocomplete: 'off' })))),
    h('div', {class:'queue-columns','aria-hidden':'true'},
      ['Request','Event / requester','Status / priority','Team progress'].map(label => h('span',null,label))),
    list, more,
    h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', id: 'reset-demo-staff', onclick: e => ctx.resetDemo(e.target) }, 'Reset demo data')));
}
