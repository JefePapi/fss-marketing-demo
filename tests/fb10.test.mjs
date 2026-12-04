import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isMine, merge, requesterReplyEmail, setLaneStatus } from '../js/actions.js';
import { LEAD_DAYS } from '../js/config.js';
import { addDays, submittedLeadTime } from '../js/model.js';
import { finishedAt, isDone, matchesFacility, queueLanes } from '../js/queue.js';
import { buildSeeds } from '../js/seed.js';
import { upgrade } from '../js/store.js';

const now = new Date(2026, 11, 4, 12);
const seeds = () => buildSeeds(now);

test('Done requires finished lanes for the selected team and excludes calendar-only requests', () => {
  const requests = seeds();
  const bowling = requests.find(r => r.event.title === 'Family Bowling Day');
  assert.equal(isDone(queueLanes(bowling, 'all')), false);
  assert.equal(isDone(queueLanes(bowling, 'flash')), true);
  assert.equal(isDone(queueLanes(bowling, 'sponsorship')), true);
  assert.equal(isDone(queueLanes(bowling, 'web')), false);
  assert.equal(isDone([]), false);
  assert.equal(requests.filter(r => isDone(queueLanes(r, 'all'))).length, 7);
});

test('Finish date is tracked per lane and refreshed if reopened', () => {
  const request = seeds()[0];
  const flash = queueLanes(request, 'flash')[0];
  const [print, social] = queueLanes(request, 'design');
  setLaneStatus(flash, 'done', new Date('2026-12-05T12:00Z'));
  setLaneStatus(print, 'declined', now);
  setLaneStatus(social, 'done', new Date('2026-12-06T12:00Z'));
  assert.equal(finishedAt(request, [flash]), '2026-12-05T12:00:00.000Z');
  assert.equal(finishedAt(request, [print, social]), '2026-12-06T12:00:00.000Z');
  setLaneStatus(flash, 'declined', new Date('2026-12-07T12:00Z'));
  assert.equal(finishedAt(request, [flash]), '2026-12-05T12:00:00.000Z');
  setLaneStatus(flash, 'inprogress', now);
  assert.equal(flash.finishedAt, undefined);
  setLaneStatus(flash, 'done', new Date('2026-12-08T12:00Z'));
  assert.equal(finishedAt(request, [flash]), '2026-12-08T12:00:00.000Z');
});

test('Facility filtering uses the stored activity id', () => {
  const bowling = seeds().find(r => r.event.facilityId === 'bowling');
  assert.equal(matchesFacility(bowling, ''), true);
  assert.equal(matchesFacility(bowling, 'bowling'), true);
  assert.equal(matchesFacility(bowling, 'library'), false);
  assert.equal(matchesFacility({event:{facilityId:'sample-extra'}}, 'sample-extra'), true);
});

test('Old requests load without collaborators; merge and staff emails deduplicate helpers', () => {
  const saved = {requests:seeds(), counter:142};
  const { requests } = upgrade(saved, now);
  const [source, target] = requests;
  assert.equal(source.collaborators, undefined);
  assert.equal(isMine(source, source.jobs, 'lena'), false);
  source.collaborators = ['lena', 'taylor'];
  target.collaborators = ['marcus', 'lena'];
  assert.equal(isMine(source, [], 'lena'), true);
  merge(source, target, requests);
  assert.deepEqual(target.collaborators, ['marcus', 'lena', 'taylor']);
  requesterReplyEmail(target);
  const to = target.outbox.at(-1).to;
  assert.equal(new Set(to).size, to.length);
  assert.ok(to.includes('taylor@example.com'));
});

test('Lead time follows the submission day across staff date corrections', () => {
  const sent = '2026-12-04';
  const date = days => addDays(sent, days);
  assert.deepEqual(submittedLeadTime(date(LEAD_DAYS - 1), now.toISOString()),
    {past:false, late:true, sendBy:date(-1), days:LEAD_DAYS - 1});
  assert.equal(submittedLeadTime(date(LEAD_DAYS), now.toISOString()).late, false);
  assert.equal(submittedLeadTime(date(90), now.toISOString()).days, 90);
  assert.equal(submittedLeadTime(date(-1), now.toISOString()).past, true);
});
