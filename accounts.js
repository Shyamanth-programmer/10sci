/* Science X Account Manager — device profiles + optional Supabase cloud syncing.
   No CDN or authentication library needed. Cloud uses Supabase Auth & REST endpoints.
   Students' passwords never enter the site's local progress storage.
*/
(()=>{
'use strict';
const CONFIG = window.SCIENCE_X_CLOUD_CONFIG || {};
const ROOT=String(CONFIG.supabaseUrl||'').replace(/\/+$/,'');
const PUBLIC_KEY=String(CONFIG.publishableKey||CONFIG.anonKey||'');
const CLOUD_READY=/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(ROOT) && PUBLIC_KEY.length > 12;
const K={profiles:'sx_profiles_v3',active:'sx_active_v3',session:'sx_session_v3',lastDevice:'sx_last_device_v3',legacy:'scienceX_illustrated_progress'};
const cacheKey=id=>'sx_items_v3_'+id;
const safeJson=(s,f)=>{try{return JSON.parse(s)}catch{return f}};
const read=(k,f)=>safeJson(localStorage.getItem(k)||'null',f)??f;
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const deviceID=()=>typeof crypto?.randomUUID==='function'?crypto.randomUUID():'id-'+Date.now()+'-'+Math.floor(Math.random()*1e8);
const form=(id)=>document.getElementById(id);
let profiles=read(K.profiles,[{id:'device:guest',name:'Guest / This device'}]);
if(!Array.isArray(profiles)||!profiles.length)profiles=[{id:'device:guest',name:'Guest / This device'}];
profiles=profiles.filter(x=>x&&typeof x.id==='string'&&x.id.startsWith('device:')&&typeof x.name==='string').slice(0,50);
if(!profiles.find(p=>p.id==='device:guest'))profiles.unshift({id:'device:guest',name:'Guest / This device'});
write(K.profiles,profiles);
let device=read(K.lastDevice,'device:guest');if(!profiles.some(p=>p.id===device))device='device:guest';
let session=read(K.session,null), identity='';
if(!session?.user_id||!session?.email||!session?.refresh_token)session=null;
let saved=Object.create(null),status='device',syncBusy=false,tokenBusy=null,dirtyTimer=null,backgroundTimer=null,activeTab='device',authMode='signin',message='',onChange=()=>{},modalOpen=false,recovery=false;
let epoch=0;
const isCloud=()=>identity.startsWith('cloud:');
const online=()=>navigator.onLine!==false;
const entries=()=>Object.entries(saved);
// Each calendar-day entry is independent, so offline/cloud synchronization is conflict-safe.
// Days are based on the student's local device calendar; merely visiting does not count.
const pad2=n=>String(n).padStart(2,'0');
function localDateKey(d=new Date()){return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`}
function dayOrdinal(key){if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return NaN;const [y,m,d]=key.split('-').map(Number);const t=Date.UTC(y,m-1,d),x=new Date(t);return x.getUTCFullYear()===y&&x.getUTCMonth()===m-1&&x.getUTCDate()===d?Math.floor(t/86400000):NaN}
function studyStreak(){
 const today=dayOrdinal(localDateKey());const days=[...new Set(entries().filter(([k,v])=>k.startsWith('activity:')&&v?.value===true).map(([k])=>dayOrdinal(k.slice(9))).filter(x=>Number.isFinite(x)&&x<=today))].sort((a,b)=>a-b);
 const set=new Set(days);let best=0,run=0,previous=NaN;
 for(const day of days){run=day===previous+1?run+1:1;best=Math.max(best,run);previous=day}
 let start=set.has(today)?today:today-1, current=0;
 while(set.has(start)){current++;start--}
 const week=Array.from({length:7},(_,i)=>{const n=today-6+i;const iso=new Date(n*86400000).toISOString().slice(0,10);return {date:iso,label:['S','M','T','W','T','F','S'][new Date(n*86400000).getUTCDay()],studied:set.has(n),today:n===today}});
 return {current,best,totalDays:days.length,studiedToday:set.has(today),week,lastActive:days.length?new Date(days.at(-1)*86400000).toISOString().slice(0,10):null};
}
function loadItems(id){const obj=read(cacheKey(id),{});return obj&&typeof obj==='object'&&!Array.isArray(obj)?obj:Object.create(null)}
function persist(){write(cacheKey(identity),saved)}
function loadIdentity(id){identity=id;saved=loadItems(id);epoch++;emit(true)}
function label(){return isCloud()?(session?.email||'Cloud student'):(profiles.find(p=>p.id===identity)?.name||'Device student')}
function studentState(){const lessons={},quizzes={},best={};for(const [k,v] of entries()){
 if(!v||!Object.prototype.hasOwnProperty.call(v,'value'))continue;
 if(k.startsWith('lesson:'))lessons[k.slice(7)]=Boolean(v.value);
 if(k.startsWith('quiz:')){const r=k.slice(5);const n=r.lastIndexOf(':');const c=r.slice(0,n),i=r.slice(n+1);if(n>=0 && Number.isInteger(Number(i)) && v.value!==null) (quizzes[c]??={})[i]=v.value}
 if(k.startsWith('best:'))best[k.slice(5)]=v.value;
 }return {lessons,quizzes,best,streak:studyStreak(),identity,kind:isCloud()?'cloud':'device',label:label(),resume:saved['resume']?.value||'#home'};}
function emit(rerender=false){onChange(studentState(),rerender);updateHeader()}
function upsertLocal(key,value,{study=false}={}){if(typeof key!=='string'||key.length>180)return;const now=Date.now();saved[key]={value,dirty:isCloud(),changed:now};if(study){saved['activity:'+localDateKey()]={value:true,dirty:isCloud(),changed:now}}persist();emit();if(isCloud())scheduleSync()}
function updateHeader(){const b=form('accountBtn'),s=form('syncPill');if(b){b.textContent=(isCloud()?'☁ ':'◉ ')+label();b.title='Student account and saved progress';}
 if(s){s.textContent=!isCloud()?'● Saved on device':status==='synced'?'● Cloud synced':status==='syncing'?'◌ Syncing':status==='offline'?'● Saved offline':status==='unconfigured'?'● Cloud not connected':'● Saved locally';s.dataset.state=isCloud()?status:'device';}
 const p=form('sidebarAccount');if(p)p.textContent=label();
}
function hideModal(){modalOpen=false;form('accountModal')?.setAttribute('hidden','');document.body.classList.remove('account-lock')}
function showModal(tab){if(tab)activeTab=tab;modalOpen=true;form('accountModal')?.removeAttribute('hidden');document.body.classList.add('account-lock');paintModal()}
function alertMsg(msg){message=msg;const el=form('accountMessage');if(el){el.textContent=message;el.hidden=!message}}
function paintModal(){const root=form('accountPanel');if(!root)return;
 const cloudDesc=CLOUD_READY?'Cloud accounts sync your lesson and quiz progress between devices. All changes save locally first.':'Cloud login is not configured yet. The site owner must connect a free Supabase project; offline profiles already work.';
 const cur=isCloud();
 root.innerHTML=`<div class="account-head"><div><div class="account-overline">SCIENCE X · STUDENT PROFILES</div><h2>Save your learning</h2><p>Your notes, lesson checkmarks and quiz answers stay with your account.</p></div><button type="button" class="account-close" data-a="close" aria-label="Close account settings">✕</button></div>
 <div class="account-status"><span class="account-avatar">${cur?'☁':'◉'}</span><span><strong>${esc(label())}</strong><small>${cur?'Online account · accessible offline on this device':'Offline profile · stored on this browser only'}</small></span><span class="account-pill">${esc(cur?(status==='synced'?'Synced':status==='offline'?'Offline':status==='syncing'?'Syncing':'Local save'):'Device save')}</span></div>
 <div class="account-learning-summary">${(()=>{const state=studentState(),chapters=(window.SCIENCE_X_DATA?.chapters||[]).filter(c=>c.ncertNum);const total=chapters.reduce((n,c)=>n+c.topics.length,0),done=chapters.reduce((n,c)=>n+c.topics.filter((_,i)=>state.lessons[c.id+':'+i]).length,0),rate=total?Math.round(done/total*100):0;return `<div class="account-learn-top"><span><b>📘 Textbook progress</b><small>${done} of ${total} lessons · ${rate}% complete</small></span><strong>${rate}%</strong></div><div class="learning-track" role="progressbar" aria-label="NCERT textbook completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${rate}"><span style="width:${rate}%"></span></div><div class="account-streak-line"><span>🔥 ${state.streak.current}-day study streak</span><span>🏆 Best ${state.streak.best} days</span></div>`})()}</div>
 <div class="account-tabs"><button data-a="tab-device" class="${activeTab==='device'?'selected':''}">◉ On this device</button><button data-a="tab-cloud" class="${activeTab==='cloud'?'selected':''}">☁ Online account</button></div>
 <section class="account-content">${activeTab==='device'?`<h3>Local profiles</h3><p>Ideal for studying without internet. Profiles stay separate on this browser; there is no password for device profiles.</p><div class="account-profile-list">${profiles.map(p=>`<div class="account-profile"><span><strong>${esc(p.name)}</strong><small>${p.id===identity?'Currently studying':p.id==='device:guest'?'Default profile':'Saved only here'}</small></span><div class="profile-actions"><button type="button" data-a="choose-device" data-id="${esc(p.id)}" ${p.id===identity?'disabled':''}>${p.id===identity?'Active':'Use'}</button>${p.id!=='device:guest'?`<button type="button" class="danger-text" data-a="remove-device" data-id="${esc(p.id)}">Remove</button>`:''}</div></div>`).join('')}</div>
 <form id="createDeviceForm" class="account-inline"><label for="deviceName">New student name</label><div><input id="deviceName" name="deviceName" placeholder="e.g. Student A" minlength="1" maxlength="36" required><button type="submit">+ Create</button></div></form>`:
 `<h3>${cur?'Your synced account':authMode==='signin'?'Sign in worldwide':authMode==='signup'?'Create a free account':authMode==='reset'?'Reset password':'Set a new password'}</h3><p>${esc(cloudDesc)}</p>${cur?`<div class="account-tips"><p><strong>Cloud user:</strong> ${esc(session.email)}</p><p>Changes are saved to this device immediately and uploaded whenever internet is available.</p><div class="account-inline-actions"><button data-a="sync" ${!CLOUD_READY||syncBusy?'disabled':''}>Sync now</button><button data-a="logout" class="quiet">Sign out</button></div></div>${recovery?`<form id="resetSignedForm" class="account-form"><label for="resetSignedPassword">New password</label><input id="resetSignedPassword" type="password" autocomplete="new-password" minlength="6" required><button type="submit" class="auth-submit">Update password</button></form>`:``}`:
 `<div class="auth-switch">${[['signin','Sign in'],['signup','Create account'],['reset','Forgot password']].map(([m,t])=>`<button data-a="auth-mode" data-mode="${m}" class="${authMode===m?'selected':''}">${t}</button>`).join('')}</div>
 <form id="authForm" class="account-form"><label for="cloudEmail">Email address</label><input id="cloudEmail" name="email" type="email" required autocomplete="email" placeholder="student@example.com"><div class="${authMode==='reset'?'hidden':''}"><label for="cloudPassword">${authMode==='newpass'?'New password':'Password (at least 6 characters)'}</label><input id="cloudPassword" name="password" type="password" ${authMode==='reset'?'':'required'} minlength="6" autocomplete="${authMode==='signup'?'new-password':'current-password'}"></div>${authMode==='signin'||authMode==='signup'?`<label class="account-check"><input type="checkbox" id="importDevice"> Import progress from this device profile into my cloud account</label>`:''}<button type="submit" class="auth-submit" ${!CLOUD_READY||!online()?'disabled':''}>${authMode==='signin'?'Sign in':authMode==='signup'?'Create account':'Send reset email'}</button></form>`}
 ${!CLOUD_READY?'<div class="account-setup-note">Site owner: see <b>SETUP-GITHUB-SUPABASE.md</b> in the ZIP for a one-time cloud connection.</div>':''}`}
 <div class="account-tools"><strong>Back up your progress</strong><p>Export a JSON backup, or import a saved backup into the currently selected profile.</p><div class="account-inline-actions"><button type="button" data-a="export">↓ Export backup</button><button type="button" data-a="import">↑ Import backup</button><input id="accountImportInput" type="file" accept=".json,application/json" hidden></div><small>Importing adds/overwrites matching progress items for the current profile.</small></div></section><div class="account-message" id="accountMessage" role="status" ${message?'':'hidden'}>${esc(message)}</div>`;
}
async function api(path,{method='GET',body,auth=false,extraHeaders={}}={}){if(!CLOUD_READY)throw Error('Cloud sync has not been configured by the website owner.');if(!online())throw Error('Offline: saved locally and will sync after reconnecting.');
 let jwt='';if(auth){await ensureToken();jwt=session?.access_token||'';if(!jwt)throw Error('Please sign in again to sync.')}
 const resp=await fetch(ROOT+path,{method,headers:{'apikey':PUBLIC_KEY,'Content-Type':'application/json',...(jwt?{'Authorization':'Bearer '+jwt}:{}),...extraHeaders},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const t=await resp.text();const val=t? (safeJson(t,{message:t})):null;
 if(!resp.ok){const err=Error(val?.msg||val?.error_description||val?.message||val?.error||('Cloud request failed (HTTP '+resp.status+')'));err.status=resp.status;throw err}return val;
}
async function ensureToken(){if(!session?.refresh_token)throw Error('Cloud session missing. Please sign in.');if(session.access_token && Number(session.expires_at)>Date.now()+45_000)return session.access_token;
 if(tokenBusy)return tokenBusy;
 tokenBusy=(async()=>{const stored=read(K.session,null);if(stored?.user_id===session.user_id&&stored.expires_at>Date.now()+45_000){session=stored;return session.access_token}
 const oldID=session.user_id;
 const res=await api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token}});
 session={user_id:oldID,email:session.email,access_token:res.access_token,refresh_token:res.refresh_token,expires_at:Date.now()+res.expires_in*1000};write(K.session,session);return session.access_token})().finally(()=>{tokenBusy=null});return tokenBusy;
}
function installSession(resp,verifiedUser){const u=verifiedUser||resp.user;if(!u?.id||!u?.email||!resp.access_token||!resp.refresh_token)throw Error('The authentication response did not contain a valid session.');
 session={user_id:u.id,email:u.email,access_token:resp.access_token,refresh_token:resp.refresh_token,expires_at:Date.now()+(Number(resp.expires_in)||3600)*1000};write(K.session,session);loadIdentity('cloud:'+u.id);status='pending';updateHeader();}
async function login(email,password,mode,importDevice){const oldId=identity;const oldItems=loadItems(oldId);
 const result=mode==='signup'?await api('/auth/v1/signup?redirect_to='+encodeURIComponent(siteUrl()),{method:'POST',body:{email,password}}):await api('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
 if(!result?.access_token){alertMsg('Check your email for the confirmation link, then come back and sign in.');return}
 installSession(result);
 if(importDevice){for(const [key,item] of Object.entries(oldItems)){if(key==='resume'||!item||!('value' in item))continue;saved[key]={value:item.value,dirty:true,changed:Date.now()}}persist();emit()}
 message='Signed in. Your lessons are saved locally and will sync to the cloud.';paintModal();await syncNow();
}
function siteUrl(){return location.href.split('#')[0].split('?')[0]}
async function recover(email){await api('/auth/v1/recover?redirect_to='+encodeURIComponent(siteUrl()),{method:'POST',body:{email}});alertMsg('If this account exists, a password reset email will arrive.');}
async function changePassword(password){await api('/auth/v1/user',{method:'PUT',auth:true,body:{password}});recovery=false;authMode='signin';alertMsg('Password updated. Your current device remains signed in.');}
async function logout(){const prev=session;session=null;write(K.session,null);status='device';loadIdentity(device);activeTab='device';message='Signed out. The cloud account will require sign-in again.';paintModal();if(prev?.access_token&&online()&&CLOUD_READY){try{await fetch(ROOT+'/auth/v1/logout',{method:'POST',headers:{'apikey':PUBLIC_KEY,Authorization:'Bearer '+prev.access_token}})}catch{}}}
async function useDevice(id){if(!profiles.some(p=>p.id===id))return; if(isCloud())await logout();device=id;write(K.lastDevice,device);loadIdentity(id);message='Switched to '+label()+'.';paintModal()}
async function createDevice(name){if(isCloud())await logout();const clean=name.trim().slice(0,36);if(!clean)throw Error('Enter a student name.');if(profiles.length>=50)throw Error('This device already has 50 profiles.');let id='device:'+deviceID();profiles.push({id,name:clean});write(K.profiles,profiles);device=id;write(K.lastDevice,id);loadIdentity(id);message='New offline profile created.';paintModal()}
function removeDevice(id){if(id==='device:guest')return;const p=profiles.find(p=>p.id===id);if(!p||!confirm('Permanently delete the local profile and progress for "'+p.name+'"?'))return;
 profiles=profiles.filter(p=>p.id!==id);write(K.profiles,profiles);localStorage.removeItem(cacheKey(id));if(identity===id){device='device:guest';write(K.lastDevice,device);loadIdentity(device)}message='Local profile removed.';paintModal();}
function scheduleSync(){if(dirtyTimer)clearTimeout(dirtyTimer);dirtyTimer=setTimeout(()=>syncNow(),1200)}
async function syncNow(){if(!isCloud()||!session||syncBusy||!CLOUD_READY)return;if(!online()){status='offline';updateHeader();return}
 const identityAtStart=identity,epochAtStart=epoch;syncBusy=true;status='syncing';updateHeader();
 try{
   const remote=await api('/rest/v1/science_x_progress?select=item_key,value&user_id=eq.'+encodeURIComponent(session.user_id)+'&limit=5000',{auth:true});
   if(identity!==identityAtStart||epoch!==epochAtStart)return;
   // Server is authoritative for clean keys; unsent offline local edits win for their own keys.
   for(const [key,val] of Object.entries(saved)){if(!val?.dirty)delete saved[key]}
   for(const r of (Array.isArray(remote)?remote:[]))if(typeof r.item_key==='string'&&!saved[r.item_key]?.dirty){saved[r.item_key]={value:r.value,dirty:false,changed:Date.now()}}
   persist();emit(true);
   const batch=entries().filter(([,v])=>v?.dirty).slice(0,500);
   if(batch.length){const payload=batch.map(([k,v])=>({user_id:session.user_id,item_key:k,value:v.value}));
    await api('/rest/v1/science_x_progress?on_conflict=user_id,item_key',{method:'POST',auth:true,body:payload,extraHeaders:{Prefer:'resolution=merge-duplicates,return=minimal'}});
    if(identity!==identityAtStart||epoch!==epochAtStart)return;
    for(const [k,v] of batch)if(saved[k]===v || (saved[k]?.changed===v.changed&&saved[k]?.dirty))saved[k].dirty=false;
    persist();
    if(entries().some(([,v])=>v?.dirty))scheduleSync();
   }
   status='synced';updateHeader();if(modalOpen){const m=form('accountMessage');if(m&&m.hidden!==false){} const pill=form('syncPill');if(pill)updateHeader();}
 }catch(e){status=online()?'error':'offline';updateHeader();if(modalOpen)alertMsg('Cloud sync unavailable: '+e.message+'. Your changes are still saved locally.');}
 finally{syncBusy=false;updateHeader()}
}
function saveLesson(k,v){upsertLocal('lesson:'+k,Boolean(v),{study:Boolean(v)})}
function saveQuiz(chapter,index,value){upsertLocal('quiz:'+chapter+':'+index,value,{study:true})}
function saveBest(chapter,score,total){const k='best:'+chapter;const existing=saved[k]?.value;if(!existing||Number(existing.score)<Number(score))upsertLocal(k,{score,total,when:new Date().toISOString()})}
function resetQuiz(chapter,count){for(let i=0;i<count;i++){saved['quiz:'+chapter+':'+i]={value:null,dirty:isCloud(),changed:Date.now()+i}}persist();emit();if(isCloud())scheduleSync()}
function saveResume(hash){if(!hash||hash.includes('access_token='))return;const old=saved['resume']?.value;if(old===hash)return;saved['resume']={value:hash,dirty:isCloud(),changed:Date.now()};persist();if(isCloud())scheduleSync()}
function exportBackup(){const obj={format:'science-x-progress-v3',exportedAt:new Date().toISOString(),profile:label(),items:{}};
 for(const [key,val] of entries())if(val&&('value' in val))obj.items[key]=val.value;
 const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='science-x-progress-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);alertMsg('Backup downloaded. Keep it somewhere safe.');}
async function importBackup(file){if(!file||file.size>2_000_000)throw Error('Select a JSON backup under 2 MB.');const obj=JSON.parse(await file.text());if(obj.format!=='science-x-progress-v3'||!obj.items||typeof obj.items!=='object'||Array.isArray(obj.items))throw Error('This is not a Science X progress backup.');
 let count=0;for(const [k,v] of Object.entries(obj.items)){if(!/^(lesson:|quiz:|best:|activity:|resume$)/.test(k)||k.length>180)continue;if(count++>=2500)break;saved[k]={value:v,dirty:isCloud(),changed:Date.now()+count};}persist();emit();if(isCloud())scheduleSync();alertMsg('Imported '+count+' progress entries.');}
async function handleAuthCallback(){const hash=location.hash;if(!hash.startsWith('#access_token='))return;
 const frag=new URLSearchParams(hash.slice(1));const access_token=frag.get('access_token'),refresh_token=frag.get('refresh_token');
 history.replaceState(null,'',location.pathname+location.search+'#home');if(!CLOUD_READY||!access_token||!refresh_token)return;
 try{const u=await fetch(ROOT+'/auth/v1/user',{headers:{'apikey':PUBLIC_KEY,'Authorization':'Bearer '+access_token}}).then(r=>r.json());if(!u?.id||!u?.email)throw Error('Could not verify your account');
 installSession({access_token,refresh_token,expires_in:Number(frag.get('expires_in')||3600)},u);
 if(frag.get('type')==='recovery'){recovery=true;authMode='newpass';activeTab='cloud';message='Create a new password for your account.';showModal('cloud')}
 await syncNow();
 }catch(e){message='Could not complete email sign-in: '+e.message;showModal('cloud')}
}
function initLegacy(){if(localStorage.getItem(cacheKey('device:guest'))!==null)return;const old=read(K.legacy,{});if(!old||typeof old!=='object')return;const items={};for(const [k,v] of Object.entries(old))if(v&&/^[-\w]+:\d+$/.test(k))items['lesson:'+k]={value:true,dirty:false,changed:Date.now()};if(Object.keys(items).length)write(cacheKey('device:guest'),items)}
function start({onState}={}){onChange=typeof onState==='function'?onState:()=>{};initLegacy();
 const s=session;const startID=s&&CLOUD_READY?'cloud:'+s.user_id:device;loadIdentity(startID);if(s&&CLOUD_READY){status='pending';syncNow()}else if(s&&!CLOUD_READY){session=null;write(K.session,null);loadIdentity(device)}
 form('accountBtn')?.addEventListener('click',()=>showModal());form('sidebarAccountBtn')?.addEventListener('click',()=>showModal());
 form('accountModal')?.addEventListener('click',e=>{if(e.target.id==='accountShade')hideModal();const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
 if(a==='close')hideModal();if(a==='tab-device'){activeTab='device';message='';paintModal()}if(a==='tab-cloud'){activeTab='cloud';message='';paintModal()}
 if(a==='auth-mode'){authMode=b.dataset.mode;message='';paintModal()}
 if(a==='choose-device')useDevice(b.dataset.id);
 if(a==='remove-device')removeDevice(b.dataset.id);
 if(a==='logout')logout();if(a==='sync')syncNow();
 if(a==='export')exportBackup();if(a==='import')form('accountImportInput')?.click();
 });
 form('accountModal')?.addEventListener('submit',async e=>{if(e.target.id==='createDeviceForm'){e.preventDefault();try{await createDevice(form('deviceName').value)}catch(err){alertMsg(err.message)}}
 if(e.target.id==='resetSignedForm'){e.preventDefault();try{await changePassword(form('resetSignedPassword').value);message='Password changed successfully.';paintModal()}catch(err){alertMsg(err.message)}}
 if(e.target.id==='authForm'){e.preventDefault();const email=form('cloudEmail')?.value?.trim(),password=form('cloudPassword')?.value||'',importDevice=!!form('importDevice')?.checked;
 if(!CLOUD_READY){alertMsg('Site owner must configure Supabase first.');return}
 const btn=e.target.querySelector('[type="submit"]');if(btn)btn.disabled=true;message='';try{
 if(authMode==='reset')await recover(email);
 else if(authMode==='newpass')await changePassword(password);
 else await login(email,password,authMode,importDevice);
 }catch(err){alertMsg(err.message)}finally{if(btn&&btn.isConnected)btn.disabled=false}
 }});
 form('accountModal')?.addEventListener('change',async e=>{if(e.target.id==='accountImportInput'){try{await importBackup(e.target.files?.[0])}catch(err){alertMsg('Import failed: '+err.message)}}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modalOpen)hideModal()});
 window.addEventListener('online',()=>{if(isCloud())syncNow()});window.addEventListener('offline',()=>{if(isCloud()){status='offline';updateHeader()}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&isCloud()&&online())syncNow()});
 window.addEventListener('storage',e=>{if(e.key===K.session){const next=read(K.session,null);if(!next&&session){session=null;loadIdentity(device)}else if(next?.user_id===session?.user_id)session=next}});
 if(CLOUD_READY)handleAuthCallback();
 backgroundTimer=setInterval(()=>{if(isCloud()&&online())syncNow()},65_000);
 updateHeader();}
window.ScienceXAccounts={start,open:showModal,getState:studentState,saveLesson,saveQuiz,saveBest,resetQuiz,saveResume,syncNow,getResume:()=>saved['resume']?.value||'#home',isCloud,cloudReady:CLOUD_READY};
})();
