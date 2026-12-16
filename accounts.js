/* Science X — offline-only student profiles.
   Existing progress keys are retained for backwards compatibility.
   Progress is private to this browser; it is never uploaded.
*/
(()=>{
 'use strict';
 const K={profiles:'sx_profiles_v3',lastDevice:'sx_last_device_v3',legacy:'scienceX_illustrated_progress'};
 const cacheKey=id=>'sx_items_v3_'+id;
 const read=(key,fallback)=>{try{const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw)}catch{return fallback}};
 const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const byId=id=>document.getElementById(id);
 const deviceID=()=>window.crypto?.randomUUID?.()||'id-'+Date.now()+'-'+Math.floor(Math.random()*1e8);
 const pad2=n=>String(n).padStart(2,'0');
 const localDateKey=(date=new Date())=>`${date.getFullYear()}-${pad2(date.getMonth()+1)}-${pad2(date.getDate())}`;
 const dayOrdinal=key=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return NaN;const [y,m,d]=key.split('-').map(Number);const time=Date.UTC(y,m-1,d),check=new Date(time);return check.getUTCFullYear()===y&&check.getUTCMonth()===m-1&&check.getUTCDate()===d?Math.floor(time/86400000):NaN};
 let profiles=read(K.profiles,[]);
 if(!Array.isArray(profiles))profiles=[];
 profiles=profiles.filter(x=>x&&typeof x.id==='string'&&x.id.startsWith('device:')&&typeof x.name==='string').slice(0,50);
 if(!profiles.find(p=>p.id==='device:guest'))profiles.unshift({id:'device:guest',name:'Guest / This device'});
 write(K.profiles,profiles);
 let device=read(K.lastDevice,'device:guest');
 if(!profiles.some(p=>p.id===device))device='device:guest';
 let identity=device,saved={},modalOpen=false,message='',onChange=()=>{};
 const entries=()=>Object.entries(saved);
 function label(){return profiles.find(p=>p.id===identity)?.name||'Device student'}
 function loadItems(id){const v=read(cacheKey(id),{});return v&&typeof v==='object'&&!Array.isArray(v)?v:{}}
 function persist(){write(cacheKey(identity),saved)}
 function studyStreak(){
  const today=dayOrdinal(localDateKey());
  const days=[...new Set(entries().filter(([k,v])=>k.startsWith('activity:')&&v?.value===true).map(([k])=>dayOrdinal(k.slice(9))).filter(x=>Number.isFinite(x)&&x<=today))].sort((a,b)=>a-b);
  const set=new Set(days);let best=0,run=0,prev=NaN;
  for(const day of days){run=day===prev+1?run+1:1;best=Math.max(best,run);prev=day}
  let cursor=set.has(today)?today:today-1,current=0;
  while(set.has(cursor)){current++;cursor--}
  const week=Array.from({length:7},(_,i)=>{const n=today-6+i;return {date:new Date(n*86400000).toISOString().slice(0,10),label:['S','M','T','W','T','F','S'][new Date(n*86400000).getUTCDay()],studied:set.has(n),today:n===today}});
  return {current,best,totalDays:days.length,studiedToday:set.has(today),week,lastActive:days.length?new Date(days[days.length-1]*86400000).toISOString().slice(0,10):null};
 }
 function studentState(){
  const lessons={},quizzes={},best={};
  for(const [key,item] of entries()){
   if(!item||!Object.prototype.hasOwnProperty.call(item,'value'))continue;
   if(key.startsWith('lesson:'))lessons[key.slice(7)]=Boolean(item.value);
   if(key.startsWith('quiz:')){const rest=key.slice(5),split=rest.lastIndexOf(':'),chapter=rest.slice(0,split),num=rest.slice(split+1);if(split>=0&&Number.isInteger(Number(num))&&item.value!==null)(quizzes[chapter]??={})[num]=item.value}
   if(key.startsWith('best:'))best[key.slice(5)]=item.value;
  }
  return {lessons,quizzes,best,streak:studyStreak(),identity,kind:'device',label:label(),resume:saved.resume?.value||'#home'};
 }
 function updateHeader(){
  const button=byId('accountBtn');if(button){button.textContent='◉ '+label();button.title='Local student profile and progress';}
  const pill=byId('syncPill');if(pill){pill.textContent='● Saved in this browser';pill.dataset.state='device';}
  const sidebar=byId('sidebarAccount');if(sidebar)sidebar.textContent=label();
 }
 function emit(rerender=false){onChange(studentState(),rerender);updateHeader();if(modalOpen)paintModal();}
 function loadIdentity(id){identity=id;saved=loadItems(id);emit(true)}
 function save(key,value,studied=false){
  saved[key]={value,dirty:false,changed:Date.now()};
  if(studied)saved['activity:'+localDateKey()]={value:true,dirty:false,changed:Date.now()};
  persist();emit();
 }
 function saveLesson(key,value){save('lesson:'+key,Boolean(value),Boolean(value))}
 function saveQuiz(chapter,i,value){save('quiz:'+chapter+':'+i,value,true)}
 function saveBest(chapter,score,total){const key='best:'+chapter;if(!saved[key]?.value||Number(saved[key].value.score)<Number(score))save(key,{score,total,when:new Date().toISOString()})}
 function resetQuiz(chapter,count){for(let i=0;i<count;i++)saved['quiz:'+chapter+':'+i]={value:null,dirty:false,changed:Date.now()+i};persist();emit()}
 function saveResume(hash){if(!hash||hash.includes('access_token=')||saved.resume?.value===hash)return;saved.resume={value:hash,dirty:false,changed:Date.now()};persist()}
 function getResume(){return saved.resume?.value||'#home'}
 function progressMarkup(){
  const state=studentState(),chapters=(window.SCIENCE_X_DATA?.chapters||[]).filter(c=>c.ncertNum);
  const total=chapters.reduce((sum,c)=>sum+c.topics.length,0);
  const done=chapters.reduce((sum,c)=>sum+c.topics.filter((_,i)=>state.lessons[c.id+':'+i]).length,0);
  const percent=total?Math.round(done/total*100):0;
  return `<div class="account-learn-top"><span><b>📘 Textbook progress</b><small>${done} of ${total} lessons · ${percent}% complete</small></span><strong>${percent}%</strong></div><div class="learning-track" role="progressbar" aria-label="NCERT textbook completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><span style="width:${percent}%"></span></div><div class="account-streak-line"><span>🔥 ${state.streak.current}-day study streak</span><span>🏆 Best ${state.streak.best} days</span></div>`;
 }
 function paintModal(){
  const root=byId('accountPanel');if(!root)return;
  root.innerHTML=`<div class="account-head"><div><div class="account-overline">SCIENCE X · STUDENT PROFILES</div><h2>Save your learning</h2><p>Each profile saves lessons, quiz results and daily streaks on this browser.</p></div><button type="button" class="account-close" data-a="close" aria-label="Close account settings">✕</button></div>
  <div class="account-status"><span class="account-avatar">◉</span><span><strong>${esc(label())}</strong><small>Local profile · no sign-in required</small></span><span class="account-pill">Saved here</span></div>
  <div class="account-learning-summary">${progressMarkup()}</div>
  <section class="account-content"><h3>Student profiles on this device</h3><p>Each student keeps separate progress, quizzes and streaks. Profiles are not synchronized between browsers or devices.</p>
  <div class="account-profile-list">${profiles.map(p=>`<div class="account-profile"><span><strong>${esc(p.name)}</strong><small>${p.id===identity?'Currently studying':p.id==='device:guest'?'Default profile':'Saved in this browser'}</small></span><div class="profile-actions"><button type="button" data-a="choose-device" data-id="${esc(p.id)}" ${p.id===identity?'disabled':''}>${p.id===identity?'Active':'Use'}</button>${p.id==='device:guest'?'':`<button type="button" class="danger-text" data-a="remove-device" data-id="${esc(p.id)}">Remove</button>`}</div></div>`).join('')}</div>
  <form id="createDeviceForm" class="account-inline"><label for="deviceName">New student name</label><div><input id="deviceName" name="deviceName" placeholder="e.g. Student A" maxlength="36" required><button type="submit">+ Create</button></div></form>
  <div class="account-tools"><strong>Backup and restore progress</strong><p>Save a backup before clearing browser data or changing your phone. Import it to restore progress on another device.</p><div class="account-inline-actions"><button type="button" data-a="export">⬇ Export progress</button><button type="button" data-a="import">⬆ Import backup</button></div><input id="accountImportInput" type="file" accept=".json,application/json" hidden><small>Device-only progress is stored in this browser. Export a backup to transfer it.</small></div>
  </section><p id="accountMessage" class="account-message" ${message?'':'hidden'}>${esc(message)}</p>`;
 }
 function hideModal(){modalOpen=false;byId('accountModal')?.setAttribute('hidden','');document.body.classList.remove('account-lock')}
 function showModal(){modalOpen=true;byId('accountModal')?.removeAttribute('hidden');document.body.classList.add('account-lock');paintModal()}
 function notice(s){message=s;if(modalOpen)paintModal()}
 function switchDevice(id){if(!profiles.some(p=>p.id===id))return;device=id;write(K.lastDevice,id);message='Switched to '+(profiles.find(p=>p.id===id)?.name||'student')+'.';loadIdentity(id)}
 function createDevice(name){const clean=String(name||'').trim().slice(0,36);if(!clean){notice('Please enter a student name.');return}
  if(profiles.length>=50){notice('Maximum 50 local profiles on this device.');return}
  const id='device:'+deviceID();profiles.push({id,name:clean});write(K.profiles,profiles);device=id;write(K.lastDevice,id);message='Profile created.';loadIdentity(id);
 }
 function removeDevice(id){if(id==='device:guest')return;const profile=profiles.find(p=>p.id===id);if(!profile||!confirm('Permanently delete the local profile and progress for "'+profile.name+'"?'))return;
  profiles=profiles.filter(p=>p.id!==id);write(K.profiles,profiles);localStorage.removeItem(cacheKey(id));if(identity===id){device='device:guest';write(K.lastDevice,device);loadIdentity(device)}else paintModal();notice('Local student profile removed.');
 }
 function exportBackup(){
  const record={format:'science-x-progress-v3',exportedAt:new Date().toISOString(),profile:label(),items:{}};
  for(const [k,v] of entries())if(v&&Object.prototype.hasOwnProperty.call(v,'value'))record.items[k]=v.value;
  const blob=new Blob([JSON.stringify(record,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
  link.href=url;link.download='science-x-progress-'+new Date().toISOString().slice(0,10)+'.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);notice('Backup downloaded. Keep it safe.');
 }
 async function importBackup(file){
  if(!file||file.size>2_000_000)throw Error('Choose a JSON backup under 2 MB.');
  const record=JSON.parse(await file.text());if(record.format!=='science-x-progress-v3'||!record.items||typeof record.items!=='object'||Array.isArray(record.items))throw Error('This is not a Science X progress backup.');
  let count=0;for(const [k,v] of Object.entries(record.items)){if(!/^(lesson:|quiz:|best:|activity:|resume$)/.test(k)||k.length>180)continue;if(count>=2500)break;saved[k]={value:v,dirty:false,changed:Date.now()+count};count++}
  persist();emit();notice(`Imported ${count} progress entries.`);
 }
 function initLegacy(){
  if(localStorage.getItem(cacheKey('device:guest'))!==null)return;
  const old=read(K.legacy,{});if(!old||typeof old!=='object')return;
  const items={};for(const [k,v] of Object.entries(old))if(v&&/^[-\w]+:\d+$/.test(k))items['lesson:'+k]={value:true,dirty:false,changed:Date.now()};
  if(Object.keys(items).length)write(cacheKey('device:guest'),items);
 }
 function start({onState}={}){
  onChange=typeof onState==='function'?onState:()=>{};initLegacy();loadIdentity(device);
  byId('accountBtn')?.addEventListener('click',showModal);
  byId('sidebarAccountBtn')?.addEventListener('click',showModal);
  byId('accountModal')?.addEventListener('click',event=>{
   if(event.target.id==='accountShade'){hideModal();return}
   const btn=event.target.closest('[data-a]');if(!btn)return;
   const action=btn.dataset.a;
   if(action==='close')hideModal();
   if(action==='choose-device')switchDevice(btn.dataset.id);
   if(action==='remove-device')removeDevice(btn.dataset.id);
   if(action==='export')exportBackup();
   if(action==='import')byId('accountImportInput')?.click();
  });
  byId('accountModal')?.addEventListener('submit',event=>{
   if(event.target.id==='createDeviceForm'){event.preventDefault();createDevice(byId('deviceName')?.value)}
  });
  byId('accountModal')?.addEventListener('change',async event=>{
   if(event.target.id==='accountImportInput'){try{await importBackup(event.target.files?.[0])}catch(err){notice('Import failed: '+err.message)}}
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&modalOpen)hideModal()});
  window.addEventListener('storage',event=>{if(event.key===cacheKey(identity)){saved=loadItems(identity);emit(true)}});
  updateHeader();
 }
 window.ScienceXAccounts={start,open:showModal,getState:studentState,saveLesson,saveQuiz,saveBest,resetQuiz,saveResume,getResume,kind:'device'};
})();
