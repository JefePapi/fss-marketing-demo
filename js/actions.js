import { STAFF, isOutside } from './config.js';
import { teamsOf } from './model.js';
export const openLane = j => !['done','declined'].includes(j.status);
export function setLaneStatus(job, status, now = new Date()) {
  const wasOpen = openLane(job);
  job.status = status;
  if (openLane(job)) delete job.finishedAt;
  else if (wasOpen) job.finishedAt = now.toISOString();
}
export const ccList = text => text.split(',').map(x => x.trim()).filter(Boolean);
export const emailOK = text => /^\S+@\S+\.\S+$/.test(text);
export const ccError = text => { const a = ccList(text); return a.length > 5 ? 'Use at most 5 email addresses.' : a.some(x => !emailOK(x)) ? 'Use emails like name@example.com, separated by commas.' : ''; };
export const matchesEmail = (r,email) => [r.requester.email,...r.cc || []].some(x => x.toLowerCase() === email.trim().toLowerCase());
export function history(r, text, who = 'System', calendarChange = false) {
  const at = new Date().toISOString();
  r.log.push({at, who, text});
  if (calendarChange && r.kind !== 'other') r.calendarUpdatedAt = at;
}
const subjects = { received:'We received your request', 'opened-for-you':'Staff opened this request for you', 'staff-reply':'Marketing replied to your request', complete:'Your request is finished', 'new-work':'New work for your team', assigned:'Work assigned to you', 'requester-replied':'The requester replied', reminder:'Reminder about your work', resend:'Copy of your request receipt', withdrawn:'You closed this request' };
const mailMessages = {
  received: 'We saved your request and told the teams below.',
  'opened-for-you': 'Staff opened this request for you and told the teams below.',
  'staff-reply': 'Marketing added a reply to your request.',
  complete: 'Every part of your request is finished.',
  'new-work': 'Your team has a new part to work on.',
  assigned: 'A part of this request was assigned to you.',
  'requester-replied': 'The requester added a message to this request.',
  reminder: 'Marketing sent a reminder about your work on this request.',
  resend: 'Here is another copy of your receipt.',
  withdrawn: 'Your request is closed.',
};
export const mailSubject = trigger => subjects[trigger] || trigger;
export const mailMessage = trigger => mailMessages[trigger];
const requesterTriggers = new Set(['received', 'opened-for-you', 'staff-reply', 'complete', 'resend', 'withdrawn']);
export const isRequesterEmail = entry => requesterTriggers.has(entry.trigger);
export function mailFor(requests, person) {
  return requests.flatMap(request => request.mergedInto ? [] : (request.outbox || [])
    .filter(entry => person ? !isRequesterEmail(entry) && entry.to.includes(person + '@example.com') : isRequesterEmail(entry))
    .map(entry => ({request, entry})));
}
export const mailUnread = (entry, person) => !entry.readBy?.includes(person || 'requester');
export function email(r,trigger,to,cc=[],body='') {
  (r.outbox ||= []).push({at:new Date().toISOString(),to:Array.isArray(to)?to:[to],cc,subject:`${r.id}: ${r.event.title} — ${mailSubject(trigger)}`,trigger,...(body && {body})});
}
export const requesterEmail = (r,trigger,body) => email(r,trigger,r.requester.email,r.cc || [],body);
function staffEmail(r, trigger, recipients) {
  const ids = [...new Set([...recipients, ...(r.collaborators || [])])];
  email(r, trigger, ids.map(id => id + '@example.com'));
}
export const teamEmail = (r,j) => staffEmail(r,'new-work',STAFF.filter(p => p.team === j.team).map(p => p.id));
export const ownerEmail = (r,j,trigger='assigned') => { if(j.owner) staffEmail(r,trigger,[j.owner]); };
export const requesterReplyEmail = r => staffEmail(r,'requester-replied',r.jobs.map(j=>j.owner).filter(Boolean));
export const isMine = (request, lanes, person) =>
  (request.collaborators || []).includes(person) || lanes.some(j => j.owner === person);
export function received(r) {
  requesterEmail(r,r.openedBy ? 'opened-for-you' : 'received');
  r.outbox.at(-1).teams = teamsOf(r);
  r.jobs.forEach(j => teamEmail(r,j));
}
export function autoOwner(requests,job) {
  return STAFF.filter(p => p.team === job.team).map(p => ({id:p.id,count:requests.flatMap(r => r.mergedInto ? [] : r.jobs).filter(j => openLane(j) && j.owner === p.id).length})).sort((a,b) => a.count-b.count)[0]?.id || null;
}
export function resolve(requests,id) {
  let r = requests.find(r => r.id === id); const seen = new Set();
  while(r?.mergedInto && !seen.has(r.id)) { seen.add(r.id); r = requests.find(x => x.id === r.mergedInto); }
  return r;
}
export function merge(source,target,requests) {
  const jobIds = new Map();
  for(const j of source.jobs) {
    let destination=target.jobs.find(x=>x.service===j.service);
    if(!destination) { destination={...j,id:'j'+(Math.max(0,...target.jobs.map(x=>+x.id.slice(1)))+1)};target.jobs.push(destination); }
    jobIds.set(j.id,destination.id);
  }
  target.thread.push(...source.thread.map(t=>({...t,...(t.jobId ? {jobId:jobIds.get(t.jobId)} : {})})));
  target.collaborators = [...new Set([...(target.collaborators || []), ...(source.collaborators || [])])];
  const outsideOrgs = new Set([...(target.mergedOutsideOrgs || []), ...(source.mergedOutsideOrgs || [])]);
  if (source.event?.org && isOutside(source.event)) outsideOrgs.add(source.event.org);
  outsideOrgs.delete(target.event?.org);
  if (outsideOrgs.size || target.mergedOutsideOrgs) target.mergedOutsideOrgs = [...outsideOrgs];
  target.newReply=!!(target.newReply || source.newReply);
  (target.files ||= []).push(...source.files || []); (target.outbox ||= []).push(...source.outbox || []);
  const links = new Set([...(target.related || []),...(source.related || [])]); links.delete(source.id); links.delete(target.id); target.related = [...links];
  for(const r of requests) if(r.related?.includes(source.id)) r.related = [...new Set(r.related.map(id => id === source.id ? target.id : id))].filter(id => id !== r.id);
  target.log.push(...source.log); history(target,'Merged from '+source.id,'System',true); history(source,'Merged into '+target.id,'System',true); source.mergedInto = target.id;
}
export const flashSections = ['Fitness','Community','Arts','Library','Outdoor','Youth','Travel','Around the base'];
export const defaultFlash = id => ({fitness:'Fitness',library:'Library',arts:'Arts',outdoor:'Outdoor',youth:'Youth',itt:'Travel'}[id] || 'Community');
