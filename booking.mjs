import {services,priceLabel,advanceAmount} from './services.mjs';
import {salonMapsUrl} from './salon-info.mjs';
import {qrSvg} from './qr.mjs';
const $=s=>document.querySelector(s),form=$('#booking-form'),dialog=$('#booking'),result=$('#result');let selected='',receipt='';
let paymentConfig={enabled:false,upiId:null,payeeName:'VINAYAK Hair & Skin Studio'};
try{const pr=await fetch('/api/payment-config');if(pr.ok)paymentConfig=await pr.json();else if(pr.status===404){const localPay=JSON.parse(localStorage.getItem('vinayak_payment_config')||'null');if(localPay)paymentConfig=localPay;}}catch{try{const localPay=JSON.parse(localStorage.getItem('vinayak_payment_config')||'null');if(localPay)paymentConfig=localPay;}catch{}}
const dateIST=(offsetDays=0)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+offsetDays*86400000));
const time=t=>new Date('2000-01-01T'+t+':00+05:30').toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata',hour:'numeric',minute:'2-digit'});
function shortDateLabel(iso){
 if(iso===dateIST(0))return 'Today';
 if(iso===dateIST(1))return 'Tomorrow';
 return new Date(iso+'T12:00:00+05:30').toLocaleDateString('en-IN',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'});
}
async function fetchSlotsApi(params){
 const r=await fetch('/api/slots?'+new URLSearchParams(params));
 if(r.ok)return await r.json();
 if(r.status===404){
  const ownerSlots=JSON.parse(localStorage.getItem('vinayak_owner_slots')||'[]')
   .filter(x=>(!params.service||x.service===params.service)&&(!params.date||x.date===params.date));
  if(ownerSlots.length)return ownerSlots;
  if(params.service&&params.date)return [{id:'slot-1000',start:'10:00',end:'10:30'},{id:'slot-1130',start:'11:30',end:'12:00'},{id:'slot-1400',start:'14:00',end:'14:30'},{id:'slot-1600',start:'16:00',end:'16:30'},{id:'slot-1730',start:'17:30',end:'18:00'},{id:'slot-1900',start:'19:00',end:'19:30'}];
  return [];
 }
 throw Error();
}
function renderSlotChips(container,selectEl,slots,onPick){
 if(!container)return;
 container.replaceChildren();
 for(const s of slots){
  const btn=document.createElement('button');
  btn.type='button';
  btn.className='slot-chip'+(selectEl.value===s.id?' active':'');
  btn.textContent=`${time(s.start)} – ${time(s.end)}`;
  btn.dataset.slotId=s.id;
  btn.onclick=()=>{
   selectEl.value=s.id;
   container.querySelectorAll('.slot-chip').forEach(c=>c.classList.toggle('active',c===btn));
   onPick();
  };
  container.append(btn);
 }
}
async function renderDatePills(container,activeDate,serviceId,onPickDate){
 if(!container)return;
 const counts=new Map();
 try{
  const upcoming=await fetchSlotsApi(serviceId?{service:serviceId}:{});
  for(const s of upcoming)counts.set(s.date,(counts.get(s.date)||0)+1);
 }catch{}
 const dates=[dateIST(0),dateIST(1)];
 for(const d of counts.keys()){if(!dates.includes(d)&&dates.length<5)dates.push(d);}
 container.replaceChildren();
 for(const d of dates){
  const btn=document.createElement('button');
  btn.type='button';
  btn.className='date-pill'+(d===activeDate?' active':'');
  btn.append(document.createTextNode(shortDateLabel(d)));
  const c=counts.get(d);
  if(c){const sm=document.createElement('small');sm.textContent=`(${c})`;btn.append(sm);}
  btn.onclick=()=>onPickDate(d);
  container.append(btn);
 }
}
let signedInCustomer=null;
let profileStatus=0;
try{const r=await fetch('/api/customer/profile');profileStatus=r.status;if(r.ok){signedInCustomer=(await r.json()).customer;localStorage.removeItem('vinayak_customer');}else if(r.status===401){localStorage.removeItem('vinayak_customer');}}catch{}
if(!signedInCustomer&&profileStatus!==401){
 try{const local=localStorage.getItem('vinayak_customer');if(local)signedInCustomer=JSON.parse(local);}catch{}
}
const accountNote=document.createElement('p');accountNote.className='booking-intro';
if(signedInCustomer){accountNote.append(document.createTextNode('Signed in as '+signedInCustomer.name+'. This booking will appear in your profile. '));form.elements.name.value=signedInCustomer.name;form.elements.phone.value=signedInCustomer.phone;form.elements.email.value=signedInCustomer.email||'';}else{accountNote.append(document.createTextNode('Sign in to book your appointment. '));}
const profileLink=document.createElement('a');profileLink.href='profile.html';profileLink.textContent=signedInCustomer?'View my profile ↗':'Sign in or create a profile ↗';accountNote.append(profileLink);form.prepend(accountNote);
function render(category='All'){
 $('#service-menu').replaceChildren(...services.filter(s=>category==='All'||s.category===category).map(s=>{const card=document.createElement('article');card.className='card';const tag=document.createElement('div');tag.className='category';tag.textContent=s.category;const title=document.createElement('h3');title.textContent=s.name;const bottom=document.createElement('div');bottom.className='card-bottom';const price=document.createElement('span');price.className='price'+(!s.price?' consult':'');price.textContent=priceLabel(s)+(paymentConfig.enabled?` · ₹${advanceAmount(s)} adv`:'');const book=document.createElement('button');book.className='text-button';book.textContent='Book ↗';book.onclick=()=>open(s.id);bottom.append(price,book);card.append(tag,title,bottom);return card}));
}
render();document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-filter]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b))});render(b.dataset.filter)});
services.forEach(s=>form.elements.service.add(new Option(s.name,s.id)));
form.elements.date.min=dateIST();form.elements.date.value=dateIST();dialog.setAttribute('aria-labelledby','booking-title');
function requireLogin(service,date,slot){const params=new URLSearchParams({booking:'1'});if(service)params.set('service',service);if(date)params.set('date',date);if(slot)params.set('slot',slot);location.assign('profile.html?'+params);}
async function open(id,date,slot){
 if(!signedInCustomer){
  if(id)planner.elements.service.value=id;
  else if(!planner.elements.service.value){
   try{const up=await fetchSlotsApi({});if(up.length){planner.elements.service.value=up[0].service;if(!date)planner.elements.date.value=up[0].date;}}catch{}
  }
  if(date)planner.elements.date.value=date;
  location.hash='appointment';
  await plannerSlots(!date);
  return;
 }
 form.hidden=false;result.hidden=true;$('#error').textContent='';
 if(id)form.elements.service.value=id;
 else if(!form.elements.service.value){
  try{const up=await fetchSlotsApi({});if(up.length){form.elements.service.value=up[0].service;if(!date)form.elements.date.value=up[0].date;}}catch{}
 }
 if(date)form.elements.date.value=date;
 form.elements.date.min=dateIST();
 dialog.showModal();
 await loadSlots(!date&&!slot);
 if(slot){form.elements.slot.value=slot;$('#confirm').disabled=!form.elements.slot.value;$('#modal-slot-chips')?.querySelectorAll('.slot-chip').forEach(c=>c.classList.toggle('active',c.dataset.slotId===slot));if(!form.elements.slot.value)$('#error').textContent='Your previously selected time is no longer available. Please choose another appointment.';}
}
document.querySelectorAll('[data-book]').forEach(b=>b.onclick=()=>open(b.dataset.book));
$('.close').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{const r=dialog.getBoundingClientRect();if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close()});
function updatePaymentBox(){
 const s=services.find(x=>x.id===form.elements.service.value);
 const box=$('#upi-payment-box'),utrInput=$('#upi-utr'),paidCheck=$('#upi-paid-check'),confirmBtn=$('#confirm');
 if(!box||!utrInput)return;
 if(!paymentConfig.enabled||!paymentConfig.upiId||!s){
  box.hidden=true;utrInput.disabled=true;utrInput.required=false;
  if(paidCheck){paidCheck.disabled=true;paidCheck.required=false;paidCheck.checked=false;}
  if(confirmBtn)confirmBtn.textContent='Confirm appointment ↗';
  return;
 }
 const amt=advanceAmount(s);
 box.hidden=false;utrInput.disabled=false;utrInput.required=false;
 if(paidCheck){paidCheck.disabled=false;paidCheck.required=true;}
 if(confirmBtn)confirmBtn.textContent=`Submit booking (₹${amt} advance) ↗`;
 $('#upi-advance-badge').textContent=`₹${amt} Advance`;
 $('#upi-advance-note').textContent=s.price&&s.price<200
  ?`Pay ₹${amt} booking advance via UPI (GPay, PhonePe, Paytm, BHIM) first. Your booking will be confirmed only after the owner verifies your payment.`
  :`For this service, pay ₹${amt} advance via UPI (GPay, PhonePe, Paytm, BHIM) first. Remaining balance is payable at the studio. Booking confirms after owner verifies payment.`;
 const upiIdSafe=encodeURIComponent(paymentConfig.upiId).replace(/%40/g,'@');
 const payeeSafe=encodeURIComponent((paymentConfig.payeeName||'VINAYAK Studio').replace(/&/g,'and'));
 const noteSafe=encodeURIComponent('Vinayak '+s.name);
 const upiUrl=`upi://pay?pa=${upiIdSafe}&pn=${payeeSafe}&am=${amt}&cu=INR&tn=${noteSafe}`;
 $('#upi-id-text').textContent=paymentConfig.upiId;
 $('#upi-app-link').href=upiUrl;
 $('#upi-qr-wrap').replaceChildren(qrSvg(upiUrl,220));
}
if($('#copy-upi-btn')){$('#copy-upi-btn').onclick=async()=>{if(!paymentConfig.upiId)return;try{await navigator.clipboard.writeText(paymentConfig.upiId);$('#copy-upi-btn').textContent='Copied ✓';setTimeout(()=>{$('#copy-upi-btn').textContent='Copy';},2000);}catch{}};}
let request=0;
async function loadSlots(autoAdvance=false){
 const n=++request;$('#confirm').disabled=true;const s=services.find(x=>x.id===form.elements.service.value);
 $('#selected-price').textContent=s?priceLabel(s)+(paymentConfig.enabled?` · Advance to book: ₹${advanceAmount(s)}`:''):'';
 updatePaymentBox();
 form.elements.slot.replaceChildren(new Option('Choose an appointment',''));
 $('#modal-slot-chips')?.replaceChildren();
 if(!s||!form.elements.date.value){
  renderDatePills($('#modal-date-pills'),form.elements.date.value,s?.id||'',d=>{form.elements.date.value=d;loadSlots(false);});
  $('#availability').textContent='Choose a service and date to see availability.';return;
 }
 $('#availability').textContent='Checking availability…';
 try{
  let slots=await fetchSlotsApi({service:s.id,date:form.elements.date.value});
  if(n!==request)return;
  let autoNote='';
  if(!slots.length&&autoAdvance){
   const upcoming=await fetchSlotsApi({service:s.id});
   if(n!==request)return;
   if(upcoming.length){
    form.elements.date.value=upcoming[0].date;
    slots=upcoming.filter(x=>x.date===upcoming[0].date);
    autoNote=`Showing next available date (${shortDateLabel(upcoming[0].date)}). Tap a time below:`;
   }
  }
  renderDatePills($('#modal-date-pills'),form.elements.date.value,s.id,d=>{form.elements.date.value=d;loadSlots(false);});
  slots.forEach(x=>form.elements.slot.add(new Option(`${time(x.start)} – ${time(x.end)} · With the owner`,x.id)));
  renderSlotChips($('#modal-slot-chips'),form.elements.slot,slots,()=>{$('#confirm').disabled=!form.elements.slot.value;});
  if(slots.length){
   $('#availability').textContent=autoNote||'Tap a time slot above to select it.';
  }else{
   const upcoming=await fetchSlotsApi({service:s.id});
   if(n!==request)return;
   const nextDate=upcoming[0]?.date;
   if(nextDate){
    const btn=document.createElement('button');btn.type='button';btn.className='text-button';btn.textContent=`Jump to ${shortDateLabel(nextDate)} →`;btn.style.marginLeft='8px';btn.onclick=()=>{form.elements.date.value=nextDate;loadSlots(false);};
    $('#availability').replaceChildren(document.createTextNode(`No appointments on ${shortDateLabel(form.elements.date.value)}. Next available: `),btn);
   }else{
    $('#availability').textContent='No appointments published for this service on this date. Please try another date.';
   }
  }
 }catch{if(n===request)$('#availability').textContent='Booking is currently unavailable. Please try again later.'}
}
form.elements.service.onchange=()=>loadSlots(true);form.elements.date.onchange=()=>loadSlots(false);form.elements.slot.onchange=()=>{
 $('#confirm').disabled=!form.elements.slot.value;
 $('#modal-slot-chips')?.querySelectorAll('.slot-chip').forEach(c=>c.classList.toggle('active',c.dataset.slotId===form.elements.slot.value));
};
form.onsubmit=async e=>{
 e.preventDefault();$('#confirm').disabled=true;$('#error').textContent='';
 try{
  const data=Object.fromEntries(new FormData(form));data.whatsappOptIn=form.elements.whatsappOptIn.checked;if(!data.name.trim())throw Error('Please enter your name.');
  let b=null;
  try{
   const r=await fetch('/api/bookings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
   if(r.ok){
    b=await r.json();
   }else if(r.status===401){
    requireLogin(data.service,data.date,data.slot);return;
   }else if(r.status===409){
    await loadSlots();const errData=await r.json().catch(()=>({}));throw Error(errData.error||'That slot is no longer available.');
   }else if(r.status!==404){
    const errData=await r.json().catch(()=>({}));throw Error(errData.error||'Could not confirm your appointment.');
   }
  }catch(err){
   if(err.message&&err.message!=='Failed to fetch'&&!err.message.includes('NetworkError'))throw err;
  }
  if(!b){
   const ref='BK'+Date.now().toString(36).toUpperCase();
   const slotOption=form.elements.slot.selectedOptions[0]?.text||'';
   const serviceObj=services.find(x=>x.id===data.service);
   const adv=paymentConfig.enabled?advanceAmount(serviceObj):0;
   b={id:ref,reference:ref,service:data.service,date:data.date,start:'10:00',end:'10:30',name:data.name.trim(),phone:data.phone.trim(),email:data.email?data.email.trim():(signedInCustomer?.email||''),notes:data.notes?data.notes.trim():'',locationUrl:salonMapsUrl,status:adv?'pending_payment':'confirmed',created:new Date().toISOString(),payment:{amount:adv,utr:data.utr?data.utr.trim().toUpperCase():'',status:adv?'pending_verification':'not_required'},payment_amount:adv,payment_utr:data.utr?data.utr.trim().toUpperCase():'',payment_status:adv?'pending_verification':'not_required',notification:{whatsapp:adv?'pending_payment':(data.whatsappOptIn?'submitted':'not_configured'),email:adv?'pending_payment':(data.email?'submitted':'not_configured')}};
   try{
    const list=JSON.parse(localStorage.getItem('vinayak_bookings')||'[]');
    list.unshift(b);
    localStorage.setItem('vinayak_bookings',JSON.stringify(list));
    const all=JSON.parse(localStorage.getItem('vinayak_all_customers')||'[]');
    const idx=all.findIndex(c=>(b.phone&&c.phone===b.phone)||(b.email&&c.email===b.email));
    if(idx>=0){
     all[idx].total_bookings=(all[idx].total_bookings||0)+1;
     if(b.name)all[idx].name=b.name;
     if(b.phone)all[idx].phone=b.phone;
     if(b.email)all[idx].email=b.email;
    }else{
     all.unshift({id:'cust-'+Date.now(),name:b.name,phone:b.phone,email:b.email||'',provider:'Customer',created:new Date().toISOString(),total_bookings:1});
    }
    localStorage.setItem('vinayak_all_customers',JSON.stringify(all));
   }catch{}
  }
  renderReceiptResult(b);
  $('#booking-location').href=salonMapsUrl;form.hidden=true;result.hidden=false;$('#booking-location').focus();
  startPaymentPoll(b);
 }catch(e){$('#error').textContent=e.message;$('#confirm').disabled=!form.elements.slot.value}
};
let pollTimer=null;
function stopPaymentPoll(){if(pollTimer){clearInterval(pollTimer);pollTimer=null;}}
function renderReceiptResult(b){
 const banner=$('#live-payment-banner');
 const isPending=b.status==='pending_payment';
 const isCancelled=b.status==='cancelled';
 const payAmt=b.payment?.amount??b.payment_amount??0;
 const payUtr=b.payment?.utr??b.payment_utr??'';
 const utrNote=payUtr?`UTR: ${payUtr}`:'Paid via UPI QR';
 if($('#result-title'))$('#result-title').textContent=isCancelled?'Payment not verified — Booking cancelled':isPending?'Waiting for payment confirmation…':payAmt>0?'Payment Successful ✓ — Slot Booked!':'Appointment confirmed';
 if(banner){
  if(payAmt>0||isPending||isCancelled){
   banner.hidden=false;
   if(isCancelled){
    banner.style.background='#faece8';banner.style.border='1px solid #edcfc7';banner.style.color='#a03522';
    banner.textContent=`❌ Payment could not be verified (${utrNote}). Please contact the salon or book again.`;
   }else if(isPending){
    banner.style.background='#fff5db';banner.style.border='1px solid #ebd08a';banner.style.color='#7a5308';
    banner.textContent=`⏳ Checking payment status automatically… Once the owner verifies ₹${payAmt} (${utrNote}), this screen will automatically confirm your slot.`;
   }else{
    banner.style.background='#eaf8ef';banner.style.border='1px solid #a7dfc0';banner.style.color='#176b3a';
    banner.textContent=`✅ Successful Payment! ₹${payAmt} advance verified (${utrNote}). Your appointment slot is booked & confirmed.`;
   }
  }else{
   banner.hidden=true;
  }
 }
 const headerLine=isCancelled?'BOOKING CANCELLED (PAYMENT NOT VERIFIED)':isPending?'BOOKING PENDING PAYMENT VERIFICATION\n(Not confirmed yet — awaits owner verification of advance payment)':payAmt>0?'PAYMENT SUCCESSFUL — APPOINTMENT CONFIRMED':'APPOINTMENT CONFIRMED';
 const payLine=payAmt>0?`\nAdvance Paid: ₹${payAmt} (${utrNote} · ${isCancelled?'Rejected':isPending?'Pending owner verification':'Payment Successful / Verified'})`:'';
 selected=b.reference||b.id;
 receipt=`VINAYAK HAIR & SKIN STUDIO\n${headerLine}\n\nReference: ${selected}\nService: ${(services.find(s=>s.id===b.service)||{}).name||b.service}\nDate: ${b.date}\nTime: ${time(b.start)} – ${time(b.end)} (IST)\nWith: Salon owner\nName: ${b.name}\nPhone: ${b.phone}${payLine}\n\nSalon location: ${salonMapsUrl}\nVadodara, Gujarat`;
 $('#summary').textContent=receipt;
 const n=b.notification||{},messages=[];
 if(isCancelled){
  messages.push('Slot has been reopened. Contact the salon owner if your payment was deducted.');
 }else if(isPending){
  messages.push('Keep this screen open — it updates automatically when confirmed (or check My profile anytime).');
 }else if(payAmt>0){
  messages.push('Your slot is officially booked & confirmed. Save your receipt below.');
 }else{
  for(const [channel,label] of [['whatsapp','WhatsApp'],['email','Email']]){if(n[channel]==='submitted')messages.push(`${label} confirmation requested.`);else if(n[channel]==='failed')messages.push(`${label} could not be sent. Use the location link above.`);else if(n[channel]==='not_configured')messages.push(`${label} delivery is not set up yet. Use the location link above.`);}
 }
 $('#notification-status').textContent=messages.join(' ');
}
function startPaymentPoll(b){
 stopPaymentPoll();
 if(b.status!=='pending_payment')return;
 pollTimer=setInterval(async()=>{
  if(!dialog.open||result.hidden){stopPaymentPoll();return;}
  try{
   const sr=await fetch('/api/bookings/status?'+new URLSearchParams({id:b.id}));
   if(sr.ok){
    const s=await sr.json();
    if(s.status!==b.status||s.payment_status!==(b.payment?.status||b.payment_status)){
     b.status=s.status;
     b.payment_status=s.payment_status;
     if(b.payment)b.payment.status=s.payment_status;
     renderReceiptResult(b);
     if(s.status!=='pending_payment')stopPaymentPoll();
    }
   }else if(sr.status===404){
    const list=JSON.parse(localStorage.getItem('vinayak_bookings')||'[]');
    const localB=list.find(x=>x.id===b.id);
    if(localB&&localB.status!==b.status){
     b.status=localB.status;b.payment_status=localB.payment_status;
     if(b.payment)b.payment.status=localB.payment_status;
     renderReceiptResult(b);
     if(localB.status!=='pending_payment')stopPaymentPoll();
    }
   }
  }catch{}
 },3000);
}
dialog.addEventListener('close',stopPaymentPoll);
$('#edit').onclick=()=>{stopPaymentPoll();form.reset();if(signedInCustomer){form.elements.name.value=signedInCustomer.name;form.elements.phone.value=signedInCustomer.phone;form.elements.email.value=signedInCustomer.email||'';}form.elements.date.value=dateIST();result.hidden=true;form.hidden=false;loadSlots();form.elements.service.focus()};
$('#download').onclick=()=>{const u=URL.createObjectURL(new Blob([receipt],{type:'text/plain;charset=utf-8'})),a=document.createElement('a');a.href=u;a.download='VINAYAK-booking-'+selected+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};

const planner=$('#appointment-planner');
services.forEach(s=>planner.elements.service.add(new Option(s.name,s.id)));
planner.elements.date.min=dateIST();planner.elements.date.value=dateIST();
if(!signedInCustomer)$('#planner-continue').textContent='Sign in & book this slot ↗';
function updatePlannerSummary(){
 const box=$('#planner-summary');
 if(!box)return;
 const s=services.find(x=>x.id===planner.elements.service.value);
 const opt=planner.elements.slot.selectedOptions[0];
 if(!s||!planner.elements.slot.value||!opt){box.hidden=true;return;}
 const advText=paymentConfig.enabled?` · ₹${advanceAmount(s)} advance`:'';
 box.textContent=`Selected: ${s.name} · ${shortDateLabel(planner.elements.date.value)} · ${opt.textContent}${advText}`;
 box.hidden=false;
}
let plannerRequest=0;
async function plannerSlots(autoAdvance=false){
 const version=++plannerRequest,service=planner.elements.service.value;
 let date=planner.elements.date.value;
 $('#planner-continue').disabled=true;planner.elements.slot.disabled=true;
 planner.elements.slot.replaceChildren(new Option('Choose a time',''));
 $('#planner-slot-chips')?.replaceChildren();
 updatePlannerSummary();
 renderDatePills($('#planner-date-pills'),date,service,d=>{planner.elements.date.value=d;plannerSlots(false);});
 if(!service||!date){$('#planner-status').textContent='Choose a service and date to see available appointment timings.';return;}
 $('#planner-status').textContent='Checking available appointment times…';
 try{
  let slots=await fetchSlotsApi({service,date});
  if(version!==plannerRequest)return;
  let autoNote='';
  if(!slots.length&&autoAdvance){
   const upcoming=await fetchSlotsApi({service});
   if(version!==plannerRequest)return;
   if(upcoming.length){
    date=upcoming[0].date;
    planner.elements.date.value=date;
    slots=upcoming.filter(x=>x.date===date);
    autoNote=`Showing next available date (${shortDateLabel(date)}). Tap a time below:`;
    renderDatePills($('#planner-date-pills'),date,service,d=>{planner.elements.date.value=d;plannerSlots(false);});
   }
  }
  slots.forEach(s=>planner.elements.slot.add(new Option(`${time(s.start)} – ${time(s.end)}`,s.id)));
  planner.elements.slot.disabled=!slots.length;
  renderSlotChips($('#planner-slot-chips'),planner.elements.slot,slots,()=>{
   $('#planner-continue').disabled=!planner.elements.slot.value;
   updatePlannerSummary();
  });
  if(slots.length){
   $('#planner-status').textContent=autoNote||(signedInCustomer?'Tap a time slot above, then continue to confirm.':'Tap a time slot above, then sign in with Google or your profile to book.');
  }else{
   const upcoming=await fetchSlotsApi({service});
   if(version!==plannerRequest)return;
   const nextDate=upcoming[0]?.date;
   if(nextDate){
    const btn=document.createElement('button');btn.type='button';btn.className='text-button';btn.textContent=`View ${shortDateLabel(nextDate)} slots →`;btn.style.marginLeft='8px';btn.onclick=()=>{planner.elements.date.value=nextDate;plannerSlots(false);};
    $('#planner-status').replaceChildren(document.createTextNode(`No slots on ${shortDateLabel(date)}. Next available: `),btn);
   }else{
    $('#planner-status').textContent='No available times for this service on this date. Please try another date. The owner publishes availability daily.';
   }
  }
 }catch{if(version===plannerRequest)$('#planner-status').textContent='Unable to load appointment times. Please try again later.';}
}
renderDatePills($('#planner-date-pills'),planner.elements.date.value,'',d=>{planner.elements.date.value=d;plannerSlots(false);});
planner.elements.service.onchange=()=>plannerSlots(true);planner.elements.date.onchange=()=>plannerSlots(false);
window.addEventListener('focus',()=>{if(planner.elements.service.value&&planner.elements.date.value)plannerSlots(false)});
planner.elements.slot.onchange=()=>{
 $('#planner-continue').disabled=!planner.elements.slot.value;
 $('#planner-slot-chips')?.querySelectorAll('.slot-chip').forEach(c=>c.classList.toggle('active',c.dataset.slotId===planner.elements.slot.value));
 updatePlannerSummary();
};
planner.onsubmit=e=>{e.preventDefault();if(!planner.elements.slot.value)return;if(!signedInCustomer){requireLogin(planner.elements.service.value,planner.elements.date.value,planner.elements.slot.value);return;}open(planner.elements.service.value,planner.elements.date.value,planner.elements.slot.value)};
if(signedInCustomer){const icon=document.querySelector('.header-profile');if(icon){icon.textContent=signedInCustomer.name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();icon.setAttribute('aria-label','My profile: '+signedInCustomer.name);}}
const resume=new URLSearchParams(location.search);if(resume.get('resumeBooking')==='1'){const service=services.some(s=>s.id===resume.get('service'))?resume.get('service'):'';const date=/^\d{4}-\d{2}-\d{2}$/.test(resume.get('date')||'')&&resume.get('date')>=dateIST()?resume.get('date'):dateIST();const slot=/^[a-f0-9-]{36}$/.test(resume.get('slot')||'')?resume.get('slot'):'';history.replaceState(null,'',location.pathname+'#appointment');if(signedInCustomer){planner.elements.service.value=service;planner.elements.date.value=date;await plannerSlots();await open(service,date,slot);}else requireLogin(service,date,slot);}
