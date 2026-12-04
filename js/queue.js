import { openLane } from './actions.js';
import { OUTSIDE } from './config.js';

export const queueLanes = (request, team) => request.jobs.filter(job => team === 'all' || job.team === team);

export const isDone = lanes => lanes.length > 0 && lanes.every(job => !openLane(job));

export const matchesFacility = (request, facilityId) => !facilityId || request.event.facilityId === facilityId ||
  (facilityId === OUTSIDE && request.mergedOutsideOrgs?.length > 0);

export function finishedAt(request, lanes) {
  // Older saves and seeds may only have a request-level completion email or submission time.
  const recorded = (request.outbox || []).findLast(entry => entry.trigger === 'complete');
  return lanes.map(job => job.finishedAt || recorded?.at || request.submittedAt).sort().at(-1);
}
