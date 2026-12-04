// Hash router and page shell. No network calls anywhere in this app.
import { h, select, closeSheet, closeConfirmation, preserveViewPosition, toast } from './ui.js';
import { THEMES, currentTheme, setTheme, initTheme, themeStepArt, themeBrand } from './theme.js';
import { mailFor, mailUnread } from './actions.js';
import { initFeedbackControls } from './feedback-controls.js';
import { STAFF, MANAGERS, TEAMS, staffName } from './config.js';
import * as store from './store.js';
import { homeView } from './views/home.js';
import { requestView, dropDraft } from './views/request.js';
import { sentView } from './views/sent.js';
import { statusView } from './views/status.js';

import { activitiesView, managerView } from './views/activities.js';
import { dropActivityDraft } from './views/activity-edit.js';

let scrollTimer;
window.addEventListener('scroll', () => {
  document.documentElement.classList.add('scrolling');
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => {
    document.documentElement.classList.remove('scrolling');
    window.dispatchEvent(new Event('scrollidle'));
  }, 150);
}, { passive: true });

let staffRequestView;
const staffQueue = lazyView(() => import('./lazy/staff-queue.js'), 'staffQueue');

function lazyView(load, name) {
  let view;
  return ctx => view ? view(ctx) : load().then(module => {
    view = module[name];
    if (activeContext === ctx) return view(ctx);
  });
}

const VIEWS = {
  '': homeView, other: lazyView(() => import('./lazy/other.js'), 'otherView'), request: requestView, sent: sentView, status: statusView,
  activities: activitiesView, manager: managerView,
  about: ctx => import('./lazy/about.js').then(m => m.aboutView(ctx)),
  staff: ctx => {
    if (ctx.manager) return h('div',{class:'card',id:'role-blocked'},h('h1',{tabindex:-1},'This page is for Marketing'),h('button',{class:'btn',id:'role-to-marketing',onclick:()=>{store.pref('role','marketing');render();}},'Switch to Marketing'));
    switch (ctx.parts[1]) {
      case 'feedback': return import('./lazy/feedback-staff.js').then(m => m.staffFeedback(ctx));
      case 'notifications': return import('./lazy/notices.js').then(m => m.noticesView(ctx));
      case 'emails': return import('./lazy/notices.js').then(m => m.emailsView(ctx));
      case 'reports': return import('./lazy/reports.js').then(m => m.reportsView(ctx));
      default:
        if (!ctx.parts[1]) return staffQueue(ctx);
        if (staffRequestView) return staffRequestView(ctx);
        return import('./lazy/staff-request.js').then(module => {
          staffRequestView = module.staffRequest;
          if (activeContext === ctx) return staffRequestView(ctx);
        });
    }
  },
  try: lazyView(() => import('./lazy/try.js'), 'tryView'),
  mail: lazyView(() => import('./lazy/mail.js'), 'mailView'),
  calendar: lazyView(() => import('./lazy/calendar.js'), 'calendarView'),
};
const $ = id => document.getElementById(id);
const root = document.documentElement;
let lastPath = null;

function parse() {
  const raw = location.hash.replace(/^#\/?/, ''), cut = raw.indexOf('?');
  const path = cut < 0 ? raw : raw.slice(0, cut);
  let parts;
  try { parts = path.split('/').filter(Boolean).map(decodeURIComponent); } catch { parts = []; }
  return { parts, params: new URLSearchParams(cut < 0 ? '' : raw.slice(cut + 1)) };
}

function go(hash, replace) {
  if (replace) { history.replaceState(null, '', hash); render(); }
  else if (location.hash === hash) render();
  else location.hash = hash;
}

function setStaff(on) { store.pref('staff', !!on); if(!on)store.pref('role','marketing'); }

function resetDemo(from) {
  import('./lazy/trial-data.js').then(({confirmReset}) => {
    if (!from.isConnected) return;
    confirmReset(from, async () => {
      const problem = await store.withFeedbackLock(() => store.withDataLock(() => store.reset()));
      if (problem === 'write') return toast('Reset could not save the samples. Your work was kept.');
      dropDraft(); dropActivityDraft();
      toast(problem ? 'Samples restored. Some browser data could not be cleared.' : 'Demo data is back to the samples.');
      if (['#/about','#/try','#/staff'].includes(location.hash) || location.hash.startsWith('#/staff?')) render(); else go('#/');
    });
  }).catch(() => toast('Reset could not open. Please try again.'));
}

function drawNav(ctx) {
  const active = ctx.parts[0] === 'staff' && ctx.parts[1] === 'notifications' ? 'staff/notifications' : ctx.parts[0] || '';
  const cur = name => active === name ? 'page' : null;
  const a = (id, label, href, name) => h('a', { id, href, 'aria-current': cur(name) }, label);
  const nav = $('nav');
  $('brand').setAttribute('href',ctx.readonly?location.hash:ctx.manager?'#/manager':ctx.staff?'#/staff':'#/');
  if(ctx.readonly)return nav.replaceChildren(h('span',{class:'navnote'},'Calendar · read-only'));
  const toggle=h('button',{type:'button',class:'staff-toggle',id:'staff-toggle','data-test':'staff-toggle','aria-pressed':String(ctx.staffSide),onclick:()=>{setStaff(!ctx.staffSide);go(ctx.staffSide?'#/':'#/staff');}},'Staff view (demo)');
  const activityLink=a('nav-activities','Activities','#/activities','activities');
  const role=ctx.staffSide && h('label',{class:'acting',for:'demo-role'},'Role:',select('demo-role',[['marketing','Marketing'],...MANAGERS.filter(m=>m.demo).map(m=>[m.id,m.label+' — '+m.name])],ctx.role,e=>{store.pref('role',e.target.value);dropActivityDraft();go(e.target.value==='marketing'?'#/staff':'#/manager');},{'data-test':'demo-role'}));
  const unread=store.notices().filter(n=>!n.read).length;
  const notices=a('nav-notices','Notifications','#/staff/notifications','staff/notifications');
  if(unread)notices.append(h('span',{id:'notice-count',class:'count','data-test':'notice-count'},unread));
  const items = ctx.manager?[a('nav-my','My activities','#/manager','manager'),a('nav-calendar','Calendar','#/calendar','calendar'),role,toggle]:ctx.staff?
    [a('nav-queue','Queue','#/staff','staff'),activityLink,notices,a('nav-calendar','Calendar','#/calendar','calendar'),
      h('label',{class:'acting',for:'acting-as'},'Acting as:',select('acting-as',STAFF.map(s=>[s.id,s.name + ' — ' + TEAMS[s.team]]),ctx.actingAs,e=>{store.pref('actingAs',e.target.value);render();},{'data-test':'acting-as'})),role,toggle]:
    [a('nav-home','Home','#/',''),a('nav-request','Request','#/request','request'),activityLink,a('nav-calendar','Calendar','#/calendar','calendar'),toggle];
  const links = items.filter(el => el.tagName === 'A');
  const settings = items.filter(el => el.tagName === 'LABEL');
  nav.replaceChildren(h('div', {class:'nav-links'}, links),
    ...(settings.length ? [h('div', {class:'identity-controls'}, settings)] : []), toggle);
}

function unreadMail(ctx) {
  const person = ctx.staff ? ctx.actingAs : null;
  return ctx.manager ? 0 : mailFor(store.requests(), person).filter(({entry}) => mailUnread(entry, person)).length;
}
function drawTrialBar(ctx) {
  trialBar.hidden = ctx.readonly;
  if (ctx.readonly) return trialBar.replaceChildren();
  const person = STAFF.find(member => member.id === ctx.actingAs);
  const allTeams = ctx.parts.length === 1 && ctx.parts[0] === 'staff' && ctx.params.get('team') === 'all';
  const role = ctx.manager ? `Activity manager — ${ctx.manager.name} (hours only)` :
    ctx.staff ? `Marketing — ${person.name} (${TEAMS[person.team]})${allTeams ? ' · all teams' : ''}` :
    'You are trying: Requester';
  const switchSide = () => {
    const [page, id] = ctx.parts;
    const requestId = ['status', 'sent', 'staff'].includes(page) && store.find(id) && encodeURIComponent(id);
    setStaff(!ctx.staffSide);
    if (ctx.manager || (ctx.staffSide && !requestId)) go('#/');
    else if (ctx.staffSide) go('#/status/' + requestId);
    else go(requestId ? '#/staff/' + requestId : '#/staff');
  };
  if (ctx.parts[0] === 'try' && !store.pref('guideSeen')) store.pref('guideSeen', true);
  trialBar.replaceChildren(h('span', {id:'role-now'}, role),
    h('div', {class:'trial-actions'},
      h('button', {class:'btn', type:'button', id:'role-switch', onclick:switchSide},
        ctx.staffSide ? 'Switch to Requester' : 'Switch to Marketing'),
      h('a', {id:'nav-mail', href:'#/mail', 'aria-current':ctx.parts[0] === 'mail' ? 'page' : null},
        'Mail (demo)', h('span', {id:'mail-count', class:'count', 'aria-label':'Unread mail'}, unreadMail(ctx))),
      h('a', {id:'try-link', href:'#/try', 'aria-current':ctx.parts[0] === 'try' ? 'page' : null},
        store.pref('guideSeen') ? 'Guide' : 'New here? Try the step-by-step guide')));
}

async function render(opts = {}) {
  const { parts, params } = parse();
  const name = Object.hasOwn(VIEWS, parts[0] || '') ? parts[0] || '' : ''; // unknown route -> Home
  const readonly = name === 'calendar' && params.get('readonly') === '1'; // read from the URL on every render
  if (name === 'staff' && !store.pref('staff')) setStaff(true);
  const staffSide=!readonly && !!store.pref('staff'), role=store.pref('role') || 'marketing';
  const manager=staffSide ? MANAGERS.find(m=>m.demo && m.id===role) || null : null;
  const ctx = {
    parts: name ? parts : [], params, now: new Date(), readonly, external: !!opts.external,
    staffSide, role, manager, staff:staffSide && !manager,
    actingAs: STAFF.some(s => s.id === store.pref('actingAs')) ? store.pref('actingAs') : STAFF[0].id,
    go, setStaff, resetDemo, refresh: o => render(o),
  };
  ctx.actor={name:manager?.name || staffName(ctx.actingAs),role:manager?'manager':'marketing'};
  const path = ctx.parts.join('/'), same = path === lastPath;
  const restore = same && opts.external && preserveViewPosition();
  const focusId = same && document.activeElement?.id;
  if (!same) { store.sync(); closeSheet(); staleNote.hidden = true; }
  const areaEditor = isAreaEditor(parts);
  if (!path.includes('/edit/') && path !== 'activities/new' && !areaEditor) dropActivityDraft();
  lastPath = path;

  root.classList.toggle('readonly', readonly);
  $('about-link').hidden = readonly;
  $('store-note').hidden = !store.memoryOnly();
  $('trial-data-note').hidden = readonly || !store.hasUnreadableCopy();
  drawNav(ctx);
  drawTrialBar(ctx);
  activeContext = ctx;
  const app = $('app');
  app.className = 'route-' + (name || 'home');
  let view = VIEWS[name](ctx);
  if (view instanceof Promise) {
    app.replaceChildren(h('p', {role:'status'}, 'Loading page…'));
    try { view = await view; }
    catch { view = h('button', {class:'btn', onclick:() => render()}, 'Page could not load. Try again'); }
    if (activeContext !== ctx) return;
  }
  if (app.firstElementChild !== view) app.replaceChildren(view);

  if (!same || opts.top) {
    window.scrollTo(0, 0);
    const h1 = app.querySelector('h1');
    if (h1 && (opts.top || started)) h1.focus(); // not on first load: do not steal focus
  } else if (restore) restore();
  else if (focusId) {
    const el = $(focusId);
    if (el) el.focus();
  }
  started = true;
}
let started = false;
let activeContext;

// Motion: frozen when the visitor asks, here or in their system settings (CSS handles the latter).
function drawMotion() {
  const still = !!store.pref('still');
  root.classList.toggle('still', still);
  const b = $('pause-motion');
  b.textContent = still ? 'Play motion' : 'Pause motion';
  b.setAttribute('aria-pressed', String(still));
}

const designSelect = $('theme-select');
designSelect.replaceChildren(...THEMES.map(({id, label}) => h('option', {value:id}, label)));
designSelect.value = currentTheme();
designSelect.parentElement.hidden = false;
designSelect.addEventListener('change', () => setTheme(designSelect.value));
const originalBrand = [...$('brand').childNodes];
window.addEventListener('designchange', () => {
  designSelect.value = currentTheme();
  $('brand').replaceChildren(...(themeBrand() || originalBrand));
  if (!activeContext) return;
  // Only the home content and wizard illustration depend on the art module.
  // Keep live form controls, their selection, draft values, and open dialogs.
  if (!activeContext.parts.length) {
    const focus = $('app').contains(document.activeElement) && document.activeElement.id;
    $('app').replaceChildren(homeView(activeContext));
    if (focus) $(focus)?.focus({preventScroll:true});
  } else {
    const head = document.querySelector('.step-head');
    if (head) {
      head.querySelector('.step-print, .step-art')?.remove();
      const art = themeStepArt(Number(head.dataset.step));
      if (art) head.prepend(art);
    }
  }
});
window.addEventListener('designerror', () => {
  designSelect.value = currentTheme();
  toast('This design could not load. Please try again.');
});

const trialBar = h('div', {id:'trial-bar'});
const staleNote = h('p', {id:'stale-note', class:'note', role:'status', hidden:true},
  'Another window changed this request. Please do your last step again.');
$('app').before(trialBar, staleNote, h('p', {id:'trial-data-note', class:'note', role:'status', hidden:true},
  'This version could not read older demo data. The old copy is kept in this browser.'));

function isAreaEditor(parts) {
  return parts[0] === 'activities' && parts[2] === 'areas' &&
    (parts[3] === 'new' || parts[4] === 'edit');
}
function refreshExternal() {
  closeConfirmation();
  const {parts} = parse();
  if (['request', 'other'].includes(parts[0]) || (parts[0] === 'status' && !parts[1]) ||
      (parts[0] === 'activities' && (parts[1] === 'new' || parts[2] === 'edit' || isAreaEditor(parts)))) {
    if ($('mail-count') && activeContext) $('mail-count').textContent = unreadMail(activeContext);
    return;
  }
  render({external:true});
}
const openingStaff = parse().parts[0] === 'staff';
let dataStarted = false, preview = false, timer;
const dataReady = store.withDataLock(() => {
  dataStarted = true;
  const stale = store.init(undefined, {resume:preview});
  if (!preview && openingStaff && !store.pref('staff')) setStaff(true);
  return stale;
});
const ready = Promise.all([dataReady, initTheme()]);
const deadline = new Promise(resolve => { timer = setTimeout(resolve, 1500); });
const firstRender = Promise.race([ready, deadline]);
initFeedbackControls(firstRender);
await firstRender;
clearTimeout(timer);
if (!dataStarted) {
  preview = true;
  store.init(undefined, {preview:true});
  if (openingStaff && !store.pref('staff')) setStaff(true);
}
dataReady.then(stale => {
  if (preview) refreshExternal();
  if (stale) staleNote.hidden = false;
});
$('pause-motion').addEventListener('click', () => { store.pref('still', !store.pref('still')); drawMotion(); });
drawMotion();
window.addEventListener('storage', event => {
  if (!store.flagExternalSave(event)) return;
  const changed = store.sync();
  if (changed || parse().parts[0] === 'calendar') refreshExternal();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && store.syncLatest()) refreshExternal();
});
window.addEventListener('focus', () => {
  if (activeContext?.staff && activeContext.parts[0] === 'staff' &&
      store.find(activeContext.parts[1])?.newReply && document.hasFocus()) render();
});
window.addEventListener('stalesave', () => {
  staleNote.hidden = false;
  refreshExternal();
});
window.addEventListener('hashchange', () => render());
render();
