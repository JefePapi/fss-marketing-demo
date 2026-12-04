import { OUTSIDE, OUTSIDE_SECTION } from '../config.js';
import { addDays, ymd, newJob } from '../model.js';
import { received, requesterEmail, setLaneStatus } from '../actions.js';
import * as store from '../store.js';
import { h, toast } from '../ui.js';

export function practiceRequests(now) {
  const at = now.toISOString();
  const day = addDays(ymd(now), 14);
  const samples = [
    ['Sample Scouts open day', 'event', 'Sample Scouts', 'print'],
    ['Sample Scouts poster order', 'other', 'Sample Scouts', 'print'],
    ['Sample art show', 'event', '', 'print'],
    ['Sample art show duplicate', 'event', '', 'print'],
    ['Sample reading display', 'event', '', 'flash'],
  ];
  return samples.map(([title, kind, org, service], i) => {
    const done = i === samples.length - 1;
    const job = newJob(service, 1, service === 'flash' ? {flashSection:'Library'} : {});
    const req = {
      practice:true, kind, submittedAt:at, priority:'medium', cc:[], files:[], outbox:[],
      requester:{name:'Sample Tester', email:'sample.tester@example.com'},
      event:{title:title + ' (practice)', description:'A sample request for trying the demo.',
        facilityId:org ? OUTSIDE : 'library', section:org ? OUTSIDE_SECTION : 'FSDL',
        ...(org && {org}), date:kind === 'event' ? day : '', where:kind === 'event' ? 'Sample hall' : '', cost:'',
        allDay:true, joint:false, signup:false, afConnect:'no'},
      calendar:{status:done ? 'good' : 'notconfirmed'},
      jobs:[job], thread:[], log:[{at, who:'System', text:'Request received'}],
    };
    if (done) {
      job.owner = 'priya';
      setLaneStatus(job, 'done', now);
      req.collaborators = ['maya'];
      req.thread.push(
        {at, author:'Priya Nair', role:'staff', kind:'reply', jobId:job.id, text:'What time does the display open?'},
        {at, author:req.requester.name, role:'requester', kind:'reply', text:'The display opens at 10.'},
        {at, author:'Priya Nair', role:'staff', kind:'reply', jobId:job.id, text:'The listing is ready.'});
      req.log.push(...['Flash part taken', 'Question sent', 'Requester replied', 'Added Maya Chen as a collaborator',
        'Flash part marked Done', 'Calendar confirmed'].map(text => ({at, who:'Priya Nair', text})));
    }
    return req;
  });
}

export function practiceButton(ctx) {
  const added = store.requests().some(req => req.practice);
  return h('button', {class:'btn', type:'button', id:'practice-add', disabled:added, onclick:async event => {
    event.currentTarget.disabled = true;
    const added = await store.withDataLock(() => {
      store.syncLatest();
      if (store.requests().some(req => req.practice)) return;
      return store.addMany(practiceRequests(ctx.now), ctx.now, saved => {
        received(saved);
        if (saved.jobs[0].status === 'done') requesterEmail(saved, 'complete');
      }, true);
    });
    if (added === null) toast('Practice requests could not be saved in this browser.');
    ctx.refresh();
  }}, added ? 'Added' : 'Add practice requests');
}
