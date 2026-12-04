import { h, confirmSheet, toast } from '../ui.js';
import { activities, VERSION, CAL_STATUS, JOB_STATUS, OUTSIDE, SIZES, TEAMS, svc } from '../config.js';
import { fmtStamp, isYmd, parseYmd, ymd } from '../model.js';
import { buildSeeds, FIRST_SEED } from '../seed.js';
import { download } from '../export.js';
import { readFileBytes, writeFileBytes } from '../files.js';
import { validQuantity } from '../views/request.js';
import * as store from '../store.js';

export const MAX_TRIAL_BYTES = 2 * 1024 * 1024;
const format = 'mktdemo-trial';
const refused = 'That file is not a saved copy from this demo. Nothing was changed.';
const firstAdded = FIRST_SEED + buildSeeds().length;
const serial = id => Number(id.split('-').at(-1));
export const addedRequests = requests => requests.filter(request => serial(request.id) >= firstAdded);
const countLabel = n => n + (n === 1 ? ' request' : ' requests');

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string';
const integer = value => Number.isSafeInteger(value) && value >= 0;
const date = value => text(value) && isYmd(value) && ymd(parseYmd(value)) === value;
const day = value => value === '' || date(value);
const stamp = value => text(value) && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
const time = value => text(value) && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const timeOrBlank = value => value === '' || time(value);
const reqId = value => text(value) && /^MKT-\d{2}-\d{4,9}$/.test(value);
const slug = value => text(value) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
const jobId = value => text(value) && /^j[1-9]\d*$/.test(value);
const flag = value => typeof value === 'boolean';
const oneOf = (...values) => value => values.includes(value);
const nullable = check => value => value === null || check(value);
const list = check => value => Array.isArray(value) && value.every(check);
const texts = list(text);
const uniqueBy = (rows, key) => new Set(rows.map(row => row[key])).size === rows.length;

function shape(required, optional = {}) {
  return value => record(value) &&
    Object.entries(required).every(([key, check]) => Object.hasOwn(value, key) && check(value[key])) &&
    Object.keys(value).every(key => Object.hasOwn(required, key) ||
      Object.hasOwn(optional, key) && optional[key](value[key]));
}

const fileId = value => text(value) && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const attachments = list(shape({name:text, size:integer, type:text}, {id:fileId}));
const entry = shape({at:stamp, who:text, text});
const contact = shape({name:text, email:text}, {phone:text});
const event = shape({title:text, description:text, facilityId:text, section:text, date:day, where:text, cost:text}, {
  org:text, areaId:text, areaName:text, endDate:day, allDay:flag, start:timeOrBlank, end:timeOrBlank,
  estAttendance:nullable(Number.isFinite), actualAttendance:nullable(Number.isFinite), joint:flag, signup:flag, afConnect:text,
});
const calendarStatus = oneOf(...Object.keys(CAL_STATUS));
const jobStatus = oneOf(...Object.keys(JOB_STATUS));
const calendar = shape({status:calendarStatus}, {cancelReason:text, type:text, notes:text});
const details = shape({}, {
  sizes:list(oneOf(...SIZES)), qty:shape({}, Object.fromEntries(SIZES.map(size => [size, validQuantity]))), inHand:day,
  kinds:texts, breakEven:value => text(value) || Number.isFinite(value), cash:text, items:text,
  page:text, url:text, old:text, new:text, flashSection:text,
});
const lane = shape({id:jobId, service:value => text(value) && !!svc(value), team:oneOf(...Object.keys(TEAMS)),
  status:jobStatus, owner:nullable(text), due:day, details}, {declineReason:text, finishedAt:stamp});
const message = shape({at:stamp, author:text, role:oneOf('staff', 'requester'), kind:oneOf('reply', 'note'), text},
  {jobId, files:attachments});
const email = shape({at:stamp, trigger:text, to:texts, cc:texts, subject:text}, {teams:texts, body:text, readBy:texts});
const withdrawn = shape({at:stamp, reason:text, snapshot:shape({
  jobs:list(shape({id:jobId, status:jobStatus, declineReason:text})), calendar:shape({status:calendarStatus, cancelReason:text}),
})});
const requestShape = shape({id:reqId, requester:contact, event, calendar, submittedAt:stamp, jobs:list(lane),
  thread:list(message), log:list(entry)}, {
  kind:oneOf('event', 'other'), openedBy:nullable(text), late:flag, cc:texts, files:attachments, outbox:list(email),
  priority:oneOf('low', 'medium', 'high', 'critical'), newReply:flag, calendarUpdatedAt:stamp, collaborators:texts,
  withdrawn, mergedInto:reqId, mergedOutsideOrgs:texts, related:list(reqId), practice:flag,
});
const request = row => requestShape(row) && (row.kind === 'other' ? row.event.date === '' : date(row.event.date)) &&
  uniqueBy(row.jobs, 'id') && row.jobs.every(job => svc(job.service).team === job.team);

const ranges = list(value => Array.isArray(value) && value.length === 2 && value.every(time));
const week = value => Array.isArray(value) && value.length === 7 && value.every(ranges);
const closures = list(shape({id:text, date, label:text, closed:flag, ranges}, {to:day}));
const info = shape({week, closures, phone:text, notes:text}, {
  location:text, description:text, email:text, specials:list(shape({id:text, title:text, from:date, to:day, text})),
});
const history = list(shape({at:stamp, by:text, role:oneOf('manager', 'marketing'), hours:flag, changes:texts}, {areaId:slug}));
const activity = shape({id:slug, name:text, section:text, archived:flag, managers:texts, info,
  updated:shape({at:value => value === '' || stamp(value), by:text}), history,
  areas:list(shape({id:slug, name:text, info})),
});
const snapshot = shape({
  format:oneOf(format), version:oneOf(VERSION), savedAt:stamp, counter:integer,
  requests:list(request), activities:list(activity),
});

export function readTrial(name, size, source) {
  if (!/\.json$/i.test(name) || !size || size > MAX_TRIAL_BYTES) return null;
  let data;
  try { data = JSON.parse(source); } catch { return null; }
  if (!snapshot(data) || !uniqueBy(data.requests, 'id') || !uniqueBy(data.activities, 'id') ||
      data.activities.length === 0 || data.requests.length < firstAdded - FIRST_SEED || data.counter < firstAdded || data.counter >= 1e9 ||
      data.requests.some(row => serial(row.id) < FIRST_SEED || data.counter <= serial(row.id))) return null;
  const facilities = new Set(data.activities.map(row => row.id));
  const byId = new Map(data.requests.map(row => [row.id, row]));
  for (const row of data.requests) {
    const {facilityId} = row.event;
    if (facilityId !== OUTSIDE && !(row.kind === 'other' && facilityId === '') && !facilities.has(facilityId)) return null;
    const seen = new Set([row.id]);
    let target = row.mergedInto;
    while (target) {
      if (seen.has(target) || !byId.has(target)) return null;
      seen.add(target);
      target = byId.get(target).mergedInto;
    }
  }
  return data;
}

export function trialCopy(requests, activityRows, counter, now = new Date()) {
  const metadata = files => files?.map(({name, size, type, id}) => ({name, size, type, ...(fileId(id) && {id})}));
  return {format, version:VERSION, savedAt:now.toISOString(), counter, activities:activityRows,
    requests:requests.map(row => ({...row, files:metadata(row.files),
      jobs:row.jobs.map(job => {
        const qty = job.details?.qty;
        if (!record(qty)) return job;
        const entries = Object.entries(qty).filter(([size, value]) => !SIZES.includes(size) || value !== 0);
        return {...job, details:{...job.details, qty:Object.fromEntries(entries)}};
      }),
      thread:row.thread.map(message => ({...message, files:metadata(message.files)}))})),
  };
}

// Keep request-scoped links in the same store as the bytes so Reset clears
// both. Load can find a link even when that request is absent from the demo.
const localKey = (row, id) => JSON.stringify([row.id, row.submittedAt, id]);
const requestFiles = row => [row.files, ...row.thread.map(message => message.files)].flatMap(files => files || []);
const matchesFile = (blob, file) => blob?.name === file.name && blob.size === file.size && blob.type === file.type;

async function rememberLocalFiles(requests) {
  for (const row of requests) {
    for (const file of requestFiles(row)) {
      if (file.id && matchesFile(await readFileBytes(file.id), file)) {
        await writeFileBytes(localKey(row, file.id), file.id);
      }
    }
  }
}

async function restoreLocalFiles(requests) {
  let missing = false;
  for (const row of requests) {
    for (const file of requestFiles(row)) {
      const id = file.id;
      if (id && await readFileBytes(localKey(row, id)) === id && matchesFile(await readFileBytes(id), file)) continue;
      delete file.id;
      missing = true;
    }
  }
  return missing;
}

function saveWork(from) {
  return store.withDataLock(() => saveTrial(from));
}

function saveTrial(from) {
  store.syncLatest();
  const now = new Date();
  const data = trialCopy(store.requests(), activities(), store.nextCounter(), now);
  const name = 'marketing-demo-' + ymd(now) + '.json';
  const invalid = [];
  for (const row of data.requests) for (const job of row.jobs) {
    const qty = job.details?.qty;
    if (record(qty)) for (const size of SIZES) {
      if (Object.hasOwn(qty, size) && !validQuantity(qty[size])) invalid.push({qty, size});
    }
  }
  if (invalid.length) {
    confirmSheet('Print quantities must be from 1 to 5,000. Save a separate copy with those quantities left blank?',
      'Save with blanks', () => {
        for (const {qty, size} of invalid) delete qty[size];
        return downloadTrial(data, name);
      }, from);
    return;
  }
  return downloadTrial(data, name);
}

async function downloadTrial(data, name) {
  const bytes = JSON.stringify(data);
  const size = new Blob([bytes]).size;
  if (size > MAX_TRIAL_BYTES) {
    toast('This saved copy is too big to load back. The limit is 2 MB.');
    return;
  }
  if (!readTrial(name, size, bytes)) {
    toast('This test work could not be saved in a file the demo can load.');
    return;
  }
  await rememberLocalFiles(data.requests);
  download(name, 'application/json', bytes);
}

export function confirmReset(from, reset) {
  const count = addedRequests(store.requests()).length;
  const aside = store.hasUnreadableCopy() ? ' This also deletes the old copy that was kept aside.' : '';
  confirmSheet(`Reset the demo? This clears ${countLabel(count)} you added, edits to sample work and activities, attachments, and feedback saved in this browser. Download any attachments you need before resetting.` + aside,
    'Yes, reset the demo', reset, from,
    h('button', {class:'btn', type:'button', id:'reset-save-first', onclick:() => saveWork(from)}, 'Save a copy first'));
}

const loadProblems = {
  changed: 'The demo changed in another tab. Open the saved file again.',
  full: 'This browser has run out of space to save the copy.',
  blocked: 'This browser could not write to its storage. Check whether browser storage is blocked.',
};

export function trialDataCard(ctx) {
  const status = h('p', {class:'note', role:'status', hidden:true});
  const say = message => { status.textContent = message; status.hidden = false; };
  const button = h('button', {class:'btn', type:'button', id:'trial-load', onclick:() => picker.click()}, 'Load saved work');
  let picked = 0;
  const picker = h('input', {type:'file', accept:'.json,application/json', hidden:true, onchange: async () => {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    const selection = ++picked;
    status.hidden = true;
    let data;
    let problem = refused;
    if (file.size > MAX_TRIAL_BYTES) {
      problem = 'This file is bigger than 2 MB. Nothing was changed.';
    } else if (/\.json$/i.test(file.name)) {
      try {
        const source = new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer());
        data = readTrial(file.name, file.size, source);
      } catch { /* Unreadable file. */ }
    }
    if (!button.isConnected || selection !== picked) return;
    if (!data) return say(problem);
    const {requests, activities:rows, counter, version} = data;
    const count = addedRequests(requests).length;
    const localRequests = store.requests();
    const missing = await restoreLocalFiles(requests);
    if (!button.isConnected || selection !== picked) return;
    const note = missing ? ' Some attached files are missing. Saved copies keep only their names.' : '';
    confirmSheet(`Load the copy saved ${fmtStamp(data.savedAt)} with ${countLabel(count)} you added? This replaces the requests and activities in this browser.` + note,
      'Yes, load saved work', async () => {
        const problem = await store.replaceTrial({requests, activities:rows, counter, version}, localRequests);
        if (problem) return say(loadProblems[problem] + ' Nothing was changed.');
        toast('Saved test work loaded.');
        ctx.refresh();
      }, button);
  }});
  return h('section', {class:'surface stack'},
    h('h2', null, 'Your test work'),
    h('p', null, 'Requests you added in this browser: ', h('strong', {id:'trial-count'}, addedRequests(store.requests()).length)),
    h('p', null, 'Keep a copy of your requests and activities as a file. You can load it back into this demo. Saved copies keep only the names of attached files.'),
    h('div', {class:'row wrap'},
      h('button', {class:'btn', type:'button', id:'trial-save', onclick:event => saveWork(event.currentTarget)}, 'Save my test work'),
      button, picker,
      h('button', {class:'btn', type:'button', id:'reset-demo', 'data-test':'reset-demo', onclick:event => ctx.resetDemo(event.currentTarget)}, 'Reset demo data')),
    status);
}
