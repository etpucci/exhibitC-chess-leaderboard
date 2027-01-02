const ADMIN_PIN='nova2229##';
const OWNERS=['puccithemachine','pucci2quest'];
const BOSS_USER='puccithemachine';
const PLAYERS=['puccithemachine','kidusyz','Robel2705','MATITOCOLD1','nimo_5','RPGamU','abenu082'];
const PTS={1:10,2:7,3:5,4:3,5:2,6:1,7:.5,DNP:0};
const DEF_PTS=Object.assign({},PTS);
function setPts(n){Object.assign(PTS,DEF_PTS);(n.pts||[]).forEach((v,i)=>PTS[i+1]=v)}
const DEC29={date:'2026-12-29',label:'2026-12-29 Nightly',rapidCanceled:true,entries:{
  puccithemachine:{rapid:'DNP',blitz:1,bullet:2,tbGamePts:5,bountyPts:0},
  MATITOCOLD1:{rapid:'DNP',blitz:2,bullet:4,tbGamePts:2.5,bountyPts:0},
  kidusyz:{rapid:'DNP',blitz:3,bullet:3,tbGamePts:2,bountyPts:0},
  nimo_5:{rapid:'DNP',blitz:4,bullet:6,tbGamePts:.5,bountyPts:0},
  RPGamU:{rapid:'DNP',blitz:5,bullet:7,tbGamePts:0,bountyPts:0},
  Robel2705:{rapid:'DNP',blitz:'DNP',bullet:1,tbGamePts:3,bountyPts:0},
  abenu082:{rapid:'DNP',blitz:'DNP',bullet:5,tbGamePts:0,bountyPts:0}
}};
const MIN_DATE='2026-12-29';
const CLUB_URL='https://www.chess.com/club/exhibitc';
let UPCOMING_LINKS={
  '2026-12-31':{rapid:'https://www.chess.com/play/tournament/31376016'},
  '2027-01-01':{
    rapid:'https://www.chess.com/play/tournament/31380646',
    blitz:'https://www.chess.com/play/tournament/31380774',
    bullet:'https://www.chess.com/play/tournament/31380918'
  }
};
let state={
  calMonth:'2026-12',calSelected:'2026-12-29',calFormat:'summary',avgMode:'week',window:'season',
  nights:[structuredClone(DEC29)],
  user:localStorage.getItem('exhibit_identity')||'',
  isAdmin:localStorage.getItem('exhibit_is_admin')==='1'
};
let ALL_GAMES=[];

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const addDays=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const mondayOf=d=>addDays(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
const dateOf=n=>{const d=String(n?.date||n?.id||'').slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(d)?d:null};
const isDateKey=k=>/^\d{4}-\d{2}-\d{2}$/.test(String(k||''));

function eatNowParts(){
  const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Addis_Ababa',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).formatToParts(new Date());
  const v=k=>p.find(x=>x.type===k)?.value||'';
  return {y:v('year'),m:v('month'),d:v('day'),H:Number(v('hour')),M:Number(v('minute')),S:Number(v('second')),date:`${v('year')}-${v('month')}-${v('day')}`};
}
function todayEAT(){return eatNowParts().date}
const hhmm=(h,m)=>`${((h+11)%12)+1}:${String(m).padStart(2,'0')} ${h>=12?'PM':'AM'}`;
function parseHM(t,dh,dm){
  if(!t||!/^\d{1,2}:\d{2}$/.test(t))return{h:dh,m:dm};
  const[h,m]=t.split(':').map(Number);
  return{h:Number.isFinite(h)?h:dh,m:Number.isFinite(m)?m:dm};
}
function normalizeLink(val){
  const s=(val||'').trim();if(!s)return'';
  if(/^\d+$/.test(s))return`https://www.chess.com/play/tournament/${s}`;
  if(/^https?:\/\//i.test(s))return s;
  if(/^[a-z0-9-]+$/i.test(s))return`https://www.chess.com/play/tournament/${s}`;
  return s;
}

/* ===== DEEP MERGE CONFIG (REMOTE WINS) ===== */
function getStoredLinks(){try{return JSON.parse(localStorage.getItem('exhibit_links_json')||'{}')}catch(_){return{}}}
function allLinks(){return JSON.parse(JSON.stringify(UPCOMING_LINKS))}
/* Saves REPLACE the config (no merging), so removals stick. "dirty" = not yet published. */
function saveLinksLocal(obj){
  obj.updated_at=new Date().toISOString();
  UPCOMING_LINKS=obj;
  localStorage.setItem('exhibit_links_json',JSON.stringify(obj));
  localStorage.setItem('exhibit_links_dirty','1');
  renderLiveSchedule();
}
function rememberToken(){
  const v=(document.getElementById('ctrlToken')?.value||'').trim();
  if(v)localStorage.setItem('exhibit_gh_token',v);
}
async function publishIfPossible(){
  if(localStorage.getItem('exhibit_gh_token'))return publishLinksToGitHub();
  showToast('Saved on this device only. Add your GitHub token and press Publish.');
  return false;
}
function getBountyCfg(){
  const b=(allLinks()._bounty)||{};
  return{
    weeklyEnabled:b.weeklyEnabled!==false,
    weeklyDate:b.weeklyDate||'',
    weeklyTarget:b.weeklyTarget||'',
    weeklyPot:Number(b.weeklyPot)||5,
    weeklyTime:b.weeklyTime||'21:30',
    dailyEnabled:b.dailyEnabled!==false,
    dailyPot:Number(b.dailyPot)||2,
    dailyTargets:Object.assign({},b.dailyTargets||{}),
    rapidTime:b.rapidTime||'20:30',
    blitzTime:b.blitzTime||'21:05',
    bulletTime:b.bulletTime||'21:30',
    bossUser:b.bossUser||BOSS_USER
  };
}
function saveBountyCfg(patch){
  const cur=allLinks();
  cur._bounty=Object.assign({},cur._bounty||{},patch);
  saveLinksLocal(cur);
  render();
}
function getSchedule(){
  const c=getBountyCfg(),r=parseHM(c.rapidTime,20,30),b=parseHM(c.blitzTime,21,5),u=parseHM(c.bulletTime,21,30);
  return[
    {f:'rapid',name:'Rapid',startH:r.h,startM:r.m,endH:r.h+1,endM:r.m},
    {f:'blitz',name:'Blitz',startH:b.h,startM:b.m,endH:b.h,endM:Math.min(59,b.m+20)},
    {f:'bullet',name:'Bullet',startH:u.h,startM:u.m,endH:u.h+1,endM:u.m}
  ];
}
function manualWeeklyTarget(){const c=getBountyCfg();return c.weeklyEnabled&&c.weeklyTarget?c.weeklyTarget:'Not set'}
function manualWeeklyDate(){const c=getBountyCfg();return c.weeklyDate||'Not set'}
function manualDailyTarget(date){
  const c=getBountyCfg();
  return c.dailyEnabled&&c.dailyTargets&&c.dailyTargets[date]?c.dailyTargets[date]:'Not set';
}

/* ===== AUTH (OWNER LOCKED) ===== */
function isOwnerName(n){return OWNERS.includes((n||'').trim().toLowerCase())}
function getSelectablePlayers(){
  return[...new Set([...PLAYERS,...ALL_GAMES.flatMap(g=>[g.white?.username,g.black?.username]).filter(Boolean)])]
    .filter(n=>n&&!isOwnerName(n)&&!(typeof isRemovedPlayer==='function'&&isRemovedPlayer(n))).sort((a,b)=>a.localeCompare(b));
}
function openAuth(force=false){
  const bg=document.getElementById('authModal'),names=getSelectablePlayers(),cur=state.user;
  if(cur&&!force){
    bg.innerHTML=`<div class="modal" style="max-width:440px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h3 style="margin:0;font-size:17px">👤 You are <span class="gold">${esc(cur)}</span> ${state.isAdmin?'<span class="pill admin-chip">OWNER</span>':''}</h3>
        <button class="btn" onclick="closeAuth()">✕</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
        ${state.isAdmin?'<button class="btn" style="border-color:rgba(96,165,250,.6);color:#93c5fd" onclick="closeAuth();openAdmin()">🛠️ Admin Panel</button>':''}
        <button class="btn gold" onclick="closeAuth();scrollToHq()">My Player HQ</button>
        <button class="btn" onclick="openAuth(true)">Switch Player</button>
      </div>
    </div>`;
  }else{
    bg.innerHTML=`<div class="modal" style="max-width:460px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h3 style="margin:0;font-size:18px">♟️ Who are you?</h3>
        <button class="btn" onclick="closeAuth()">✕</button>
      </div>
      <p style="font-size:12px;color:#9ca3af;margin:8px 0 12px">Pick your Chess.com username for Player HQ.</p>
      <select id="whoUser" class="sel" style="width:100%;padding:10px">${names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select>
      <div style="display:flex;gap:8px;margin-top:12px">
        <button class="btn gold" onclick="confirmWho()">Enter Club Board →</button>
        <button class="btn" onclick="closeAuth()">Just Browsing</button>
      </div>
      <div style="margin-top:16px;padding-top:12px;border-top:1px solid rgba(255,255,255,.1)">
        <div style="font-size:11px;color:#9ca3af;margin-bottom:6px">Owner / Admin (puccithemachine &amp; pucci2quest locked)</div>
        <div style="display:flex;gap:6px">
          <input id="ownerPin" type="password" class="sel" placeholder="Owner PIN (default: pucci)" style="flex:1">
          <button class="btn" style="border-color:rgba(96,165,250,.5);color:#93c5fd" onclick="confirmOwner()">👑 Unlock Admin</button>
        </div>
        <div id="ownerMsg" style="font-size:11px;color:#fda4af;margin-top:5px"></div>
      </div>
    </div>`;
  }
  bg.classList.remove('hide');
}
function closeAuth(){document.getElementById('authModal').classList.add('hide')}
function confirmWho(){
  const u=document.getElementById('whoUser').value;
  if(isOwnerName(u)){showToast('Reserved for owner');return}
  state.user=u;state.isAdmin=false;
  localStorage.setItem('exhibit_identity',u);
  localStorage.removeItem('exhibit_is_admin');
  closeAuth();render();showToast('Welcome, '+u+'!');
}
function confirmOwner(){
  const pin=(document.getElementById('ownerPin').value||'').trim();
  if(pin!==ADMIN_PIN){document.getElementById('ownerMsg').textContent='❌ Wrong PIN';return}
  state.user='puccithemachine';state.isAdmin=true;
  localStorage.setItem('exhibit_identity','puccithemachine');
  localStorage.setItem('exhibit_is_admin','1');
  closeAuth();render();showToast('👑 Owner mode unlocked!');
}
function signOutSwitch(){
  localStorage.removeItem('exhibit_identity');localStorage.removeItem('exhibit_is_admin');
  state.user='';state.isAdmin=false;render();openAuth(true);
}
function updateAuthBtn(){
  const b=document.getElementById('memberBtn'),ab=document.getElementById('adminBtn');
  if(b)b.textContent=state.user?`👤 ${state.user}`:'👤 Who are you?';
  if(ab)ab.classList.toggle('hide',!state.isAdmin);
}
function scrollToHq(){const el=document.getElementById('myHqCard');if(el&&!el.classList.contains('hide'))el.scrollIntoView({behavior:'smooth',block:'start'})}

/* ===== RIVALRY RADAR & TROPHIES ===== */
function playerStatsFor(name){
  const low=(name||'').toLowerCase();
  const my=ALL_GAMES.filter(g=>[g.white?.username,g.black?.username].some(u=>(u||'').toLowerCase()===low));
  let w=0,l=0,d=0,ratings={},rivals={},upsets=[];
  my.forEach(g=>{
    const isW=(g.white?.username||'').toLowerCase()===low,me=isW?g.white:g.black,opp=isW?g.black:g.white,f=(g.format||'').toLowerCase();
    if(me?.rating)ratings[f]=me.rating;
    if(me?.result==='win')w++;else if(opp?.result==='win')l++;else d++;
    if(opp?.username){
      const k=opp.username;rivals[k]=rivals[k]||{g:0,w:0,l:0,d:0};rivals[k].g++;
      if(me?.result==='win')rivals[k].w++;else if(opp?.result==='win')rivals[k].l++;else rivals[k].d++;
      if(opp?.rating&&me?.rating&&opp.rating>me.rating&&me.result==='win')upsets.push({opp:k,diff:opp.rating-me.rating});
    }
  });
  const entries=Object.entries(rivals);
  const victim=entries.filter(([,o])=>o.w>0).sort((a,b)=>b[1].w-a[1].w||b[1].g-a[1].g)[0];
  const nemesis=entries.filter(([,o])=>o.l>0).sort((a,b)=>b[1].l-a[1].l||b[1].g-a[1].g)[0];
  upsets.sort((a,b)=>b.diff-a.diff);
  return{my,w,l,d,ratings,rivals:entries,victim,nemesis,upset:upsets[0]||null,beatenCount:entries.filter(([,o])=>o.w>0).length};
}
function getTrophiesFor(u,row,ps,rank){
  const nightsPlayed=new Set();
  state.nights.forEach(n=>{
    const e=n.entries[u]||n.entries[Object.keys(n.entries).find(k=>k.toLowerCase()===u.toLowerCase())||''];
    if(e&&(e.rapid!=='DNP'||e.blitz!=='DNP'||e.bullet!=='DNP'))nightsPlayed.add(dateOf(n));
  });
  return[
    {icon:'⚔️',name:'First Blood',unlocked:ps.w>=1,hint:ps.w>=1?'Won your first game!':`Win 1 game (${ps.w}/1)`},
    {icon:'🛡️',name:'Ironman',unlocked:(row?.legsPlayed||0)>=2,hint:(row?.legsPlayed||0)>=2?'Completed 2+ legs in a night':'Play 2+ legs in a night'},
    {icon:'👑',name:'Podium Finisher',unlocked:rank!=null&&rank<=3,hint:rank&&rank<=3?`Reached Rank #${rank}`:`Reach Top 3 (now #${rank||'—'})`},
    {icon:'🎯',name:'Giant Slayer',unlocked:(row?.bountyPts||0)>0,hint:(row?.bountyPts||0)>0?'Claimed a Bounty':'Beat a bounty target'},
    {icon:'⚡',name:'Upset Artist',unlocked:!!ps.upset,hint:ps.upset?`+${ps.upset.diff} upset vs ${ps.upset.opp}`:'Beat a higher-rated player'},
    {icon:'🗡️',name:'Double Hunter',unlocked:ps.beatenCount>=2,hint:ps.beatenCount>=2?`Owns ${ps.beatenCount} rivals`:`Beat 2+ players (${ps.beatenCount}/2)`},
    {icon:'🔥',name:'Club Regular',unlocked:ps.my.length>=5,hint:ps.my.length>=5?`${ps.my.length} games`:`Play 5 games (${ps.my.length}/5)`},
    {icon:'💎',name:'Season Veteran',unlocked:nightsPlayed.size>=2,hint:nightsPlayed.size>=2?`Played ${nightsPlayed.size} nights`:`Play on 2+ nights (${nightsPlayed.size}/2)`}
  ];
}
function setH2HWith(opp){
  const a=state.user,b=opp;if(!a||!b)return;
  const l=document.getElementById('h2hLeft'),r=document.getElementById('h2hRight');
  if(l&&[...l.options].some(o=>o.value===a))l.value=a;
  if(r&&[...r.options].some(o=>o.value===b))r.value=b;
  compareH2H();document.getElementById('h2hSection')?.scrollIntoView({behavior:'smooth',block:'start'});
}
function renderMyHQ(){
  const card=document.getElementById('myHqCard');if(!card)return;
  if(!state.user){
    card.classList.remove('hide');
    card.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
      <div><div style="font-size:11px;font-weight:800;color:#93c5fd">🔒 PLAYER HQ LOCKED</div>
      <div style="font-size:18px;font-weight:900;margin-top:4px">Claim your name for Rivalry Radar &amp; Trophies</div></div>
      <button class="btn gold" onclick="openAuth(true)">Claim My Username →</button></div>`;
    return;
  }
  const u=state.user,st=computeStandings(filteredNights()),idx=st.findIndex(r=>r.player.toLowerCase()===u.toLowerCase());
  const row=st[idx]||{player:u,totalPts:0,tbGamePts:0,legsPlayed:0,bountyPts:0,underdogPts:0,form:[]};
  const rank=idx>=0?idx+1:null,ps=playerStatsFor(u),trophies=getTrophiesFor(u,row,ps,rank),cfg=getBountyCfg();
  const form=(row.form||[]).slice(-5).map(f=>`<span class="dot d-${f}"></span>`).join('');
  card.classList.remove('hide');
  card.innerHTML=`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
      <div>
        <div style="font-size:11px;font-weight:800;color:#FCDD09">👤 MY PLAYER HQ · ${esc(u)} ${state.isAdmin?'<span class="pill admin-chip">OWNER</span>':''}</div>
        <div style="font-size:22px;font-weight:900;margin-top:4px">${rank?`Rank #${rank}`:'Unranked'} · <span class="gold">${row.totalPts} pts</span> <span style="font-size:12px;color:#9ca3af">(TB ${row.tbGamePts.toFixed(1)}) · Underdog +${row.underdogPts||0}</span></div>
        <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">${form?`<span style="font-size:11px;color:#9ca3af">Form: ${form}</span>`:''}<span class="pill p-all">${ps.my.length} games · ${ps.w}W-${ps.l}L-${ps.d}D</span></div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${state.isAdmin?'<button class="btn" style="border-color:rgba(96,165,250,.6);color:#93c5fd" onclick="openAdmin()">🛠️ Admin</button>':''}
        <button class="btn gold" onclick="copyMyCard()">📋 Copy Flex Card</button>
        <button class="btn" onclick="signOutSwitch()">Switch User</button>
      </div>
    </div>
    <div class="card" style="margin:10px 0 0;padding:10px;border-color:rgba(16,185,129,.35)"><div style="font-size:12px;color:#6ee7b7">🛡️ <strong>Fair Play Bonus:</strong> Complete all non-canceled legs tonight for <strong>+1 pt</strong> automatically. Beat ${esc(cfg.bossUser)} for +5 / draw for +2.</div></div>
    <div class="sub-title"><span>⚔️ Rivalry Radar — Revenge Quest &amp; Prey</span><span>${ps.rivals.length} opponent(s) faced</span></div>
    <div class="grid3">
      <div class="card" style="margin:0;padding:12px;border-color:rgba(244,63,94,.35)">
        <div style="font-size:10px;color:#fda4af;font-weight:800">👹 REVENGE TARGET (NEMESIS)</div>
        <div style="font-size:16px;font-weight:900;margin-top:4px">${ps.nemesis?esc(ps.nemesis[0]):'None yet'}</div>
        <div style="font-size:12px;color:#d1d5db;margin-top:4px">${ps.nemesis?`Lost <strong>${ps.nemesis[1].l}x</strong> to them`:'Play a few games to find a rival.'}</div>
        ${ps.nemesis?`<button class="btn" style="margin-top:8px;padding:5px 10px;font-size:11px" onclick="setH2HWith('${esc(ps.nemesis[0])}')">⚔️ Scout ${esc(ps.nemesis[0])}</button>`:''}
      </div>
      <div class="card" style="margin:0;padding:12px;border-color:rgba(16,185,129,.35)">
        <div style="font-size:10px;color:#6ee7b7;font-weight:800">🍖 CURRENT PREY (FAVORITE VICTIM)</div>
        <div style="font-size:16px;font-weight:900;margin-top:4px">${ps.victim?esc(ps.victim[0]):'None yet'}</div>
        <div style="font-size:12px;color:#d1d5db;margin-top:4px">${ps.victim?`<strong>${ps.victim[1].w} win(s)</strong> vs them`:'Win a game to mark your prey.'}</div>
        ${ps.victim?`<button class="btn" style="margin-top:8px;padding:5px 10px;font-size:11px" onclick="setH2HWith('${esc(ps.victim[0])}')">⚔️ Scout ${esc(ps.victim[0])}</button>`:''}
      </div>
      <div class="card" style="margin:0;padding:12px">
        <div style="font-size:10px;color:#fcd34d;font-weight:800">📊 CAREER RECORD</div>
        <div style="font-size:15px;font-weight:900;margin-top:4px">${ps.w}W - ${ps.l}L - ${ps.d}D</div>
        <div style="font-size:12px;color:#9ca3af;margin-top:3px">Win rate: ${ps.my.length?Math.round(ps.w/ps.my.length*100):0}% (${ps.my.length} games)</div>
      </div>
    </div>
    <div class="sub-title"><span>🏅 Trophy Cabinet</span><span>${trophies.filter(t=>t.unlocked).length} / ${trophies.length} Unlocked</span></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:8px">
      ${trophies.map(t=>t.unlocked
        ?`<div class="card" style="margin:0;padding:9px 11px;border-color:rgba(252,221,9,.5);background:rgba(252,221,9,.08)"><div style="font-size:13px;font-weight:800;color:#FCDD09">${t.icon} ${t.name}</div><div style="font-size:11px;color:#d1d5db">${t.hint}</div></div>`
        :`<div class="card" style="margin:0;padding:9px 11px;opacity:.58;border-style:dashed"><div style="font-size:13px;font-weight:800;color:#9ca3af">🔒 ${t.name}</div><div style="font-size:11px;color:#6b7280">${t.hint}</div></div>`
      ).join('')}
    </div>`;
}
function copyMyCard(){
  if(!state.user)return;
  const u=state.user,st=computeStandings(filteredNights()),idx=st.findIndex(r=>r.player.toLowerCase()===u.toLowerCase()),row=st[idx]||{totalPts:0,tbGamePts:0},ps=playerStatsFor(u);
  const lines=[`♟️ exhibit CHESS CLUB — ${u}`,`🏆 Rank: ${idx>=0?'#'+(idx+1):'Unranked'} · ${row.totalPts} pts (TB ${row.tbGamePts.toFixed(1)})`,`📊 Record: ${ps.w}W-${ps.l}L-${ps.d}D (${ps.my.length} games)`,ps.victim?`🍖 Prey: ${ps.victim[0]}`:'',ps.nemesis?`👹 Nemesis: ${ps.nemesis[0]}`:'',`👀 https://etpucci.github.io/exhibitC-chess-leaderboard/`].filter(Boolean).join('\n');
  navigator.clipboard?.writeText(lines);showToast('Flex card copied!');
}

/* ===== ADMIN OVERRIDES & PANEL ===== */
function getAdminOverrides(){
  const o=allLinks()._overrides||{};
  return{bounty:o.bounty||{},canceled:o.canceled||{},bonus:o.bonus||{}};
}
function saveAdminOverrides(o){const cur=allLinks();cur._overrides=o;saveLinksLocal(cur)}
/* manualPts = manual points already counted in bountyPts, so nothing is added twice. */
function applyAdminOverridesToNights(nights){
  const ov=getAdminOverrides(),blank=()=>({rapid:'DNP',blitz:'DNP',bullet:'DNP',tbGamePts:0,bountyPts:0});
  for(const [d,awards] of Object.entries(ov.bounty||{})){
    if(!isDateKey(d)||!awards||!Object.values(awards).some(v=>Number(v)!==0))continue;
    if(!nights.some(n=>dateOf(n)===d))nights.push({date:d,label:d+' Manual Points',rapidCanceled:true,entries:{},_manualOnly:true});
  }
  nights.forEach(n=>{
    const d=dateOf(n);if(!d)return;
    if(ov.canceled[d]!==undefined)n.rapidCanceled=!!ov.canceled[d];
    const add=ov.bounty[d]||{};
    Object.keys(add).forEach(p=>{if(Number(add[p])){playerName(p);n.entries[p]=n.entries[p]||blank()}});
    Object.entries(n.entries).forEach(([p,e])=>{
      const want=Number(add[p])||0,have=Number(e.manualPts)||0;
      if(want!==have){e.bountyPts=(Number(e.bountyPts)||0)+want-have;e.manualPts=want}
    });
    Object.entries(ov.bonus[d]||{}).forEach(([p,val])=>{playerName(p);n.entries[p]=n.entries[p]||blank();n.entries[p].tbGamePts=Number(val)||0});
  });
  for(let i=nights.length-1;i>=0;i--){const n=nights[i];if(n._manualOnly&&!Object.values(n.entries).some(e=>Number(e.bountyPts)||Number(e.tbGamePts)))nights.splice(i,1)}
  nights.sort((a,b)=>dateOf(a).localeCompare(dateOf(b)));
  return nights;
}
function openAdmin(){
  if(!state.isAdmin){openAuth(true);return}
  const bg=document.getElementById('adminModal');
  const links=allLinks(),defDate=todayEAT(),cur=links[defDate]||{},cfg=getBountyCfg();
  const allPlayers=[...new Set([...PLAYERS,...ALL_GAMES.flatMap(g=>[g.white?.username,g.black?.username]).filter(Boolean)])].filter(p=>!(typeof isRemovedPlayer==='function'&&isRemovedPlayer(p))).sort();
  const curDate=state.calSelected||todayEAT(),curNight=state.nights.find(n=>dateOf(n)===curDate)||{rapidCanceled:false};
  const dailyDay=state.adminDailyDate||defDate,dailyCur=cfg.dailyTargets[dailyDay]||'';
  const dailyEntries=Object.entries(cfg.dailyTargets||{}).filter(([d])=>isDateKey(d)).sort().reverse();

  bg.innerHTML=`<div class="modal" style="max-width:680px">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <h3 style="margin:0;font-size:18px">🛠️ Owner Admin Panel <span class="pill admin-chip">${esc(state.user)}</span></h3>
      <button class="btn" onclick="closeAdmin()">✕</button>
    </div>

    <div class="sub-title"><span>🎯 Weekly &amp; Daily Bounty (Manual)</span></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <label style="font-size:11px;color:#FCDD09;font-weight:700">WEEKLY ENABLED
        <select id="cfgWeeklyEnabled" class="sel" style="width:100%;margin-top:3px">
          <option value="1" ${cfg.weeklyEnabled?'selected':''}>Yes</option>
          <option value="0" ${!cfg.weeklyEnabled?'selected':''}>No</option>
        </select>
      </label>
      <label style="font-size:11px;color:#FCDD09;font-weight:700">WEEKLY HUNT DATE
        <input id="cfgWeeklyDate" type="date" class="sel" style="width:100%;margin-top:3px" value="${esc(cfg.weeklyDate)}">
      </label>
      <label style="font-size:11px;color:#FCDD09;font-weight:700">WEEKLY TARGET (manual)
        <select id="cfgWeeklyTarget" class="sel" style="width:100%;margin-top:3px">
          <option value="">-- Not set --</option>
          ${allPlayers.map(p=>`<option value="${esc(p)}" ${cfg.weeklyTarget===p?'selected':''}>${esc(p)}</option>`).join('')}
        </select>
      </label>
      <label style="font-size:11px;color:#6ee7b7;font-weight:700">WEEKLY POT
        <input id="cfgWeeklyPot" type="number" step="1" class="sel" style="width:100%;margin-top:3px" value="${cfg.weeklyPot}">
      </label>
      <label style="font-size:11px;color:#93c5fd;font-weight:700">HUNT TIME (display)
        <input id="cfgWeeklyTime" type="time" class="sel" style="width:100%;margin-top:3px" value="${esc(cfg.weeklyTime)}">
      </label>
      <label style="font-size:11px;color:#6ee7b7;font-weight:700">DAILY ENABLED
        <select id="cfgDailyEnabled" class="sel" style="width:100%;margin-top:3px">
          <option value="1" ${cfg.dailyEnabled?'selected':''}>Yes</option>
          <option value="0" ${!cfg.dailyEnabled?'selected':''}>No</option>
        </select>
      </label>
      <label style="font-size:11px;color:#6ee7b7;font-weight:700">DAILY POT
        <input id="cfgDailyPot" type="number" step="1" class="sel" style="width:100%;margin-top:3px" value="${cfg.dailyPot}">
      </label>
      <label style="font-size:11px;color:#6ee7b7;font-weight:700">DAILY DATE
        <input id="cfgDailyDate" type="date" class="sel" style="width:100%;margin-top:3px" value="${esc(dailyDay)}" onchange="refreshAdminDailyPick(this.value)">
      </label>
      <label style="font-size:11px;color:#6ee7b7;font-weight:700">DAILY TARGET (manual)
        <select id="cfgDailyTarget" class="sel" style="width:100%;margin-top:3px">
          <option value="">-- Not set --</option>
          ${allPlayers.map(p=>`<option value="${esc(p)}" ${dailyCur===p?'selected':''}>${esc(p)}</option>`).join('')}
        </select>
      </label>
      <label style="font-size:11px;color:#6ee7b7;font-weight:700">RAPID START (EAT)
        <input id="cfgRapidTime" type="time" class="sel" style="width:100%;margin-top:3px" value="${esc(cfg.rapidTime)}">
      </label>
      <label style="font-size:11px;color:#fcd34d;font-weight:700">BLITZ START (EAT)
        <input id="cfgBlitzTime" type="time" class="sel" style="width:100%;margin-top:3px" value="${esc(cfg.blitzTime)}">
      </label>
      <label style="font-size:11px;color:#fda4af;font-weight:700">BULLET START (EAT)
        <input id="cfgBulletTime" type="time" class="sel" style="width:100%;margin-top:3px" value="${esc(cfg.bulletTime)}">
      </label>
    </div>
    <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
      <button class="btn gold" style="border-color:rgba(252,221,9,.5)" onclick="saveBountySettingsFromAdmin('${esc(curDate)}')">✓ Save &amp; Publish Bounty &amp; Times</button>
    </div>

    <div class="sub-title"><span>⚡ Saved Daily Targets (${dailyEntries.length})</span></div>
    <div style="max-height:110px;overflow-y:auto;font-size:12px">
      ${dailyEntries.length?dailyEntries.map(([d,p])=>`<div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,.08);padding:5px 0">
        <span class="clickable" onclick="pickDailyForEdit('${esc(d)}','${esc(p)}')">${esc(d)} → <strong>${esc(p)}</strong></span>
        <button class="btn" style="padding:2px 7px;font-size:10px" onclick="deleteDailyTarget('${esc(d)}')">🗑 Remove</button>
      </div>`).join(''):'<div style="color:#9ca3af">No daily targets set manually yet.</div>'}
    </div>

    <div class="sub-title"><span>🔗 Slide In Tournament Links</span></div>
    <div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap">
      <input id="ctrlDate" type="date" class="sel" value="${defDate}" onchange="loadDateIntoController(this.value)">
      <button class="btn" onclick="setCtrlDate('${todayEAT()}')">Today</button>
      <button class="btn" onclick="setCtrlDate('${addDays(todayEAT(),1)}')">Tomorrow</button>
    </div>
    <div style="display:grid;gap:6px">
      <label style="font-size:11px;color:#6ee7b7;font-weight:700">🟢 RAPID URL/ID<input id="ctrlRapid" class="sel" style="width:100%" value="${esc(cur.rapid||'')}"></label>
      <label style="font-size:11px;color:#fcd34d;font-weight:700">🟡 BLITZ URL/ID<input id="ctrlBlitz" class="sel" style="width:100%" value="${esc(cur.blitz||'')}"></label>
      <label style="font-size:11px;color:#fda4af;font-weight:700">🔴 BULLET URL/ID<input id="ctrlBullet" class="sel" style="width:100%" value="${esc(cur.bullet||'')}"></label>
    </div>
    <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
      <button class="btn gold" onclick="saveFromController()">✓ Save &amp; Publish Links</button>
      <button class="btn" onclick="downloadLinksJson()">⬇ links.json</button>
    </div>

    <div class="sub-title"><span>🎯 Manual Award Bounty / Edit Night (${esc(curDate)})</span></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap">
      <select id="admBountyPlayer" class="sel">${allPlayers.map(p=>`<option value="${esc(p)}">${esc(p)}</option>`).join('')}</select>
      <button class="btn gold" onclick="adminAwardBounty('${esc(curDate)}')">+5 Bounty</button>
      <button class="btn" onclick="adminToggleRapid('${esc(curDate)}',${curNight.rapidCanceled?false:true})">${curNight.rapidCanceled?'Uncancel Rapid':'Cancel Rapid'}</button>
    </div>

    <div class="sub-title"><span>🚀 Publish to GitHub (REQUIRED for phone / other users)</span></div>
    <input id="ctrlToken" class="sel" type="password" placeholder="github_pat_..." style="width:100%" value="${esc(localStorage.getItem('exhibit_gh_token')||'')}">
    <div style="display:flex;gap:6px;margin-top:6px">
      <input id="ctrlRepo" class="sel" style="flex:2" value="${esc(localStorage.getItem('exhibit_gh_repo')||'etpucci/exhibitC-chess-leaderboard')}">
      <input id="ctrlBranch" class="sel" style="flex:1" value="${esc(localStorage.getItem('exhibit_gh_branch')||'main')}">
    </div>
    <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
      <button class="btn" style="color:#93c5fd;border-color:rgba(96,165,250,.6)" onclick="publishLinksToGitHub()">🚀 Publish links.json (Bounty &amp; Links)</button>
      <button class="btn" style="color:#93c5fd" onclick="publishLeaderboardToGitHub()">🚀 Publish leaderboard.json</button>
    </div>
    <div id="ctrlStatus" style="font-size:11px;margin-top:8px;color:#9ca3af"></div>
    <div style="display:flex;justify-content:space-between;margin-top:14px;border-top:1px solid rgba(255,255,255,.1);padding-top:10px">
      <button class="btn" onclick="signOutSwitch()">Switch User</button>
      <button class="btn" onclick="clearAdminOverrides()">Clear Manual Awards</button>
    </div>
  </div>`;
  bg.classList.remove('hide');
}
function refreshAdminDailyPick(d){
  const cfg=getBountyCfg(),cur=cfg.dailyTargets[d]||'',sel=document.getElementById('cfgDailyTarget');
  if(sel)sel.value=[...sel.options].some(o=>o.value===cur)?cur:'';
}
function pickDailyForEdit(d,p){
  const dd=document.getElementById('cfgDailyDate'),sel=document.getElementById('cfgDailyTarget');
  if(dd)dd.value=d;
  if(sel)sel.value=p;
  showToast(`Editing daily target for ${d}`);
}
async function deleteDailyTarget(d){
  rememberToken();
  const old=getBountyCfg(),dt=Object.assign({},old.dailyTargets||{});
  delete dt[d];saveBountyCfg({dailyTargets:dt});openAdmin();showToast(`Removed daily target for ${d}`);
  await publishIfPossible();
}
async function saveBountySettingsFromAdmin(curDate){
  rememberToken();
  const old=getBountyCfg(),dailyTargets=Object.assign({},old.dailyTargets||{});
  const dailyDate=document.getElementById('cfgDailyDate').value||curDate;
  const dailyPick=document.getElementById('cfgDailyTarget').value;
  state.adminDailyDate=dailyDate;
  if(dailyPick)dailyTargets[dailyDate]=dailyPick;else delete dailyTargets[dailyDate];
  saveBountyCfg({
    weeklyEnabled:document.getElementById('cfgWeeklyEnabled').value==='1',
    weeklyDate:document.getElementById('cfgWeeklyDate').value,
    weeklyTarget:document.getElementById('cfgWeeklyTarget').value,
    weeklyPot:Number(document.getElementById('cfgWeeklyPot').value)||5,
    weeklyTime:document.getElementById('cfgWeeklyTime').value||'21:30',
    dailyEnabled:document.getElementById('cfgDailyEnabled').value==='1',
    dailyPot:Number(document.getElementById('cfgDailyPot').value)||2,
    dailyTargets,
    rapidTime:document.getElementById('cfgRapidTime').value||'20:30',
    blitzTime:document.getElementById('cfgBlitzTime').value||'21:05',
    bulletTime:document.getElementById('cfgBulletTime').value||'21:30'
  });
  openAdmin();
  await publishIfPossible();
  render();
}
function closeAdmin(){document.getElementById('adminModal').classList.add('hide')}
async function clearAdminOverrides(){
  rememberToken();
  saveAdminOverrides({bounty:{},canceled:{},bonus:{}});
  applyAdminOverridesToNights(state.nights);
  openAdmin();render();showToast('Manual awards cleared');
  await publishIfPossible();
}
async function adminAwardBounty(date){
  rememberToken();
  const p=document.getElementById('admBountyPlayer').value,ov=getAdminOverrides();
  ov.bounty[date]=ov.bounty[date]||{};ov.bounty[date][p]=(Number(ov.bounty[date][p])||0)+5;
  saveAdminOverrides(ov);
  applyAdminOverridesToNights(state.nights);
  openAdmin();render();showToast(`+5 Bounty -> ${p}`);
  await publishIfPossible();
}
async function adminToggleRapid(date,canceled){
  rememberToken();
  const ov=getAdminOverrides();ov.canceled[date]=canceled;saveAdminOverrides(ov);
  state.nights.forEach(n=>{if(dateOf(n)===date)n.rapidCanceled=canceled});
  openAdmin();render();showToast(`${date}: Rapid ${canceled?'Canceled':'Active'}`);
  await publishIfPossible();
}

/* ===== LIVE SCHEDULE ===== */
function copyUrl(url){
  if(!url)return;
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(url).then(()=>showToast('Link copied'));
  }else{
    const ta=document.createElement('textarea');ta.value=url;document.body.appendChild(ta);ta.select();
    try{document.execCommand('copy');showToast('Link copied')}catch(_){showToast('Copy failed')}
    document.body.removeChild(ta);
  }
}
function renderLiveSchedule(){
  const e=eatNowParts(),clk=document.getElementById('eatClock');
  if(clk)clk.textContent=`${String(e.H).padStart(2,'0')}:${String(e.M).padStart(2,'0')}:${String(e.S).padStart(2,'0')} EAT`;
  const nowMin=e.H*60+e.M+e.S/60,over=allLinks()[e.date]||{},box=document.getElementById('liveSchedule');
  if(!box)return;
  box.innerHTML=getSchedule().map(l=>{
    const start=l.startH*60+l.startM,end=l.endH*60+l.endM,regOpen=start-60,url=over[l.f]||CLUB_URL;
    const diff=m=>{const mm=Math.max(0,Math.round(m-nowMin));return mm>=60?`${Math.floor(mm/60)}h ${mm%60}m`:`${mm}m`};
    let cls='done',status='',sub='';
    if(nowMin<regOpen){
      cls='closed';
      status=`Registration opens in ${diff(regOpen)}`;
      const rh=Math.floor(((regOpen%1440)+1440)%1440/60),rm=((regOpen%60)+60)%60;
      sub=`(${hhmm(rh,rm)})`;
    }else if(nowMin<start){
      cls='open';
      status=`Starts in ${diff(start)}`;
    }else if(nowMin<end){
      cls='live';
      status='🔴 LIVE NOW';
      sub=`Started ${hhmm(l.startH,l.startM)}`;
    }else{
      cls='done';
      status='Finished';
      sub=`Started ${hhmm(l.startH,l.startM)}`;
    }
    return `<div class="live-pill ${cls}" style="cursor:default">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px">
        <strong>${l.name}</strong>
        <span style="font-size:10px;color:#9ca3af">${status} ${sub}</span>
      </div>
      <a href="${esc(url)}" style="font-size:10px;color:#93c5fd;word-break:break-all;text-decoration:underline;line-height:1.25" title="Tap to open in Chess.com">${esc(url)}</a>
      <div style="margin-top:4px">
        <button type="button" class="btn" style="padding:2px 7px;font-size:10px" data-url="${esc(url)}" onclick="copyUrl(this.dataset.url)">Copy link</button>
      </div>
    </div>`;
  }).join('');
}

/* ===== LEADERBOARD CORE ===== */
function rankPts(r,c=false){return c||r==='DNP'||r==null?0:(PTS[Number(r)]??.5)}
function playerName(name){if(!name)return'';let k=PLAYERS.find(p=>p.toLowerCase()===name.toLowerCase());if(!k){PLAYERS.push(name);k=name}return k}
function normEntries(entries){return Object.fromEntries(Object.entries(entries||{}).map(([n,e])=>[playerName(n),e]))}
function filteredNights(){
  const all=state.nights;if(state.window==='season')return all;
  const t=todayEAT();
  if(state.window==='month'){const ym=t.slice(0,7);return all.filter(n=>dateOf(n)?.slice(0,7)===ym)}
  const mon=mondayOf(t),sun=addDays(mon,6);
  return all.filter(n=>dateOf(n)>=mon&&dateOf(n)<=sun);
}
function computeStandings(list){
  const totals=new Map();
  for(const p of PLAYERS)totals.set(p,{player:p,rapidPts:0,blitzPts:0,bulletPts:0,rapidRank:null,blitzRank:null,bulletRank:null,totalPts:0,tbGamePts:0,legsPlayed:0,bountyPts:0,underdogPts:0,form:[]});
  const single=list.length===1;
  for(const n of list)for(const p of PLAYERS){
    setPts(n);
    const e=n.entries[p]||{rapid:'DNP',blitz:'DNP',bullet:'DNP',tbGamePts:0};
    const r=rankPts(e.rapid,n.rapidCanceled),bz=rankPts(e.blitz),bu=rankPts(e.bullet),row=totals.get(p);
    row.rapidPts+=r;row.blitzPts+=bz;row.bulletPts+=bu;
    const bn=Number(e.bountyPts)||0;
    const ug=Number(e.underdogPts)||0;row.totalPts+=r+bz+bu+bn+ug;row.underdogPts+=ug;row.bountyPts+=bn;row.tbGamePts+=Number(e.tbGamePts)||0;
    if(!n.rapidCanceled&&e.rapid!=='DNP')row.legsPlayed++;
    if(e.blitz!=='DNP')row.legsPlayed++;
    if(e.bullet!=='DNP')row.legsPlayed++;
    if(r+bz+bu+bn>0)row.form.push('win');else if(e.rapid!=='DNP'||e.blitz!=='DNP'||e.bullet!=='DNP')row.form.push('draw');else row.form.push('none');
    if(single){row.rapidRank=n.rapidCanceled?'Canceled':e.rapid;row.blitzRank=e.blitz;row.bulletRank=e.bullet}
  }
  return[...totals.values()].sort((a,b)=>b.totalPts-a.totalPts||b.tbGamePts-a.tbGamePts||a.player.localeCompare(b.player));
}
function formatLegCell(rank,pts,canceled){
  if(canceled)return'<span style="background:rgba(255,255,255,.04);padding:2px 7px;border-radius:6px;color:#6b7280;font-size:11px">Canceled · 0</span>';
  if(rank==='DNP'||rank==null)return'<span style="color:#6b7280;font-size:12px">DNP · 0</span>';
  return`<strong>#${rank}</strong> <span style="color:#9ca3af;font-size:11px">(${pts})</span>`;
}
function fmtPill(f){const k=(f||'all').toLowerCase();return`<span class="pill p-${k}">${k[0].toUpperCase()+k.slice(1)}</span>`}
function resultText(g){return g.white?.result==='win'?'1-0':g.black?.result==='win'?'0-1':'½-½'}
function gameRow(g){
  const w=g.white?.username,k=g.black?.username,wr=g.white?.result==='win',br=g.black?.result==='win';
  return`<div class="game-row"><div class="col-fmt">${fmtPill(g.format)}</div><div class="game-match"><span class="${wr?'win-name':''}">${esc(w)}</span> vs <span class="${br?'win-name':''}">${esc(k)}</span>${g.bountyWin?' 🎯':''}</div><span class="res ${(wr||br)?'res-w':''}">${resultText(g)}</span><a class="btn" style="padding:5px 9px;font-size:11px" target="_blank" rel="noopener" href="${esc(g.url)}">View ↗</a></div>`;
}
function biggestUpset(){
  let best=null;
  ALL_GAMES.forEach(g=>{
    const wr=g.white?.result==='win',br=g.black?.result==='win';if(!wr&&!br)return;
    const win=wr?g.white:g.black,los=wr?g.black:g.white;if(!win.rating||!los.rating)return;
    const diff=los.rating-win.rating;
    if(diff>0&&(!best||diff>best.diff))best={winner:win.username,loser:los.username,diff,date:g.date};
  });
  return best;
}
function renderHunt(){
  const today=todayEAT(),cfg=getBountyCfg();
  const target=manualWeeklyTarget(),hDate=manualWeeklyDate(),pot=cfg.weeklyPot||5;
  const dailyT=manualDailyTarget(today),dailyPot=cfg.dailyPot||2;
  const wCard=document.getElementById('weeklyBountyCard');if(wCard)wCard.style.display=cfg.weeklyEnabled?'block':'none';
  const dCard=document.getElementById('dailyBountyCard');if(dCard)dCard.style.display=cfg.dailyEnabled?'block':'none';

  document.getElementById('huntTarget').textContent=target;
  document.getElementById('huntDay').textContent=hDate==='Not set'?'Date: Not set':`Hunt night: ${hDate}${cfg.weeklyTime?` · ${cfg.weeklyTime} EAT`:''}`;
  document.getElementById('huntPot').textContent=`Pot: +${pot} pts (manual bounty)`;
  document.getElementById('dailyTarget').textContent=dailyT;
  document.getElementById('dailyDateLabel').textContent=`Today (${today}) · any leg tonight`;
  document.getElementById('dailyPot').textContent=`Pot: +${dailyPot} pts`;
  document.getElementById('bossBountyLine').textContent=`Beat ${cfg.bossUser}: +5 · Draw: +2`;

  const last=state.nights.at(-1);
  const winners=last?Object.entries(last.entries||{}).filter(([,e])=>Number(e.bountyPts)>0).map(([p,e])=>{
    const tags=[];if(e.weeklyPts)tags.push(`Weekly +${e.weeklyPts}`);if(e.dailyPts)tags.push(`Daily +${e.dailyPts}`);if(e.bossPts)tags.push(`Boss +${e.bossPts}`);if(e.completerPts)tags.push(`Completer +${e.completerPts}`);
    return`${p} (${tags.join(', ')||'+'+e.bountyPts})`;
  }):[];
  document.getElementById('huntWinner').textContent=winners.length?winners.join(' · '):'No bounties claimed last night.';
}
function renderAwards(){
  const n=state.nights.at(-1),rows=computeStandings([n]),set=(id,t)=>{const el=document.getElementById(id);if(el)el.textContent=t};
  const names=l=>l.length>3?`${l.length} players tied`:l.map(r=>r.player).join(' & ');
  const lead=k=>{const mx=Math.max(0,...rows.map(r=>r[k]));return{mx,list:mx>0?rows.filter(r=>r[k]===mx):[]}};
  const iron=lead('legsPlayed'),top=lead('tbGamePts'),giants=rows.filter(r=>r.bountyPts>0),up=biggestUpset();
  set('awardIronmanPlayer',names(iron.list)||'—');set('awardIronmanNote',`Most legs (${iron.mx}) · ${dateOf(n)||''}`);
  set('awardGiantPlayer',names(giants)||'Unclaimed');set('awardGiantNote',`Claimed bounty · ${dateOf(n)||''}`);
  if(up){set('awardStreakPlayer',`${up.winner} beat ${up.loser}`);set('awardStreakNote',`+${up.diff} upset`)}
  else{set('awardStreakPlayer',names(top.list)||'—');set('awardStreakNote',`Most game pts (${top.mx.toFixed(1)})`)}
}
function renderCalendar(){
  const[y,m]=state.calMonth.split('-').map(Number),first=new Date(Date.UTC(y,m-1,1));
  document.getElementById('calMonth').textContent=first.toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
  const grid=document.getElementById('calDays');grid.replaceChildren();
  for(let i=0;i<(first.getUTCDay()+6)%7;i++)grid.appendChild(document.createElement('span'));
  const cnt=new Date(Date.UTC(y,m,0)).getUTCDate();
  for(let d=1;d<=cnt;d++){
    const date=state.calMonth+'-'+String(d).padStart(2,'0'),exists=state.nights.some(n=>dateOf(n)===date)||ALL_GAMES.some(g=>g.date===date);
    const b=document.createElement('button');b.type='button';b.textContent=d;b.disabled=date<MIN_DATE||!exists;
    b.className=date===state.calSelected?'sel':exists?'on':'';
    if(!b.disabled)b.addEventListener('click',()=>{state.calSelected=date;state.calFormat='summary';renderCalendar()});
    grid.appendChild(b);
  }
  const panel=document.getElementById('calResults'),n=state.nights.find(x=>dateOf(x)===state.calSelected),dayGames=ALL_GAMES.filter(g=>g.date===state.calSelected);
  if(!n&&!dayGames.length){panel.innerHTML='<div class="empty-box">No results for this date.</div>';return}
  const rapidCancelled=n?n.rapidCanceled:!dayGames.some(g=>(g.format||'').toLowerCase()==='rapid'),tabs=['summary','rapid','blitz','bullet'];
  let html=`<div class="cal-head"><div><strong>${state.calSelected}</strong> <span style="color:#9ca3af;font-size:11px">· Nightly</span> ${rapidCancelled?'<span class="pill p-cancel">Rapid Canceled</span>':''}</div></div><div class="seg-tabs">${tabs.map(t=>`<button type="button" class="${state.calFormat===t?'on':''}" onclick="setCalFormat('${t}')">${t[0].toUpperCase()+t.slice(1)}</button>`).join('')}</div>`;
  if(state.calFormat==='summary'){
    if(n){
      const bestTwo=p=>{const e=n.entries[p]||{},pts=[rankPts(e.rapid,n.rapidCanceled),rankPts(e.blitz),rankPts(e.bullet)].sort((a,b)=>b-a);return pts[0]+pts[1]+(Number(e.bountyPts)||0)+(Number(e.underdogPts)||0)};
      const rows=computeStandings([n]).sort((a,b)=>bestTwo(b.player)-bestTwo(a.player)||b.tbGamePts-a.tbGamePts);
      html+=`<div class="sub-title"><span>Standings</span><span>Best 2 + Bounty</span></div><div style="overflow-x:auto"><table class="num"><thead><tr><th>#</th><th>Player</th><th class="c">R</th><th class="c">B</th><th class="c">Bu</th><th class="r">Pts</th><th class="r">TB</th></tr></thead><tbody>${rows.map((r,i)=>`<tr class="${state.user&&r.player.toLowerCase()===state.user.toLowerCase()?'me-row':''}"><td class="${i===0?'rank-1':i===1?'rank-2':i===2?'rank-3':''}">#${i+1}</td><td class="clickable" onclick="openProfile('${esc(r.player)}')">${esc(r.player)}</td><td class="c" style="color:#6ee7b7">${rapidCancelled?'—':(r.rapidPts||'—')}</td><td class="c" style="color:#fcd34d">${r.blitzPts||'—'}</td><td class="c" style="color:#fda4af">${r.bulletPts||'—'}</td><td class="r gold" style="font-weight:800">${bestTwo(r.player)}</td><td class="r" style="color:#9ca3af">${r.tbGamePts.toFixed(1)}</td></tr>`).join('')}</tbody></table></div>`;
    }
    html+=`<div class="sub-title"><span>🎮 Games (${dayGames.length})</span></div>`+(dayGames.length?`<div class="games-scroll">${dayGames.map(gameRow).join('')}</div>`:'<div class="empty-box">No game links yet.</div>');
  }else{
    const fmt=state.calFormat,gs=dayGames.filter(g=>(g.format||'').toLowerCase()===fmt);
    const legEntries=n?Object.entries(n.entries||{}).map(([p,e])=>({player:p,val:e[fmt]})).filter(x=>x.val!=='DNP'&&x.val!=null&&!Number.isNaN(Number(x.val))).map(x=>({player:x.player,rank:Number(x.val)})).sort((a,b)=>a.rank-b.rank):[];
    if(fmt==='rapid'&&rapidCancelled&&!gs.length)html+='<div class="empty-box">⏸ Rapid Canceled this night.</div>';
    else{
      html+=`<div class="sub-title"><span>${fmt.toUpperCase()} Standings (${legEntries.length})</span></div>`;
      html+=legEntries.length?`<div style="overflow-x:auto"><table class="num"><thead><tr><th>#</th><th>Player</th><th class="r">Pts</th></tr></thead><tbody>${legEntries.map(x=>`<tr><td class="${x.rank===1?'rank-1':x.rank===2?'rank-2':x.rank===3?'rank-3':''}">#${x.rank}</td><td class="clickable" onclick="openProfile('${esc(x.player)}')">${esc(x.player)}</td><td class="r gold" style="font-weight:700">${rankPts(x.rank)} pts</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty-box">No standings.</div>';
      html+=`<div class="sub-title"><span>🎮 ${fmt.toUpperCase()} Games (${gs.length})</span></div>`+(gs.length?`<div class="games-scroll">${gs.map(gameRow).join('')}</div>`:'<div class="empty-box">No game links yet.</div>');
    }
  }
  panel.innerHTML=html;
}
function setCalFormat(f){state.calFormat=f;renderCalendar()}
function renderRaceChart(){
  const nights=filteredNights(),box=document.getElementById('raceChart');
  if(nights.length<2){box.innerHTML='<div class="empty-box">Race chart appears once 2+ nights are logged.</div>';return}
  const st=computeStandings(nights),top=st.slice(0,5),cols=['#FCDD09','#10b981','#f43f5e','#60a5fa','#c084fc'],W=760,H=180,pad=28,cum={};
  top.forEach(p=>cum[p.player]=[]);
  top.forEach(p=>{let s=0;nights.forEach(n=>{const e=n.entries[p.player]||{},pts=rankPts(e.rapid,n.rapidCanceled)+rankPts(e.blitz)+rankPts(e.bullet)+(Number(e.bountyPts)||0)+(Number(e.underdogPts)||0);s+=pts;cum[p.player].push(s)})});
  const maxY=Math.max(10,...Object.values(cum).flat()),x=i=>pad+i*((W-pad*2)/Math.max(1,nights.length-1)),y=v=>H-pad-(v/maxY)*(H-pad*2);
  let svg=`<svg viewBox="0 0 ${W} ${H}" style="width:100%;min-width:560px;height:auto">`;
  for(let g=0;g<=3;g++){const yy=pad+g*((H-pad*2)/3);svg+=`<line x1="${pad}" y1="${yy}" x2="${W-pad}" y2="${yy}" stroke="rgba(255,255,255,.08)"/>`;}
  top.forEach((p,idx)=>{svg+=`<polyline fill="none" stroke="${cols[idx]}" stroke-width="2.5" points="${cum[p.player].map((v,i)=>`${x(i)},${y(v)}`).join(' ')}"/>`;cum[p.player].forEach((v,i)=>{svg+=`<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="${cols[idx]}"/>`})});
  box.innerHTML=svg+'</svg><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;font-size:11px">'+top.map((p,i)=>`<span><span class="dot" style="background:${cols[i]}"></span>${esc(p.player)} (${cum[p.player].at(-1)})</span>`).join('')+'</div>';
}
function renderHallOfFame(){
  const nights=state.nights;let nw={},lw={rapid:{},blitz:{},bullet:{}},bn={pts:0,who:'—'};
  nights.forEach(n=>{
    const bestTwo=p=>{const e=n.entries[p]||{},pts=[rankPts(e.rapid,n.rapidCanceled),rankPts(e.blitz),rankPts(e.bullet)].sort((a,b)=>b-a);return pts[0]+pts[1]+(Number(e.bountyPts)||0)+(Number(e.underdogPts)||0)};
    const rows=computeStandings([n]).sort((a,b)=>bestTwo(b.player)-bestTwo(a.player)||b.tbGamePts-a.tbGamePts);
    if(rows[0]){const w=rows[0].player,pts=bestTwo(w);nw[w]=(nw[w]||0)+1;if(pts>bn.pts)bn={pts,who:w}}
    ['rapid','blitz','bullet'].forEach(f=>{if(f==='rapid'&&n.rapidCanceled)return;Object.entries(n.entries||{}).forEach(([p,e])=>{if(Number(e[f])===1)lw[f][p]=(lw[f][p]||0)+1})});
  });
  const topOf=o=>Object.entries(o).sort((a,b)=>b[1]-a[1])[0],up=biggestUpset(),w=topOf(nw),br=topOf(lw.blitz),bu=topOf(lw.bullet),ra=topOf(lw.rapid);
  document.getElementById('hofPanel').innerHTML=`
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">MOST NIGHTLY WINS</div><strong>${w?`${esc(w[0])} (${w[1]})`:'—'}</strong></div>
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">HIGHEST NIGHT</div><strong>${bn.pts?`${esc(bn.who)} · ${bn.pts} pts`:'—'}</strong></div>
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">BIGGEST UPSET</div><strong>${up?`${esc(up.winner)} (+${up.diff})`:'—'}</strong></div>
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">RAPID KING</div><strong>${ra?`${esc(ra[0])} (${ra[1]})`:'—'}</strong></div>
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">BLITZ KING</div><strong>${br?`${esc(br[0])} (${br[1]})`:'—'}</strong></div>
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">BULLET KING</div><strong>${bu?`${esc(bu[0])} (${bu[1]})`:'—'}</strong></div>`;
}
function renderAverages(){
  const dated=state.nights.map(n=>({n,d:dateOf(n)})).filter(x=>x.d),latest=dated.map(x=>x.d).sort().at(-1)||MIN_DATE,d=new Date(latest+'T12:00:00Z'),start=new Date(d);
  if(state.avgMode==='week')start.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));else start.setUTCDate(1);
  const end=new Date(start);if(state.avgMode==='week')end.setUTCDate(start.getUTCDate()+6);else{end.setUTCMonth(start.getUTCMonth()+1);end.setUTCDate(0)}
  const iso=x=>x.toISOString().slice(0,10),nights=dated.filter(x=>x.d>=iso(start)&&x.d<=iso(end)).map(x=>x.n);
  document.getElementById('avgLabel').textContent=`${iso(start)} to ${iso(end)} · ${nights.length} night(s)`;
  for(const[id,mode]of[['avgWeek','week'],['avgMonth','month']])document.getElementById(id).classList.toggle('on',state.avgMode===mode);
  const out=document.getElementById('avgResults');out.replaceChildren();
  for(const leg of['rapid','blitz','bullet']){
    const c=document.createElement('div');c.className='card';c.style.margin='0';
    const rows=PLAYERS.filter(p=>!(typeof isRemovedPlayer==='function'&&isRemovedPlayer(p))).map(player=>{const pl=nights.flatMap(n=>{if(leg==='rapid'&&n.rapidCanceled)return[];const v=n.entries[player]?.[leg];return v!=='DNP'&&Number(v)>0?[Number(v)]:[]});return{player,count:pl.length,avg:pl.reduce((a,b)=>a+b,0)/(pl.length||1)}}).filter(r=>r.count>=3).sort((a,b)=>a.avg-b.avg||b.count-a.count);
    c.innerHTML=`<div class="gold" style="font-weight:700;font-size:13px;text-transform:capitalize;margin-bottom:6px">${leg}</div>`+(rows.length?rows.map((r,i)=>`<div style="border-top:1px solid rgba(255,255,255,.08);padding:4px 0;font-size:12px">#${i+1} ${esc(r.player)} · ${r.avg.toFixed(2)} (${r.count})</div>`).join(''):'<div style="font-size:11px;color:#9ca3af">No player has 3 appearances yet.</div>');
    out.appendChild(c);
  }
}
function render(){
  const active=filteredNights(),st=computeStandings(active),canceled=active.length===1&&active[0].rapidCanceled;
  document.getElementById('nightsCountBadge').textContent=`${active.length} night(s) logged (${state.window})`;
  document.getElementById('tableTitle').textContent=state.window==='season'?'Season Standings':state.window==='month'?'This Month Standings':'This Week Standings';
  const top3=st.slice(0,3),order=[{i:1,l:'2nd',m:'🥈',c:''},{i:0,l:'1st',m:'🥇',c:'pod1'},{i:2,l:'3rd',m:'🥉',c:''}];
  document.getElementById('podiumGrid').innerHTML=order.map(({i,l,m,c})=>{
    const p=top3[i];if(!p)return'';
    const isMe=state.user&&p.player.toLowerCase()===state.user.toLowerCase(),b=[];
    if(canceled)b.push('Rapid Canceled');if(p.rapidPts>0)b.push(`Rapid ${p.rapidPts}p`);if(p.blitzPts>0)b.push(`Blitz ${p.blitzPts}p`);if(p.bulletPts>0)b.push(`Bullet ${p.bulletPts}p`);if(p.bountyPts>0)b.push(`Bounty +${p.bountyPts}p`);if(isMe)b.push('⭐ YOU');
    return`<article class="pod ${c}" onclick="openProfile('${esc(p.player)}')"><div style="display:flex;justify-content:space-between;font-size:11px;font-weight:800;color:#d1d5db"><span>${m} ${l} Place</span><span>TB ${p.tbGamePts.toFixed(1)}</span></div><div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:10px"><strong style="font-size:16px">${esc(p.player)}</strong><span class="gold" style="font-size:20px;font-weight:900">${p.totalPts} <small style="color:#9ca3af;font-size:11px">pts</small></span></div><div style="margin-top:8px">${b.map(x=>`<span class="tag">${x}</span>`).join('')}</div></article>`;
  }).join('');
  document.getElementById('standingsBody').innerHTML=st.map((row,i)=>{
    const rank=i+1,rb=rank===1?'gold':rank===2?'#e2e8f0':rank===3?'#fbbf24':'#9ca3af',isMe=state.user&&row.player.toLowerCase()===state.user.toLowerCase();
    const form=row.form.slice(-5).map(f=>`<span class="dot d-${f}"></span>`).join('');
    const rc=canceled?formatLegCell('Canceled',0,true):`<span style="color:#d1d5db">${row.rapidPts} pts</span>`,bc=canceled?formatLegCell(row.blitzRank,row.blitzPts,false):`<span style="color:#d1d5db">${row.blitzPts} pts</span>`,uc=canceled?formatLegCell(row.bulletRank,row.bulletPts,false):`<span style="color:#d1d5db">${row.bulletPts} pts</span>`;
    return`<tr class="${isMe?'me-row':''}"><td style="color:${rb};font-weight:800">#${rank}</td><td class="clickable" onclick="openProfile('${esc(row.player)}')">${esc(row.player)}${isMe?' <span class="gold" style="font-size:10px">(You)</span>':''}</td><td class="c">${form||'—'}</td><td class="c">${rc}</td><td class="c">${bc}</td><td class="c">${uc}</td><td class="r" style="color:#6ee7b7;font-weight:700">+${row.underdogPts}</td><td class="r gold" style="font-weight:800">${row.totalPts}</td><td class="r" style="color:#d1d5db">${row.tbGamePts.toFixed(1)}</td></tr>`;
  }).join('');
  renderMyHQ();renderRaceChart();renderCalendar();renderAverages();renderAwards();renderHunt();renderHallOfFame();renderLiveSchedule();updateAuthBtn();
}
function setWindow(w){state.window=w;['season','month','week'].forEach(x=>document.getElementById('win'+x[0].toUpperCase()+x.slice(1)).classList.toggle('on',w===x));render()}
function populateH2H(){
  const names=[...new Set([...ALL_GAMES.flatMap(g=>[g.white?.username,g.black?.username]).filter(Boolean),...PLAYERS])].filter(p=>!(typeof isRemovedPlayer==='function'&&isRemovedPlayer(p))).sort((a,b)=>a.localeCompare(b));
  const opts=names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join(''),l=document.getElementById('h2hLeft'),r=document.getElementById('h2hRight');
  l.innerHTML=opts;r.innerHTML=opts;if(names.length>1){l.value=names[0];r.value=names[1]}compareH2H();
}
function compareH2H(){
  const a=document.getElementById('h2hLeft').value,b=document.getElementById('h2hRight').value,panel=document.getElementById('h2hPanel');if(!a||!b)return;
  if(a.toLowerCase()===b.toLowerCase()){panel.innerHTML='<div class="score-box" style="text-align:center;color:#9ca3af;font-size:12px">Pick two different players.</div>';return}
  const h2h=ALL_GAMES.filter(g=>{const w=(g.white?.username||'').toLowerCase(),k=(g.black?.username||'').toLowerCase(),al=a.toLowerCase(),bl=b.toLowerCase();return(w===al&&k===bl)||(w===bl&&k===al)});
  let aw=0,bw=0,dr=0;
  h2h.forEach(g=>{const aW=(g.white?.username||'').toLowerCase()===a.toLowerCase();if(g.white?.result==='win')aW?aw++:bw++;else if(g.black?.result==='win')aW?bw++:aw++;else dr++});
  const tot=h2h.length||1,pa=(aw/tot)*100,pd=(dr/tot)*100,pb=(bw/tot)*100;
  panel.innerHTML=`<div class="score-box"><div class="score-row"><div class="score-name">${esc(a)}<div class="gold" style="font-size:20px;font-weight:900">${aw}</div><div style="font-size:10px;color:#9ca3af">WINS</div></div><div style="font-size:11px;color:#9ca3af"><strong style="font-size:14px;color:#fff">${dr}</strong><br>DRAWS</div><div class="score-name">${esc(b)}<div style="font-size:20px;font-weight:900;color:#fda4af">${bw}</div><div style="font-size:10px;color:#9ca3af">WINS</div></div></div><div class="bar-wrap"><div class="bar-a" style="width:${pa}%"></div><div class="bar-d" style="width:${pd}%"></div><div class="bar-b" style="width:${pb}%"></div></div><div style="text-align:center;font-size:11px;color:#9ca3af;margin-top:8px">${h2h.length} game(s)</div>${h2h.length?`<div class="games-scroll" style="margin-top:10px">${h2h.map(gameRow).join('')}</div>`:'<div style="text-align:center;font-size:12px;color:#9ca3af;margin-top:10px">No games yet.</div>'}</div>`;
}
function openProfile(name){
  const modal=document.getElementById('profileModal'),st=computeStandings(state.nights),idx=st.findIndex(r=>r.player.toLowerCase()===name.toLowerCase());
  const row=st[idx]||{player:name,totalPts:0,tbGamePts:0,legsPlayed:0,bountyPts:0,underdogPts:0,form:[]},ps=playerStatsFor(name),trophies=getTrophiesFor(name,row,ps,idx>=0?idx+1:null);
  modal.innerHTML=`<div class="modal"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;font-size:18px">${esc(row.player)}</h3><button class="btn" onclick="closeProfile()">✕</button></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;font-size:12px"><span class="pill p-all">Season: ${row.totalPts} pts</span><span class="pill p-all">Underdog: +${row.underdogPts||0} pts</span><span class="pill p-all">Games: ${ps.my.length} (${ps.w}W-${ps.l}L-${ps.d}D)</span></div>
  <div class="sub-title"><span>Rivalry</span></div><div style="font-size:12px;color:#d1d5db">${ps.nemesis?`👹 Nemesis: <strong>${esc(ps.nemesis[0])}</strong> (${ps.nemesis[1].l}L)`:'👹 Nemesis: None'}<br>${ps.victim?`🍖 Prey: <strong>${esc(ps.victim[0])}</strong> (${ps.victim[1].w}W)`:'🍖 Prey: None'}</div>
  <div class="sub-title"><span>Trophies (${trophies.filter(t=>t.unlocked).length}/${trophies.length})</span></div><div style="display:flex;flex-wrap:wrap;gap:4px">${trophies.map(t=>t.unlocked?`<span class="badge-chip">${t.icon} ${t.name}</span>`:`<span class="pill p-cancel" style="opacity:.6">🔒 ${t.name}</span>`).join('')}</div>
  <div class="sub-title"><span>Recent Games</span></div>${ps.my.length?`<div class="games-scroll">${ps.my.slice(0,10).map(gameRow).join('')}</div>`:'<div class="empty-box">No games recorded yet.</div>'}</div>`;
  modal.classList.remove('hide');
}
function closeProfile(){document.getElementById('profileModal').classList.add('hide')}

/* ===== LINKS & GITHUB ===== */
function setCtrlDate(d){const el=document.getElementById('ctrlDate');if(el){el.value=d;loadDateIntoController(d)}}
function loadDateIntoController(d){const cur=allLinks()[d]||{};document.getElementById('ctrlDate').value=d;document.getElementById('ctrlRapid').value=cur.rapid||'';document.getElementById('ctrlBlitz').value=cur.blitz||'';document.getElementById('ctrlBullet').value=cur.bullet||''}
async function saveFromController(){
  rememberToken();
  const d=document.getElementById('ctrlDate').value,obj=allLinks(),entry={};
  const r=normalizeLink(document.getElementById('ctrlRapid').value),b=normalizeLink(document.getElementById('ctrlBlitz').value),u=normalizeLink(document.getElementById('ctrlBullet').value);
  if(r)entry.rapid=r;if(b)entry.blitz=b;if(u)entry.bullet=u;
  if(Object.keys(entry).length)obj[d]=entry;else delete obj[d];
  saveLinksLocal(obj);
  openAdmin();
  await publishIfPossible();
}
function downloadLinksJson(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(allLinks(),null,2)],{type:'application/json'}));a.download='links.json';a.click();showToast('Downloaded links.json')}
async function ghPut(repo,branch,token,path,content,msg){
  let sha;const g=await fetch(`https://api.github.com/repos/${repo}/contents/${path}?ref=${encodeURIComponent(branch)}`,{cache:'no-store',headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json'}});
  if(g.ok)sha=(await g.json()).sha;else if(g.status!==404)throw new Error('GET '+g.status);
  const bytes=new TextEncoder().encode(content);let bin='';bytes.forEach(b=>bin+=String.fromCharCode(b));
  const body={message:msg,content:btoa(bin),branch};if(sha)body.sha=sha;
  const p=await fetch(`https://api.github.com/repos/${repo}/contents/${path}`,{method:'PUT',headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!p.ok)throw new Error('PUT '+p.status+': '+await p.text());
}
async function publishLinksToGitHub(silent=false){
  const st=document.getElementById('ctrlStatus'),token=(document.getElementById('ctrlToken')?.value||localStorage.getItem('exhibit_gh_token')||'').trim();
  const repo=(document.getElementById('ctrlRepo')?.value||localStorage.getItem('exhibit_gh_repo')||'etpucci/exhibitC-chess-leaderboard').trim();
  const branch=(document.getElementById('ctrlBranch')?.value||localStorage.getItem('exhibit_gh_branch')||'main').trim();
  if(!token){if(st)st.textContent='⚠️ Enter GitHub token first!';return false}
  localStorage.setItem('exhibit_gh_token',token);localStorage.setItem('exhibit_gh_repo',repo);localStorage.setItem('exhibit_gh_branch',branch);
  if(st){st.textContent='⏳ Publishing links.json to GitHub…';st.style.color='#93c5fd'}
  try{
    const merged=allLinks();
    await ghPut(repo,branch,token,'links.json',JSON.stringify(merged,null,2),'Update links & manual bounty config');
    localStorage.removeItem('exhibit_links_dirty');
    if(st){st.textContent='✅ Published links.json! Phones will see it in ~30s.';st.style.color='#6ee7b7'}
    if(!silent)showToast('Published links.json to GitHub!');
    return true;
  }catch(e){
    if(st){st.textContent='❌ '+e.message;st.style.color='#fda4af'}
    if(!silent)showToast('Publish failed: '+e.message);
    return false;
  }
}
async function publishLeaderboardToGitHub(){
  const st=document.getElementById('ctrlStatus'),token=(document.getElementById('ctrlToken')?.value||localStorage.getItem('exhibit_gh_token')||'').trim();
  const repo=(document.getElementById('ctrlRepo')?.value||localStorage.getItem('exhibit_gh_repo')||'etpucci/exhibitC-chess-leaderboard').trim();
  const branch=(document.getElementById('ctrlBranch')?.value||localStorage.getItem('exhibit_gh_branch')||'main').trim();
  if(!token){if(st)st.textContent='⚠️ Enter GitHub token';return}
  localStorage.setItem('exhibit_gh_token',token);localStorage.setItem('exhibit_gh_repo',repo);localStorage.setItem('exhibit_gh_branch',branch);
  if(st)st.textContent='⏳ Publishing leaderboard.json…';
  try{await ghPut(repo,branch,token,'leaderboard.json',JSON.stringify({updated_at:new Date().toISOString(),nights:state.nights},null,2),'Update leaderboard');if(st)st.textContent='✅ Published leaderboard.json!';showToast('Published leaderboard.json!')}catch(e){if(st)st.textContent='❌ '+e.message}
}

function copyRecap(){
  const st=computeStandings(state.nights),[p1,p2,p3]=st,cfg=getBountyCfg();
  const text=[`🏆 exhibit Chess Club — ${todayEAT()}`,`🥇 ${p1?`${p1.player} — ${p1.totalPts} pts`:''}`,`🥈 ${p2?`${p2.player} — ${p2.totalPts} pts`:''}`,`🥉 ${p3?`${p3.player} — ${p3.totalPts} pts`:''}`,`🎯 Weekly (${manualWeeklyDate()}): ${manualWeeklyTarget()} (+${cfg.weeklyPot}) | ⚡ Daily: ${manualDailyTarget(todayEAT())} (+${cfg.dailyPot})`,'👑 Boss: +5 win / +2 draw | 🛡️ All-legs completer +1'].join('\n');
  navigator.clipboard?.writeText(text);showToast('Recap copied!');
}
function downloadStory(){
  const st=computeStandings(state.nights).slice(0,3),c=document.createElement('canvas');c.width=1080;c.height=1920;const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,1080,1920);g.addColorStop(0,'#090b0f');g.addColorStop(1,'#171c26');ctx.fillStyle=g;ctx.fillRect(0,0,1080,1920);
  ctx.fillStyle='#FCDD09';ctx.font='bold 44px Inter, sans-serif';ctx.fillText('EXHIBIT CHESS CLUB',80,160);ctx.fillStyle='#9ca3af';ctx.font='28px Inter, sans-serif';ctx.fillText('NIGHTLY GAUNTLET · STANDINGS',80,210);
  st.forEach((p,i)=>{const y=360+i*260;ctx.fillStyle='rgba(17,21,29,.95)';ctx.strokeStyle=i===0?'#FCDD09':'rgba(255,255,255,.15)';ctx.lineWidth=4;ctx.fillRect(80,y,920,210);ctx.strokeRect(80,y,920,210);ctx.fillStyle=i===0?'#FCDD09':'#e5e7eb';ctx.font='bold 34px Inter, sans-serif';ctx.fillText(`#${i+1} ${p.player}`,120,y+75);ctx.fillStyle='#FCDD09';ctx.font='bold 54px Inter, sans-serif';ctx.fillText(`${p.totalPts} pts`,120,y+155)});
  const a=document.createElement('a');a.download=`exhibit-recap-${todayEAT()}.png`;a.href=c.toDataURL('image/png');a.click();
}
function showToast(msg){const t=document.getElementById('toastText'),b=document.getElementById('toastBanner');if(t)t.textContent=msg;if(b){b.classList.remove('hide');b.classList.add('toast-show');setTimeout(()=>{b.classList.add('hide');b.classList.remove('toast-show')},3500)}}

/* EVENTS & BOOT */
document.getElementById('h2hBtn').addEventListener('click',compareH2H);
document.getElementById('h2hLeft').addEventListener('change',compareH2H);
document.getElementById('h2hRight').addEventListener('change',compareH2H);
document.getElementById('calPrev').addEventListener('click',()=>{const[y,m]=state.calMonth.split('-').map(Number),k=new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);if(k>=MIN_DATE.slice(0,7)){state.calMonth=k;renderCalendar()}});
document.getElementById('calNext').addEventListener('click',()=>{const[y,m]=state.calMonth.split('-').map(Number);state.calMonth=new Date(Date.UTC(y,m,1)).toISOString().slice(0,7);renderCalendar()});
document.getElementById('calToday').addEventListener('click',()=>{const t=todayEAT();state.calMonth=t.slice(0,7);state.calSelected=t;state.calFormat='summary';renderCalendar()});
document.getElementById('avgWeek').addEventListener('click',()=>{state.avgMode='week';renderAverages()});
document.getElementById('avgMonth').addEventListener('click',()=>{state.avgMode='month';renderAverages()});
document.getElementById('rulesToggle').addEventListener('click',()=>document.getElementById('rulesPanel').classList.toggle('hide'));
document.getElementById('hofToggle').addEventListener('click',()=>document.getElementById('hofPanel').classList.toggle('hide'));
document.getElementById('toastClose').addEventListener('click',()=>{const b=document.getElementById('toastBanner');b.classList.add('hide');b.classList.remove('toast-show')});
document.getElementById('copyIgBtn').addEventListener('click',copyRecap);
document.getElementById('downloadStoryBtn').addEventListener('click',downloadStory);

async function syncLiveJson(){
  try{
    const r=await fetch('./leaderboard.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;
    const d=await r.json();
    if(Array.isArray(d.nights)){
      const mp=new Map([[DEC29.date,structuredClone(DEC29)]]);
      d.nights.filter(n=>dateOf(n)>=MIN_DATE&&n.entries).forEach(n=>mp.set(dateOf(n),{...n,entries:normEntries(n.entries)}));
      state.nights=applyAdminOverridesToNights([...mp.values()].sort((a,b)=>dateOf(a).localeCompare(dateOf(b))));
      state.calSelected=dateOf(state.nights.at(-1));state.calMonth=state.calSelected.slice(0,7);
      render();
    }
  }catch(_){}
}
async function loadGames(){
  try{
    const r=await fetch('./games.json?t='+Date.now(),{cache:'no-store'});
    if(r.ok){
      const d=await r.json();ALL_GAMES=Array.isArray(d.games)?d.games:[];
      ALL_GAMES.forEach(g=>{playerName(g.white?.username);playerName(g.black?.username)});
    }
  }catch(_){}
  populateH2H();renderCalendar();renderAwards();renderHallOfFame();render();
}
async function loadLinksJson(){
  const stored=getStoredLinks();
  if(state.isAdmin&&localStorage.getItem('exhibit_links_dirty')){
    UPCOMING_LINKS=stored;
    showToast('You have unpublished admin changes. Open Admin and press Publish.');
  }else{
    try{
      const r=await fetch('./links.json?t='+Date.now(),{cache:'no-store'});
      if(r.ok){
        UPCOMING_LINKS=await r.json();
        localStorage.setItem('exhibit_links_json',JSON.stringify(UPCOMING_LINKS));
        localStorage.removeItem('exhibit_links_dirty');
      }
    }catch(_){if(Object.keys(stored).length)UPCOMING_LINKS=stored}
  }
  renderLiveSchedule();renderHunt();
}

(async()=>{
  state.nights=applyAdminOverridesToNights(state.nights);
  render();populateH2H();await loadLinksJson();syncLiveJson();loadGames();
  if(!state.user)setTimeout(()=>openAuth(true),250);
  setInterval(()=>{const e=eatNowParts(),clk=document.getElementById('eatClock');if(clk)clk.textContent=`${String(e.H).padStart(2,'0')}:${String(e.M).padStart(2,'0')}:${String(e.S).padStart(2,'0')} EAT`},1000);
  renderLiveSchedule();setInterval(renderLiveSchedule,30000);
})();
