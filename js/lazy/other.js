import { h,page,field,input,textarea } from '../ui.js';
import { botTrap, jobDetails, printQuestions, validatePrintQuantities } from '../views/request.js';
import { OUTSIDE, ORG_MAX_LENGTH, cleanOrganization } from '../config.js';
import { filePicker, filesPending } from '../files.js';
import { emailOK, received, defaultFlash } from '../actions.js';
import { newJob, qtyText } from '../model.js';
import * as store from '../store.js';
let d = null;
export function otherView(ctx) {
  if(!d) d={kind:'web',name:'',email:'',phone:'',title:'',text:'',url:'',old:'',new:'',website:'',files:[],org:'',sizes:[],qty:{},inHand:''};
  const errors=h('div',{class:'err',role:'status'}), extra=h('div',{class:'stack'});
  const qtyCheck = h('p', {id:'o-qty-check', role:'status', hidden:true});
  const updateQuantity = () => {
    const qty = d.kind === 'print' && qtyText(jobDetails('print', d).qty);
    qtyCheck.hidden = !qty;
    qtyCheck.textContent = qty ? 'How many copies: ' + qty : '';
  };
  const control = (key, label, area = false) => {
    const id = 'o-' + key;
    const change = e => { d[key] = e.target.value; };
    return field(id, label, area ? textarea(id, d[key], change)
      : input(id, 'text', d[key], change, {maxlength: key === 'org' ? ORG_MAX_LENGTH : null}));
  };
  const draw=()=> { extra.replaceChildren(...(d.kind==='web' ? [control('url','Page address'),control('old','Old text',true),control('new','New text',true)] : d.kind==='print' ? [...printQuestions(d, 'o', updateQuantity),control('org','Organization, if outside FSS')] : [])); updateQuantity(); }; draw();
  return page(h('form',{class:'surface stack',onsubmit:e=>e.preventDefault()},
    h('h1',null,"Something that isn't an event"),h('p',{class:'note'},'Demo: use made-up details. Nothing leaves this browser.'),
    Object.entries({web:'A change to the website',flash:'A notice for the Flash magazine',print:'Printing or design with no event'}).map(([k,label])=>h('label',{class:'choice'},h('input',{type:'radio',name:'kind',id:'o-kind-'+k,checked:d.kind===k,onchange:()=>{d.kind=k;draw();}}),label)),
    control('name','Your name'),control('email','Your email'),control('phone','Your phone (optional; leave blank in the demo)'),control('title','Title'),control('text','What do you need?',true),extra,
    filePicker('o-files',d.files),botTrap(d.website,e=>{d.website=e.target.value;}),errors,qtyCheck,
    h('button',{id:'o-send',type:'button',class:'btn primary',onclick:async ev=>{
      if(filesPending()) return;
      if(d.website) { errors.replaceChildren(h('p',{id:'send-refused'},'Something went wrong. Please try again.'));return; }
      if(!d.name.trim() || !emailOK(d.email) || !d.title.trim() || !d.text.trim() || (d.kind==='web' && ['url','old','new'].some(k=>!d[k].trim()))) {errors.textContent='Complete every required field and use an email like name@example.com.';return;}
      if (d.kind === 'print' && !validatePrintQuantities('o')) return;
      const org = d.kind === 'print' ? cleanOrganization(d.org) : '';
      if (org.length > ORG_MAX_LENGTH) {errors.textContent = `Use at most ${ORG_MAX_LENGTH} characters for your organization name.`;return;}
      ev.target.disabled=true;
      const at=new Date().toISOString();
      const details=d.kind==='web' ? {url:d.url,old:d.old,new:d.new} : d.kind==='print' ? jobDetails('print',d) : {flashSection:defaultFlash('')};
      const request={kind:'other',submittedAt:at,requester:{name:d.name,email:d.email,phone:d.phone},cc:[],files:[...d.files],outbox:[],priority:'medium',
        event:{title:d.title,description:d.text,facilityId:org ? OUTSIDE : '',...(org && {org}),section:'',date:'',where:'',cost:''},calendar:{status:'notconfirmed'},
        jobs:[newJob(d.kind,1,details,d.kind==='print' ? d.inHand : '')],thread:[],log:[{at,who:'System',text:'Request received'}]};
      const req=await store.withDataLock(() => store.add(request, ctx.now, received));
      d=null;ctx.go('#/sent/'+req.id);
    }},'Send request')));
}
