// One JSON blob in localStorage. If storage is blocked (private mode, a Teams frame),
// everything still works from memory for this page view.
import { clearFiles } from './files.js';
import { VERSION, STORE_KEY, STAFF, MANAGERS, setActivities, eventArea, svc } from './config.js';
import { buildSeeds, buildActivities, FIRST_SEED, slugify } from './seed.js';
import { normalize, validatePart, applyEdit, canEdit, areaInfo } from './hours.js';
import { makeId } from './model.js';

const PREFS_KEY = 'mktdemo.prefs', DRAFT_KEY = 'mktdemo.draft';
let externalSave = false;
// A failed write must never discard work this page has seen on disk.
let hadSnapshot = false;
let state = null, persisted = null, persistedRevision = 0, memOnly = false, tabPrefs = null, prefs = null, draftMem = null;
const TAB_KEY = 'mktdemo.tab-role', PENDING = 'mktdemo.pending-write';
let writeSeq = 0, dataLocked = true, unlockedWrite = false;
const rolePrefs = ['staff', 'role', 'actingAs'];

const asideKey = STORE_KEY + '.unreadable';
let unreadable = false;
export const hasUnreadableCopy = () => unreadable;

const feedbackKey = 'mktdemo.feedback';
let feedbackMemory = null;
export async function withFeedbackLock(change, key = feedbackKey) {
  return withLock(key, change);
}
export function withDataLock(change) {
  return withLock(STORE_KEY, locked => {
    dataLocked = locked;
    try { return change(); }
    finally { dataLocked = true; }
  });
}
async function withLock(key, change) {
  let acquired = false;
  try {
    const locks = globalThis.navigator?.locks;
    if (locks) return await locks.request(key, () => {
      acquired = true;
      return change(true);
    });
  } catch (error) {
    if (acquired) throw error;
    // Embedded browsers may deny Web Locks along with persistent storage.
  }
  return change(false);
}
export function feedbackEntries() {
  const entries = feedbackMemory ?? readJson('localStorage', feedbackKey);
  return Array.isArray(entries) ? entries.filter(entry => entry && typeof entry.message === 'string') : [];
}
export function writeFeedback(entries) {
  const persisted = writeJson('localStorage', feedbackKey, entries);
  feedbackMemory = persisted ? null : (entries || []);
  globalThis.window?.dispatchEvent(new Event('feedbackchange'));
  return persisted;
}
export const feedbackTemporary = () => feedbackMemory !== null;

const box = name => { try { return globalThis[name] || null; } catch { return null; } };
function readJson(storeName, key) {
  try { const s = box(storeName); if (!s) throw 0; const raw = s.getItem(key); return raw ? JSON.parse(raw) : null; }
  catch { if (storeName === 'localStorage') memOnly = true; return null; }
}
function writeJson(storeName, key, value) {
  try { const s = box(storeName); if (!s) throw 0; value === null ? s.removeItem(key) : s.setItem(key, JSON.stringify(value)); return true; }
  catch { if (storeName === 'localStorage') memOnly = true; return false; }
}

export function upgrade(saved, now = new Date()) {
  const n=structuredClone(saved);
  const seeds=buildActivities(now);
  if(!Array.isArray(n.activities)) {n.activities=seeds.map(a=>({...a,history:[]}));n.notices=[];n.mail=[];n.seq=1;}
  n.activities=n.activities.map(a=>normalize({...a,areas:Array.isArray(a.areas)?a.areas:seeds.find(s=>s.id===a.id)?.areas || []}));n.notices=(n.notices || []).slice(-100);n.mail=(n.mail || []).slice(-100);n.seq=Number.isInteger(n.seq)?n.seq:1;
  return n;
}
const fresh = now => {
  const requests=buildSeeds(now), activities=buildActivities(now), a=activities.find(a=>a.id==='bowling'), entry=a.history[0];
  return {version:VERSION,counter:FIRST_SEED+requests.length,requests,activities,seq:2,
    notices:[{id:'n1',at:entry.at,activityId:a.id,activityName:a.name,by:entry.by,changes:entry.changes,read:false}],
    mail:[{at:entry.at,trigger:'activity-updated',activityId:a.id,to:STAFF.map(s=>s.id+'@example.com'),cc:[],subject:`${a.name}: updated by ${entry.by} — would email marketing`,lines:entry.changes}]};
};
function storedSnapshot() {
  try {
    const storage = box('localStorage');
    if (!storage) throw new Error('Storage unavailable');
    const raw = storage.getItem(STORE_KEY) ?? null;
    hadSnapshot ||= raw !== null;
    return raw;
  } catch {
    memOnly = true;
    return undefined;
  }
}
export function init(now = new Date(), {preview = false, resume = false} = {}) {
  const raw = storedSnapshot();
  if (!resume) {
    unreadable = !!readJson('localStorage', asideKey);
    prefs = readJson('localStorage', PREFS_KEY) || {};
    tabPrefs = raw === null ? null : readJson('sessionStorage', TAB_KEY);
    if (!tabPrefs) {
      tabPrefs = Object.fromEntries(rolePrefs.map(key => [key, prefs[key]]));
      writeJson('sessionStorage', TAB_KEY, tabPrefs);
    }
  }
  if (preview) {
    if (!install(raw, now)) loadSamples(now);
    return;
  }
  // A save started from the preview already has its own queued lock request.
  const pending = resume && writeSeq ? null : readJson('sessionStorage', PENDING);
  if (pending) writeJson('sessionStorage', PENDING, null);
  if ((resume && raw && raw === persisted) || install(raw, now)) {
    if (!pending) return;
    if (pending.base !== raw || !install(JSON.stringify(pending.next), now)) return true;
    persisted = raw;
    persist();
    return;
  }
  loadSamples(now);
  const backedUp = !raw || writeJson('localStorage', asideKey, raw);
  unreadable ||= !!raw && backedUp;
  persisted = backedUp ? raw ?? null : null;
  if (backedUp) persist();
  else memOnly = true;
}
function loadSamples(now) {
  state = fresh(now);
  persisted = null;
  persistedRevision = 0;
  unlockedWrite = false;
  setActivities(state.activities);
}
export function flagExternalSave(event) {
  if (event.key !== STORE_KEY || event.storageArea !== box('localStorage')) return false;
  externalSave = true;
  return true;
}
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const records = value => Array.isArray(value) && value.every(record);
const stamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value));

function isSavedRequest(request) {
  if (!record(request)) return false;
  const {id, event, requester, calendar, jobs, thread, log, outbox, submittedAt, calendarUpdatedAt} = request;
  return typeof id === 'string' && stamp(submittedAt) && (!calendarUpdatedAt || stamp(calendarUpdatedAt))
    && record(event) && typeof event.title === 'string' && typeof event.date === 'string'
    && [event.endDate, event.start, event.end].every(value => value == null || typeof value === 'string')
    && record(requester) && record(calendar) && typeof calendar.status === 'string'
    && records(jobs) && jobs.every(job => svc(job.service))
    && records(thread) && records(log)
    && (outbox == null || records(outbox) && outbox.every(mail =>
      stamp(mail.at) && typeof mail.trigger === 'string' && Array.isArray(mail.to) &&
      Array.isArray(mail.cc) && (mail.readBy == null || Array.isArray(mail.readBy))));
}

function install(raw, now, checkRevision = false) {
  if (!raw) return false;
  let saved;
  try { saved = JSON.parse(raw); }
  catch { return false; }
  if (saved?.version !== VERSION || !Array.isArray(saved.requests) || !Number.isInteger(saved.counter)) return false;
  const revision = Number.isSafeInteger(saved.revision) ? saved.revision : 0;
  if (checkRevision && revision && revision < persistedRevision) return false;
  if (!saved.requests.every(isSavedRequest)) return false;
  if ([saved.activities, saved.notices, saved.mail].some(value => value != null && !records(value))) return false;
  let next;
  try { next = upgrade(saved, now); }
  catch { return false; }
  setActivities(next.activities);
  state = next;
  persisted = raw;
  persistedRevision = revision;
  return true;
}
function staleSave() {
  queueMicrotask(() => globalThis.window?.dispatchEvent(new Event('stalesave')));
}
function installExternal(raw, checkRevision) {
  const previous = persisted, revision = persistedRevision, mayHaveLostWrite = unlockedWrite;
  if (!install(raw, undefined, checkRevision)) return false;
  if (raw !== previous) {
    unlockedWrite = false;
    // Without Web Locks two tabs can both write the same next revision.
    if (mayHaveLostWrite && persistedRevision === revision) staleSave();
  }
  return true;
}
export function sync() {
  if (!externalSave) return false;
  externalSave = false;
  return installExternal(storedSnapshot());
}
export function syncLatest() {
  const raw = storedSnapshot();
  return raw !== persisted && installExternal(raw, true);
}
function persist(next = state, resetting = false) {
  next.revision = (Number.isSafeInteger(next.revision) ? next.revision : 0) + 1;
  const raw = JSON.stringify(next);
  try {
    const storage = box('localStorage');
    if (!storage) throw new Error('Storage unavailable');
    if (!resetting && persisted === null && storage.getItem(STORE_KEY) != null) {
      hadSnapshot = true;
      throw new Error('Unreadable data');
    }
    storage.setItem(STORE_KEY, raw);
    hadSnapshot = true;
    persisted = raw;
    persistedRevision = next.revision;
    unlockedWrite = !dataLocked;
    return true;
  } catch {
    memOnly = true;
    return false;
  }
}
export function save({quiet = false} = {}) {
  const edited = state, seq = quiet ? 0 : ++writeSeq;
  if (seq) writeJson('sessionStorage', PENDING, {base:persisted, next:edited});
  return withDataLock(() => {
    const current = edited === state && !syncLatest();
    if (current) persist();
    if (seq && seq === writeSeq) writeJson('sessionStorage', PENDING, null);
    if (!current) staleSave();
    return current;
  });
}
export const nextCounter = () => state.counter;

export function replaceTrial(data, localRequests = state.requests) {
  return withDataLock(() => {
    if (syncLatest() || state.requests !== localRequests) return 'changed';
    const saved = upgrade({...data, notices:[], mail:[], seq:2, revision:persistedRevision + 1});
    const raw = JSON.stringify(saved);
    const storage = box('localStorage');
    try {
      if (!storage) return 'blocked';
      if (storage.getItem(STORE_KEY) !== persisted) return 'changed';
      storage.setItem(STORE_KEY, raw);
    } catch (error) { return error?.name === 'QuotaExceededError' ? 'full' : 'blocked'; }
    state = saved;
    hadSnapshot = true;
    persisted = raw;
    persistedRevision = saved.revision;
    setActivities(saved.activities);
    return null;
  });
}

export async function reset(now = new Date()) {
  syncLatest();
  const next = {...fresh(now), revision:state?.revision};
  const inMemory = !persist(next, true);
  if (inMemory && (hadSnapshot || unreadable)) return 'write';
  state = next;
  setActivities(next.activities);
  const asideCleared = writeJson('localStorage', asideKey, null);
  if (asideCleared) unreadable = false;
  clearDraft();
  const feedbackCleared = writeFeedback(null);
  const filesCleared = await clearFiles();
  return (inMemory || asideCleared && feedbackCleared) && filesCleared ? null : 'cleanup';
}
export const memoryOnly = () => memOnly;
export const requests = () => state.requests;
export const find = id => state.requests.find(r => r.id === id);
export const exampleId = () => state.requests[0].id;
export const peekId = (now = new Date()) => makeId(state.counter, now);
export function addMany(rows, now, prepare, requireDisk = false) {
  syncLatest();
  const added = rows.map((req, index) => {
    const area = eventArea(req.event);
    req.event.areaId = area?.id || '';
    req.event.areaName = area?.name || '';
    req.id = makeId(state.counter + index, now);
    prepare?.(req);
    return req;
  });
  if (requireDisk) {
    const next = {...state, counter:state.counter + added.length, requests:[...state.requests, ...added]};
    if (!persist(next) && (hadSnapshot || unreadable)) return null;
    state = next;
    return added;
  }
  state.counter += added.length;
  state.requests.push(...added);
  persist();
  return added;
}

export function add(req, now = new Date(), prepare) {
  return addMany([req], now, prepare)[0];
}

// Windows keep their own role. Local preferences seed new windows.
export function pref(key, value) {
  prefs ??= readJson('localStorage', PREFS_KEY) || {};
  const isRole = rolePrefs.includes(key);
  if (isRole && !tabPrefs) tabPrefs = {...prefs};
  if (value === undefined) return (isRole ? tabPrefs : prefs)[key];
  if (isRole) {
    tabPrefs[key] = value;
    writeJson('sessionStorage', TAB_KEY, tabPrefs);
  }
  prefs = {...(readJson('localStorage', PREFS_KEY) || prefs), [key]:value};
  writeJson('localStorage', PREFS_KEY, prefs);
}

// The half-typed form, so Back or a reload never loses typing.
export const getDraft = () => readJson('sessionStorage', DRAFT_KEY) || draftMem;
export const setDraft = d => { draftMem = d; writeJson('sessionStorage', DRAFT_KEY, d); };
export const clearDraft = () => { draftMem = null; writeJson('sessionStorage', DRAFT_KEY, null); };

export const activity = id => state.activities.find(a=>a.id===id);
export const notices = () => state.notices;
export const mail = () => state.mail;
export function readNotice(id) {state.notices.forEach(n=>{if(!id || n.id===id)n.read=true;});save();}
// Re-check the current demo role at the write boundary, never trust a URL or actor.
export function saveActivity(id, part, draft, actor, now = new Date()) {
  syncLatest();
  const a=activity(id), role=pref('role') || 'marketing', manager=MANAGERS.find(m=>m.id===role);
  const ctx={staff:!!pref('staff') && !manager,staffSide:!!pref('staff'),manager};
  if(!['hours','closures','specials','details','admin','areas'].includes(part) || !canEdit(ctx,a,part) || (!a && (id!=='new' || part!=='admin')))return {blocked:true};
  let edit = draft;
  if(part==='areas') {
    const {areaId,name='',remove}=draft, existing=a.areas.find(x=>x.id===areaId);
    const info=draft.info || existing?.info || areaInfo(a.info,true);
    if(areaId && !existing || remove && !existing)return {blocked:true};
    const label=String(name).trim();
    if(!remove) {
      const error=!label || label.length>60 ? 'Enter an area name with 1 to 60 characters.'
        : a.areas.some(x=>x!==existing && x.name.toLowerCase()===label.toLowerCase()) ? 'That area name is already used.'
        : !existing && a.areas.length>=30 ? 'An activity can have up to 30 areas.' : '';
      if(error)return {errors:{'area-name':error}};
      const errors={...validatePart('hours',info),...validatePart('closures',info)};
      if(Object.keys(errors).length)return {errors};
    }
    let areaKey=existing?.id;
    if(!areaKey) {
      const base=slugify(label) || 'area';
      const used=new Set([...a.areas.map(x=>x.id),...state.requests.filter(r=>r.event.facilityId===id).map(r=>r.event.areaId)]);
      areaKey=base;
      for(let k=2;areaKey==='new' || used.has(areaKey);k++)areaKey=base+'-'+k;
    }
    const area={id:areaKey,name:label,info};
    edit={areaId:areaKey,areas:existing?a.areas.flatMap(x=>x!==existing?[x]:remove?[]:[area]):[...a.areas,area]};
  }
  const errors=validatePart(part,{...draft,id:a?.id || ''},state.activities);
  if(Object.keys(errors).length)return {errors};
  const actual={name:manager?manager.name:actor.name,role:manager?'manager':'marketing'};
  let target=a;
  if(!target) {
    const base=draft.name.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'activity';
    let slug=base,k=2;while(slug==='new' || activity(slug))slug=base+'-'+k++;
    target=normalize({id:slug,...draft});target.id=slug;
    const entry={at:now.toISOString(),by:actual.name,role:'marketing',hours:false,changes:['Activity added']};
    target.updated={at:entry.at,by:actual.name};target.history=[entry];state.activities.push(target);
  } else {
    const result=applyEdit(target,part,edit,actual,now.toISOString(),STAFF.map(s=>s.id));
    if(!result)return {unchanged:true};
    if(result.notice) {result.notice.id='n'+state.seq++;state.notices.push(result.notice);state.mail.push(result.mail);}
  }
  // New row ids are allocated only after a successful save.
  for(const [key,prefix] of [['closures','c'],['specials','p']])for(const row of target.info[key])if(String(row.id).startsWith('draft-')){let next;do {next=prefix+state.seq++;} while(target.info[key].some(x=>x.id===next));row.id=next;}
  state.notices=state.notices.slice(-100);state.mail=state.mail.slice(-100);setActivities(state.activities);persist();return {activity:target};
}
