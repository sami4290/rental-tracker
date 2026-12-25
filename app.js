"use strict";
const $=i=>document.getElementById(i),un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),S=crypto.subtle;
const db=()=>new Promise((y,n)=>{const r=indexedDB.open('rental',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error)});
const store=async(m,...a)=>{const d=await db();return new Promise((y,n)=>{const r=d.transaction('k','readwrite').objectStore('k')[m](...a);r.onsuccess=()=>y(r.result);r.onerror=()=>n(r.error)})};
const get=async f=>{const r=await fetch(f,{cache:'no-cache'});if(!r.ok)throw Error('offline');return r.json()};
// The code opens key.json; the key inside opens data.json. Neither the code nor the figures are ever sent anywhere.
const unlock=async code=>{
 const j=await get('key.json'),raw=new TextEncoder().encode(code.toUpperCase().replace(/[^A-Z0-9]/g,''));
 const w=await S.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:un(j.salt),iterations:j.n},await S.importKey('raw',raw,'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['decrypt']);
 const p=await S.decrypt({name:'AES-GCM',iv:un(j.iv)},w,un(j.c));
 return S.importKey('pkcs8',p,{name:'RSA-OAEP',hash:'SHA-256'},false,['decrypt']);
};
const open_=async key=>{
 const j=await get('data.json'),k=await S.importKey('raw',await S.decrypt({name:'RSA-OAEP'},key,un(j.k)),'AES-GCM',false,['decrypt']);
 return JSON.parse(new TextDecoder().decode(await S.decrypt({name:'AES-GCM',iv:un(j.iv)},k,un(j.c))));
};
const show=D=>{
$('lock').hidden=true;$('app').hidden=false;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const gbp=n=>(n<0?'\u2212':'')+'£'+Math.abs(n).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
const day=s=>s?new Date(s+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'Not dated';
const rows=(y,k)=>y[k].map(e=>Array.isArray(e)?{r:e}:{r:e.row,u:e.unconfirmed});
const sum=(y,k)=>rows(y,k).reduce((a,e)=>a+Math.round(e.r[2]*100),0)/100;
const name=y=>y.id.replace('-','/');
const kinds=[['all','All'],['rent','Rent'],['mortgage','Mortgage'],['agent','Agent'],['expenses','Expenses']];
let yr=D.years.at(-1).id,kind='all';
try{const s=localStorage.getItem('year');if(D.years.some(y=>y.id===s))yr=s}catch{}
const list=()=>{
 const y=D.years.find(y=>y.id===yr),q=$('q').value.trim().toLowerCase();
 const all=(kind==='all'?['rent','mortgage','agent','expenses']:[kind]).flatMap(k=>rows(y,k).map(e=>({...e,k,
  n:k==='mortgage'?'Mortgage payment':e.r[1],c:k==='rent'?'Rent':k==='mortgage'?'Mortgage':k==='agent'?'Letting agent':e.r[3],x:e.r[4]||''})))
  .filter(e=>!q||[e.n,e.c,e.x,day(e.r[0]),e.r[2].toFixed(2)].join(' ').toLowerCase().includes(q))
  .sort((a,b)=>b.r[0].localeCompare(a.r[0]));
 const t=all.reduce((a,e)=>a+(e.k==='rent'?1:-1)*Math.round(e.r[2]*100),0)/100;
 $('rows').innerHTML=all.length?`<div class="r t"><span>${all.length} payment${all.length>1?'s':''}</span><b>${gbp(kind==='all'?t:Math.abs(t))}</b></div>`+all.map(e=>`<div class="r"><span>${esc(e.n)}</span><b>${e.k==='rent'?'+':'\u2212'}${gbp(e.r[2])}</b><small>${esc(day(e.r[0]))} · ${esc(e.c)}${e.x?' · '+esc(e.x):''} ${e.u?'<em>Unconfirmed</em>':''}</small></div>`).join(''):'<p class="soft">No payments match.</p>';
 $('tabs').innerHTML=kinds.map(([k,l])=>`<button data-k="${k}" aria-pressed="${k===kind}">${l}</button>`).join('');
};
const draw=()=>{
 const y=D.years.find(y=>y.id===yr),rent=sum(y,'rent'),ex=sum(y,'agent')+sum(y,'expenses'),mo=sum(y,'mortgage'),net=Math.round((rent-ex-mo)*100)/100,max=Math.max(rent,ex,mo,1);
 $('years').innerHTML=D.years.map(v=>`<button data-y="${esc(v.id)}" aria-pressed="${v.id===yr}">${esc(name(v))}</button>`).join('');
 $('net').textContent=(net<0?'\u2212':'')+'£'+Math.round(Math.abs(net)).toLocaleString('en-GB');
 $('netl').textContent=(net<0?'Short after expenses and mortgage, ':'Left after expenses and mortgage, ')+name(y)+(y===D.years.at(-1)?' so far':'');
 $('bars').innerHTML=[['Rent in',rent],['Expenses',ex],['Mortgage',mo],['Net cash',net]].map(([l,v],i)=>{
  const p=Math.max(0,v)/max*100,s=`<span${'>'}${l}<b>${gbp(v)}</b></span>`;
  return `<div class="b${i===3?' net':''}"><i style="width:${p}%"></i>${s}<span class="in" aria-hidden="true" style="clip-path:inset(0 ${100-p}% 0 0)">${l}<b>${gbp(v)}</b></span></div>`}).join('');
 const yl=y.yield,ye=$('yield');if(ye)ye.hidden=!yl;
 if(yl&&ye)ye.innerHTML=`<span>Annualised yield on £${esc(yl.borrowing.toLocaleString('en-GB'))} borrowing</span><b>${(yl.rate*100).toFixed(1).replace('-','\u2212')}%</b><small>Full-year rent less expenses, before mortgage payments</small>`;
const yn=$('ynet'),nt=yl?.net;if(yn)yn.hidden=typeof nt!=='number';
if(yn&&typeof nt==='number')yn.innerHTML=`<span>Annualised yield net of mortgage payments</span><b>${(nt*100).toFixed(1).replace('-','\u2212')}%</b><small>After mortgage payments, full-year basis. One-off costs counted once.${yl.left?' '+yl.left+' months projected at the latest rent and mortgage.':''}</small>`;
 const c={};rows(y,'agent').forEach(e=>{const k=/rent protection/i.test(e.r[1])?'Insurance':'Management fees';c[k]=(c[k]||0)+e.r[2]});
 rows(y,'expenses').forEach(e=>c[e.r[3]]=(c[e.r[3]]||0)+e.r[2]);
 const cs=Object.entries(c).sort((a,b)=>b[1]-a[1]);
 $('cats').innerHTML=cs.map(([k,v])=>`<div class="c"><span>${esc(k)}</span><b>${gbp(v)}</b><u style="width:${v/cs[0][1]*100}%"></u></div>`).join('');
 $('days').innerHTML=y.days.length?y.days.map(([a,b])=>`<div class="r"><span>${day(a)} to ${day(b)}</span><b>${Math.round((new Date(b)-new Date(a))/864e5)} days</b></div>`).join(''):'<p class="soft">No arrival or departure dates recorded.</p>';
 list();
};
$('upd').textContent='Updated '+day(D.updated);
$('notes').innerHTML=D.notes.map(n=>`<div class="r"><span>${esc(n[1])}</span><small>${esc(n[0])} · ${esc(n[2])}</small></div>`).join('')||'<p class="soft">Nothing open.</p>';
$('years').onclick=e=>{const b=e.target.closest('button');if(b){yr=b.dataset.y;try{localStorage.setItem('year',yr)}catch{}draw()}};
$('tabs').onclick=e=>{const b=e.target.closest('button');if(b){kind=b.dataset.k;list()}};
$('q').oninput=list;
draw();
};
const ask=m=>{$('app').hidden=true;$('lock').hidden=false;$('msg').textContent=m||''};
$('lock').onsubmit=async e=>{e.preventDefault();$('msg').textContent='Unlocking\u2026';
 let k;try{k=await unlock($('code').value)}catch(x){return ask(x.message==='offline'?'Connect to the internet and try again.':'That code is not right.')}
 $('code').value='';try{await store('put',k,'key')}catch{}
 navigator.storage?.persist?.();
 try{show(await open_(k))}catch{ask('Could not load your figures. Try again.')}};
$('out').onclick=async()=>{try{await store('clear')}catch{}location.reload()};
(async()=>{let k;try{k=await store('get','key')}catch{}
 if(!k)return ask();
 try{show(await open_(k))}catch{ask('Could not open your figures. Enter your code again.')}})();
navigator.serviceWorker?.register('sw.js');
