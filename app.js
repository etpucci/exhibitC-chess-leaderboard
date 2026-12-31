const PLAYERS=['puccithemachine','kidusyz','Robel2705','MATITOCOLD1','nimo_5','RPGamU','abenu082'];
const PTS={1:10,2:7,3:5,4:3,5:2,6:1,7:.5,DNP:0};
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
const HUNT_OVR={'2026-12-28':'2027-01-02'};
const CLUB_URL='https://www.chess.com/club/exhibitc';
let UPCOMING_LINKS={'2026-12-31':{rapid:'https://www.chess.com/play/tournament/31376016'}};

const SCHEDULE=[
  {f:'rapid',  name:'Rapid',  startH:20, startM:30, endH:21, endM:0},
  {f:'blitz',  name:'Blitz',  startH:21, startM:5,  endH:21, endM:25},
  {f:'bullet', name:'Bullet', startH:21, startM:30, endH:22, endM:0}
];

let state={calMonth:'2026-12',calSelected:'2026-12-29',calFormat:'summary',avgMode:'week',window:'season',nights:[structuredClone(DEC29)],user:localStorage.getItem('exhibit_session')||''};
let ALL_GAMES=[];

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const addDays=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const mondayOf=d=>addDays(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
const huntDate=m=>HUNT_OVR[m]||addDays(m,[...m].reduce((h,c)=>(h*31+c.charCodeAt(0))>>>0,7)%7);
const dateOf=n=>{const d=String(n?.date||n?.id||'').slice(0,10);return /^\d{4}-\d{2}-\d{2}$/.test(d)?d:null};

function eatNowParts(){
  const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Addis_Ababa',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).formatToParts(new Date());
  const v=k=>p.find(x=>x.type===k)?.value||'';
  return {y:v('year'),m:v('month'),d:v('day'),H:Number(v('hour')),M:Number(v('minute')),S:Number(v('second')),date:`${v('year')}-${v('month')}-${v('day')}`};
}
function todayEAT(){return eatNowParts().date}
const hhmm=(h,m)=>`${((h+11)%12)+1}:${String(m).padStart(2,'0')} ${h>=12?'PM':'AM'}`;

function normalizeLink(val){
  const s=(val||'').trim();
  if(!s)return '';
  if(/^\d+$/.test(s))return `https://www.chess.com/play/tournament/${s}`;
  if(/^https?:\/\//i.test(s))return s;
  if(/^[a-z0-9-]+$/i.test(s))return `https://www.chess.com/play/tournament/${s}`;
  return s;
}

function renderLiveSchedule(){
  const e=eatNowParts();
  const clk=document.getElementById('eatClock');
  if(clk)clk.textContent=`${String(e.H).padStart(2,'0')}:${String(e.M).padStart(2,'0')}:${String(e.S).padStart(2,'0')} EAT`;
  const nowMin=e.H*60+e.M+e.S/60;
  const over=UPCOMING_LINKS[e.date]||{};
  const box=document.getElementById('liveSchedule');
  if(!box)return;
  box.innerHTML=SCHEDULE.map(l=>{
    const start=l.startH*60+l.startM, end=l.endH*60+l.endM, regOpen=start-60;
    const regH=Math.floor(regOpen/60), regM=regOpen%60;
    let cls='done',label='',sub='',url=over[l.f]||CLUB_URL;
    const diff=m=>{const mm=Math.max(0,Math.round(m-nowMin));return mm>=60?`${Math.floor(mm/60)}h ${mm%60}m`:`${mm}m`};
    if(nowMin<regOpen){
      cls='closed';
      label=`${l.name} · ${hhmm(l.startH,l.startM)}`;
      sub=`Registration opens in ${diff(regOpen)} (${hhmm(regH,regM)})`;
    }else if(nowMin<start){
      cls='open';
      label=`Join ${l.name} Now ↗`;
      sub=`Starts in ${diff(start)} · closes at ${hhmm(l.startH,l.startM)}`;
    }else if(nowMin<end){
      cls='live';
      label=`🔴 ${l.name.toUpperCase()} LIVE NOW ↗`;
      sub=`Started ${hhmm(l.startH,l.startM)}`;
    }else{
      cls='done';
      label=`${l.name} finished`;
      sub=`Started ${hhmm(l.startH,l.startM)}`;
    }
    return `<a class="live-pill ${cls}" href="${esc(url)}" target="_blank" rel="noopener"><strong>${label}</strong><span style="color:#9ca3af">${sub}</span></a>`;
  }).join('');
}

/* ===== MEMBER LOGIN & PLAYER HQ ===== */
function getMemberPins(){try{return JSON.parse(localStorage.getItem('exhibit_pins')||'{}')}catch(_){return {}}}
function setMemberPin(user,pin){const m=getMemberPins();m[user.toLowerCase()]=pin;localStorage.setItem('exhibit_pins',JSON.stringify(m))}
function openAuth(){
  const bg=document.getElementById('authModal');
  const names=[...new Set([...PLAYERS,...ALL_GAMES.flatMap(g=>[g.white?.username,g.black?.username]).filter(Boolean)])].sort((a,b)=>a.localeCompare(b));
  const cur=state.user;
  if(cur){
    bg.innerHTML=`<div class="modal" style="max-width:440px">
      <div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;font-size:17px">👤 Signed in as <span class="gold">${esc(cur)}</span></h3><button class="btn" onclick="closeAuth()">✕</button></div>
      <p style="font-size:12px;color:#9ca3af;margin:10px 0">Your Player HQ is active on the main page.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn gold" onclick="closeAuth();scrollToHq()">Open My HQ</button>
        <button class="btn" onclick="signOutMember()">Sign Out / Switch Player</button>
      </div>
    </div>`;
  }else{
    bg.innerHTML=`<div class="modal" style="max-width:440px">
      <div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;font-size:17px">👤 Club Member Sign In</h3><button class="btn" onclick="closeAuth()">✕</button></div>
      <p style="font-size:12px;color:#9ca3af;margin:8px 0 12px">Pick your Chess.com club username and set a 4-digit PIN (first time defaults to <code>1234</code>). Saved on this device for fun personal stats.</p>
      <label style="font-size:11px;color:#9ca3af;font-weight:700">CHESS.COM USERNAME
        <select id="authUser" class="sel" style="width:100%;margin-top:4px">${names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select>
      </label>
      <label style="font-size:11px;color:#9ca3af;font-weight:700;display:block;margin-top:10px">4-DIGIT PIN (optional — default 1234)
        <input id="authPin" class="sel" type="password" inputmode="numeric" maxlength="4" style="width:100%;margin-top:4px" placeholder="1234">
      </label>
      <div style="display:flex;gap:8px;margin-top:14px">
        <button class="btn gold" style="border-color:rgba(252,221,9,.5)" onclick="signInMember()">Enter Club HQ</button>
        <button class="btn" onclick="closeAuth()">Cancel</button>
      </div>
    </div>`;
  }
  bg.classList.remove('hide');
}
function closeAuth(){document.getElementById('authModal').classList.add('hide')}
function signInMember(){
  const u=document.getElementById('authUser').value;
  const pin=(document.getElementById('authPin').value||'1234').trim();
  const pins=getMemberPins();
  const existing=pins[u.toLowerCase()];
  if(existing && existing!==pin){
    showToast('Wrong PIN for '+u+' (try again or clear site data)');
    return;
  }
  if(!existing)setMemberPin(u,pin);
  state.user=u;
  localStorage.setItem('exhibit_session',u);
  closeAuth();
  render();
  showToast('Welcome, '+u+'! Player HQ unlocked.');
  setTimeout(scrollToHq,150);
}
function signOutMember(){
  state.user='';
  localStorage.removeItem('exhibit_session');
  closeAuth();
  render();
  showToast('Signed out.');
}
function scrollToHq(){
  const el=document.getElementById('myHqCard');
  if(el&&!el.classList.contains('hide'))el.scrollIntoView({behavior:'smooth',block:'start'});
}
function setH2HWith(opp){
  const a=state.user,b=opp;if(!a||!b)return;
  const l=document.getElementById('h2hLeft'),r=document.getElementById('h2hRight');
  if(l&&[...l.options].some(o=>o.value===a))l.value=a;
  if(r&&[...r.options].some(o=>o.value===b))r.value=b;
  compareH2H();
  document.getElementById('h2hSection')?.scrollIntoView({behavior:'smooth',block:'start'});
}
function playerStatsFor(name){
  const low=(name||'').toLowerCase();
  const my=ALL_GAMES.filter(g=>[g.white?.username,g.black?.username].some(u=>(u||'').toLowerCase()===low));
  let w=0,l=0,d=0,ratings={},rivals={},upsets=[];
  my.forEach(g=>{
    const isW=(g.white?.username||'').toLowerCase()===low,me=isW?g.white:g.black,opp=isW?g.black:g.white;
    const f=(g.format||'').toLowerCase();
    if(me?.rating)ratings[f]=me.rating;
    if(me?.result==='win')w++;else if(opp?.result==='win')l++;else d++;
    if(opp?.username){
      const k=opp.username;rivals[k]=rivals[k]||{g:0,w:0,l:0};rivals[k].g++;
      if(me?.result==='win')rivals[k].w++;else if(opp?.result==='win')rivals[k].l++;
      if(opp?.rating&&me?.rating&&opp.rating>me.rating&&me.result==='win')upsets.push({opp:k,diff:opp.rating-me.rating,date:g.date});
    }
  });
  const entries=Object.entries(rivals);
  const victim=entries.filter(([,o])=>o.w>0).sort((a,b)=>b[1].w-a[1].w||b[1].g-a[1].g)[0];
  const nemesis=entries.filter(([,o])=>o.l>0).sort((a,b)=>b[1].l-a[1].l||b[1].g-a[1].g)[0];
  upsets.sort((a,b)=>b.diff-a.diff);
  return {my,w,l,d,ratings,rivals:entries,victim,nemesis,upset:upsets[0]||null};
}
function renderMyHQ(){
  const card=document.getElementById('myHqCard');
  if(!card)return;
  if(!state.user){card.classList.add('hide');card.innerHTML='';return}
  const u=state.user,st=computeStandings(filteredNights()),row=st.find(r=>r.player.toLowerCase()===u.toLowerCase()),rank=row?st.indexOf(row)+1:null;
  const ps=playerStatsFor(u);
  const badges=[];
  if(rank===1)badges.push('👑 Club Leader');
  if(rank&&rank<=3)badges.push('🥇 Podium Finisher');
  if(row&&row.bountyPts>0)badges.push('🎯 Giant Slayer (+'+row.bountyPts+')');
  if(ps.upset)badges.push(`⚡ Upset Artist (+${ps.upset.diff} vs ${ps.upset.opp})`);
  if(row&&row.legsPlayed>=2)badges.push('🛡️ Ironman');
  if(row&&row.form.slice(-3).every(x=>x==='win'))badges.push('🔥 Hot Streak');
  if(ps.victim)badges.push(`🗡️ Owns ${ps.victim[0]}`);
  if(ps.my.length>=3)badges.push('⚔️ Club Regular');
  if(!badges.length)badges.push('♟️ Rookie Grinder');

  const ratingPills=['rapid','blitz','bullet'].filter(f=>ps.ratings[f]).map(f=>`<span class="pill p-${f}">${f.toUpperCase()} ${ps.ratings[f]}</span>`).join(' ');
  const form=(row?.form||[]).slice(-5).map(f=>`<span class="dot d-${f}"></span>`).join('');

  card.classList.remove('hide');
  card.innerHTML=`
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
      <div>
        <div style="font-size:11px;font-weight:800;letter-spacing:.06em;color:#FCDD09">👤 MY PLAYER HQ · ${esc(u)}</div>
        <div style="font-size:22px;font-weight:900;margin-top:4px">
          ${rank?`Rank #${rank}`:'Unranked'} · <span class="gold">${row?row.totalPts:0} pts</span>
          <span style="font-size:12px;color:#9ca3af;font-weight:600">(TB ${row?row.tbGamePts.toFixed(1):'0.0'})</span>
        </div>
        <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          ${form?`<span style="font-size:11px;color:#9ca3af">Form: ${form}</span>`:''}
          <span class="pill p-all">${ps.my.length} games · ${ps.w}W-${ps.l}L-${ps.d}D</span>
          ${ratingPills}
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn gold" style="border-color:rgba(252,221,9,.5)" onclick="copyMyCard()">📋 Copy My Flex Card</button>
        <button class="btn" onclick="openProfile('${esc(u)}')">View Full Card</button>
        <button class="btn" onclick="signOutMember()">Sign Out</button>
      </div>
    </div>
    <div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:2px">${badges.map(b=>`<span class="badge-chip">${b}</span>`).join('')}</div>
    <div class="grid3" style="margin-top:12px">
      <div class="card" style="margin:0;padding:10px">
        <div style="font-size:10px;color:#9ca3af;font-weight:700">FAVORITE VICTIM</div>
        <div style="font-weight:800;margin-top:3px">${ps.victim?`${esc(ps.victim[0])}`:'—'}</div>
        <div style="font-size:11px;color:#6ee7b7">${ps.victim?`${ps.victim[1].w} win(s) vs them`:'Beat someone to claim'}</div>
      </div>
      <div class="card" style="margin:0;padding:10px">
        <div style="font-size:10px;color:#9ca3af;font-weight:700">NEMESIS (SCOUT THEM)</div>
        <div style="font-weight:800;margin-top:3px">${ps.nemesis?`${esc(ps.nemesis[0])}`:'—'}</div>
        <div style="font-size:11px;color:#fda4af">${ps.nemesis?`Lost ${ps.nemesis[1].l} time(s)`:'No nemesis yet'}</div>
        ${ps.nemesis?`<button class="btn" style="margin-top:6px;padding:4px 8px;font-size:10px" onclick="setH2HWith('${esc(ps.nemesis[0])}')">⚔️ Scout H2H</button>`:''}
      </div>
      <div class="card" style="margin:0;padding:10px">
        <div style="font-size:10px;color:#9ca3af;font-weight:700">WIN RATE / BEST UPSET</div>
        <div style="font-weight:800;margin-top:3px">${ps.my.length?Math.round(ps.w/ps.my.length*100):0}% wins</div>
        <div style="font-size:11px;color:#fcd34d">${ps.upset?`+${ps.upset.diff} upset vs ${esc(ps.upset.opp)}`:'No rating upset logged yet'}</div>
      </div>
    </div>
    <div class="sub-title"><span>My Recent Games (${ps.my.length})</span></div>
    ${ps.my.length?`<div class="games-scroll">${ps.my.slice(0,5).map(gameRow).join('')}</div>`:'<div class="empty-box">No games logged for you in games.json yet — play tonight!</div>'}
  `;
}
function copyMyCard(){
  if(!state.user)return;
  const u=state.user,st=computeStandings(filteredNights()),row=st.find(r=>r.player.toLowerCase()===u.toLowerCase()),rank=row?st.indexOf(row)+1:null;
  const ps=playerStatsFor(u);
  const lines=[
    `♟️ exhibit CHESS CLUB — ${u} Player Card`,
    `🏆 Season Rank: ${rank?'#'+rank:'Unranked'} (${row?row.totalPts:0} pts, TB ${row?row.tbGamePts.toFixed(1):'0.0'})`,
    `📊 Record: ${ps.my.length} games (${ps.w}W-${ps.l}L-${ps.d}D · ${ps.my.length?Math.round(ps.w/ps.my.length*100):0}%)`,
    ps.victim?`🗡️ Favorite victim: ${ps.victim[0]} (${ps.victim[1].w}W)`:'',
    ps.nemesis?`👹 Nemesis: ${ps.nemesis[0]} (${ps.nemesis[1].l}L)`:'',
    ps.upset?`⚡ Biggest upset: +${ps.upset.diff} vs ${ps.upset.opp}`:'',
    `👀 Live board: https://etpucci.github.io/exhibitC-chess-leaderboard/`
  ].filter(Boolean).join('\n');
  navigator.clipboard?.writeText(lines);
  showToast('Flex card copied for IG/group chat!');
}
function updateAuthBtn(){
  const b=document.getElementById('memberBtn');
  if(b)b.textContent=state.user?`👤 ${state.user}`:'👤 Sign In';
}

/* ===== EXISTING LEADERBOARD LOGIC ===== */
function rankPts(r,c=false){return c||r==='DNP'||r==null?0:(PTS[Number(r)]??.5)}
function playerName(name){
  if(!name)return '';
  let k=PLAYERS.find(p=>p.toLowerCase()===name.toLowerCase());
  if(!k){PLAYERS.push(name);k=name}
  return k;
}
function normEntries(entries){
  return Object.fromEntries(Object.entries(entries||{}).map(([n,e])=>[playerName(n),e]));
}
function huntTarget(monday){
  const last=state.nights.filter(n=>dateOf(n)>=addDays(monday,-7)&&dateOf(n)<monday);
  const ranked=PLAYERS.map(player=>{
    const pl=last.flatMap(n=>['rapid','blitz','bullet'].filter(l=>!(l==='rapid'&&n.rapidCanceled)).map(l=>Number(n.entries[player]?.[l])).filter(v=>v>0));
    return{player,count:pl.length,avg:pl.reduce((a,b)=>a+b,0)/(pl.length||1)};
  }).filter(r=>r.count>=3).sort((a,b)=>a.avg-b.avg||b.count-a.count||a.player.localeCompare(b.player));
  if(ranked.length)return ranked[0].player;
  let past=state.nights.filter(n=>dateOf(n)<monday);if(!past.length)past=state.nights.slice(0,1);
  const sc=p=>past.reduce((s,n)=>{const e=n.entries[p]||{};return s+rankPts(e.rapid,n.rapidCanceled)+rankPts(e.blitz)+rankPts(e.bullet)},0);
  return [...PLAYERS].sort((a,b)=>sc(b)-sc(a))[0]||'—';
}
function filteredNights(){
  const all=state.nights;
  if(state.window==='season')return all;
  const t=todayEAT();
  if(state.window==='month'){const ym=t.slice(0,7);return all.filter(n=>dateOf(n)?.slice(0,7)===ym)}
  const mon=mondayOf(t),sun=addDays(mon,6);
  return all.filter(n=>dateOf(n)>=mon&&dateOf(n)<=sun);
}
function computeStandings(list){
  const totals=new Map();
  for(const p of PLAYERS)totals.set(p,{player:p,rapidPts:0,blitzPts:0,bulletPts:0,rapidRank:null,blitzRank:null,bulletRank:null,totalPts:0,tbGamePts:0,legsPlayed:0,bountyPts:0,form:[]});
  const single=list.length===1;
  for(const n of list)for(const p of PLAYERS){
    const e=n.entries[p]||{rapid:'DNP',blitz:'DNP',bullet:'DNP',tbGamePts:0};
    const r=rankPts(e.rapid,n.rapidCanceled),bz=rankPts(e.blitz),bu=rankPts(e.bullet),row=totals.get(p);
    row.rapidPts+=r;row.blitzPts+=bz;row.bulletPts+=bu;
    const bn=Number(e.bountyPts)||0;
    row.totalPts+=r+bz+bu+bn;row.bountyPts+=bn;row.tbGamePts+=Number(e.tbGamePts)||0;
    if(!n.rapidCanceled&&e.rapid!=='DNP')row.legsPlayed++;
    if(e.blitz!=='DNP')row.legsPlayed++;
    if(e.bullet!=='DNP')row.legsPlayed++;
    if(r+bz+bu+bn>0)row.form.push('win');
    else if(e.rapid!=='DNP'||e.blitz!=='DNP'||e.bullet!=='DNP')row.form.push('draw');
    else row.form.push('none');
    if(single){row.rapidRank=n.rapidCanceled?'Canceled':e.rapid;row.blitzRank=e.blitz;row.bulletRank=e.bullet}
  }
  return [...totals.values()].sort((a,b)=>b.totalPts-a.totalPts||b.tbGamePts-a.tbGamePts||a.player.localeCompare(b.player));
}
function formatLegCell(rank,pts,canceled){
  if(canceled)return '<span style="background:rgba(255,255,255,.04);padding:2px 7px;border-radius:6px;color:#6b7280;font-size:11px">Canceled · 0</span>';
  if(rank==='DNP'||rank==null)return '<span style="color:#6b7280;font-size:12px">DNP · 0</span>';
  return `<strong>#${rank}</strong> <span style="color:#9ca3af;font-size:11px">(${pts})</span>`;
}
function fmtPill(f){const key=(f||'all').toLowerCase();return `<span class="pill p-${key}">${key[0].toUpperCase()+key.slice(1)}</span>`}
function resultText(g){return g.white?.result==='win'?'1-0':g.black?.result==='win'?'0-1':'½-½'}
function gameRow(g){
  const w=g.white?.username,k=g.black?.username,wr=g.white?.result==='win',br=g.black?.result==='win';
  const bIcon=g.bountyWin?' 🎯':'';
  return `<div class="game-row">
    <div class="col-fmt">${fmtPill(g.format)}</div>
    <div class="game-match"><span class="${wr?'win-name':''}">${esc(w)}</span> vs <span class="${br?'win-name':''}">${esc(k)}</span>${bIcon}</div>
    <span class="res ${(wr||br)?'res-w':''}">${resultText(g)}</span>
    <a class="btn" style="padding:5px 9px;font-size:11px" target="_blank" rel="noopener" href="${esc(g.url)}">View ↗</a>
  </div>`;
}
function biggestUpset(){
  let best=null;
  ALL_GAMES.forEach(g=>{
    const wr=g.white?.result==='win',br=g.black?.result==='win';
    if(!wr&&!br)return;
    const win=wr?g.white:g.black,los=wr?g.black:g.white;
    if(!win.rating||!los.rating)return;
    const diff=los.rating-win.rating;
    if(diff>0&&(!best||diff>best.diff))best={winner:win.username,loser:los.username,diff,date:g.date,format:g.format,url:g.url};
  });
  return best;
}
function renderHunt(){
  const today=todayEAT(),m=mondayOf(today),d=huntDate(m);
  const lbl=new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'});
  document.getElementById('huntTarget').textContent=huntTarget(m);
  document.getElementById('huntDay').textContent=d===today?'Tonight! Rapid starts 8:30 PM EAT':d>today?`Hunt night: ${lbl}`:'Hunt finished. Next one appears Monday.';
  const last=state.nights.at(-1);
  const winners=last?Object.entries(last.entries||{}).filter(([,e])=>Number(e.bountyPts)>0).map(([p])=>p):[];
  document.getElementById('huntWinner').textContent=winners.length?`⚡ Giant Killer claimed: ${winners.join(' & ')} (+5 pts)`:'';
}
function renderAwards(){
  const n=state.nights.at(-1),rows=computeStandings([n]);
  const set=(id,t)=>{const el=document.getElementById(id);if(el)el.textContent=t};
  const names=l=>l.length>3?`${l.length} players tied`:l.map(r=>r.player).join(' & ');
  const lead=k=>{const mx=Math.max(0,...rows.map(r=>r[k]));return{mx,list:mx>0?rows.filter(r=>r[k]===mx):[]}};
  const iron=lead('legsPlayed'),top=lead('tbGamePts'),giants=rows.filter(r=>r.bountyPts>0);
  set('awardIronmanPlayer',names(iron.list)||'—');set('awardIronmanNote',`Most legs completed (${iron.mx}) · ${dateOf(n)||''}`);
  set('awardGiantPlayer',names(giants)||'Unclaimed');set('awardGiantNote',`Beat the bounty target · ${dateOf(n)||''}`);
  const up=biggestUpset();
  if(up){set('awardStreakPlayer',`${up.winner} beat ${up.loser}`);set('awardStreakNote',`+${up.diff} rating upset · ${up.date}`);}
  else{set('awardStreakPlayer',names(top.list)||'—');set('awardStreakNote',`Most game points (${top.mx.toFixed(1)}) · ${dateOf(n)||''}`);}
}
function renderCalendar(){
  const [y,m]=state.calMonth.split('-').map(Number),first=new Date(Date.UTC(y,m-1,1));
  document.getElementById('calMonth').textContent=first.toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'});
  const grid=document.getElementById('calDays');grid.replaceChildren();
  for(let i=0;i<(first.getUTCDay()+6)%7;i++)grid.appendChild(document.createElement('span'));
  const cnt=new Date(Date.UTC(y,m,0)).getUTCDate();
  for(let d=1;d<=cnt;d++){
    const date=state.calMonth+'-'+String(d).padStart(2,'0');
    const exists=state.nights.some(n=>dateOf(n)===date)||ALL_GAMES.some(g=>g.date===date);
    const b=document.createElement('button');b.type='button';b.textContent=d;b.disabled=date<MIN_DATE||!exists;
    b.className=date===state.calSelected?'sel':exists?'on':'';
    if(!b.disabled)b.addEventListener('click',()=>{state.calSelected=date;state.calFormat='summary';renderCalendar()});
    grid.appendChild(b);
  }
  const panel=document.getElementById('calResults'),n=state.nights.find(x=>dateOf(x)===state.calSelected);
  const dayGames=ALL_GAMES.filter(g=>g.date===state.calSelected);
  if(!n&&!dayGames.length){panel.innerHTML='<div class="empty-box">No recorded tournament results for this date.</div>';return}
  const rapidCancelled=n?n.rapidCanceled:!dayGames.some(g=>(g.format||'').toLowerCase()==='rapid');
  const tabs=['summary','rapid','blitz','bullet'];
  let html='<div class="cal-head"><div><strong>'+state.calSelected+'</strong> <span style="color:#9ca3af;font-size:11px">· Nightly Championship</span> '+(rapidCancelled?'<span class="pill p-cancel">Rapid Canceled</span>':'')+'</div></div>';
  html+='<div class="seg-tabs">'+tabs.map(t=>'<button type="button" class="'+(state.calFormat===t?'on':'')+'" onclick="setCalFormat(\''+t+'\')">'+(t[0].toUpperCase()+t.slice(1))+'</button>').join('')+'</div>';
  if(state.calFormat==='summary'){
    if(n){
      const bestTwo=p=>{const e=n.entries[p]||{},pts=[rankPts(e.rapid,n.rapidCanceled),rankPts(e.blitz),rankPts(e.bullet)].sort((a,b)=>b-a);return pts[0]+pts[1]+(Number(e.bountyPts)||0)};
      const rows=computeStandings([n]).sort((a,b)=>bestTwo(b.player)-bestTwo(a.player)||b.tbGamePts-a.tbGamePts);
      html+='<div class="sub-title"><span>Nightly Standings</span><span>Best 2 + Bounty + TB</span></div>';
      html+='<div style="overflow-x:auto"><table class="num"><thead><tr><th>#</th><th>Player</th><th class="c">R</th><th class="c">B</th><th class="c">Bu</th><th class="r">Nightly</th><th class="r">TB</th></tr></thead><tbody>'+rows.map((r,i)=>
        `<tr class="${state.user&&r.player.toLowerCase()===state.user.toLowerCase()?'me-row':''}"><td class="${i===0?'rank-1':i===1?'rank-2':i===2?'rank-3':''}">#${i+1}</td><td class="clickable" onclick="openProfile('${esc(r.player)}')">${esc(r.player)}${state.user&&r.player.toLowerCase()===state.user.toLowerCase()?' (You)':''}</td><td class="c" style="color:#6ee7b7">${rapidCancelled?'—':(r.rapidPts||'—')}</td><td class="c" style="color:#fcd34d">${r.blitzPts||'—'}</td><td class="c" style="color:#fda4af">${r.bulletPts||'—'}</td><td class="r gold" style="font-weight:800">${bestTwo(r.player)}</td><td class="r" style="color:#9ca3af">${r.tbGamePts.toFixed(1)}</td></tr>`
      ).join('')+'</tbody></table></div>';
    }
    html+='<div class="sub-title"><span>🎮 Games This Night ('+dayGames.length+')</span></div>';
    html+=dayGames.length?'<div class="games-scroll">'+dayGames.map(gameRow).join('')+'</div>':'<div class="empty-box">No game links in games.json yet for this night.</div>';
  }else{
    const fmt=state.calFormat,gs=dayGames.filter(g=>(g.format||'').toLowerCase()===fmt);
    const legEntries=n?Object.entries(n.entries||{}).map(([p,e])=>({player:p,val:e[fmt]})).filter(x=>x.val!=='DNP'&&x.val!=null&&!Number.isNaN(Number(x.val))).map(x=>({player:x.player,rank:Number(x.val)})).sort((a,b)=>a.rank-b.rank):[];
    if(fmt==='rapid'&&rapidCancelled&&!gs.length)html+='<div class="empty-box">⏸ Rapid was Canceled this night — 0 pts penalty.</div>';
    else{
      html+='<div class="sub-title"><span>'+fmt.toUpperCase()+' Standings ('+legEntries.length+')</span><span>Placement Pts</span></div>';
      html+=legEntries.length?'<div style="overflow-x:auto"><table class="num"><thead><tr><th>#</th><th>Player</th><th class="r">Leg Pts</th></tr></thead><tbody>'+legEntries.map(x=>{
        const cls=x.rank===1?'rank-1':x.rank===2?'rank-2':x.rank===3?'rank-3':'';
        return '<tr><td class="'+cls+'">#'+x.rank+'</td><td class="clickable" onclick="openProfile(\''+esc(x.player)+'\')">'+esc(x.player)+'</td><td class="r gold" style="font-weight:700">'+rankPts(x.rank)+' pts</td></tr>';
      }).join('')+'</tbody></table></div>':'<div class="empty-box">No '+fmt+' standings recorded.</div>';
      html+='<div class="sub-title"><span>🎮 '+fmt.toUpperCase()+' Games ('+gs.length+')</span></div>';
      html+=gs.length?'<div class="games-scroll">'+gs.map(gameRow).join('')+'</div>':'<div class="empty-box">No '+fmt+' game links in games.json yet.</div>';
    }
  }
  panel.innerHTML=html;
}
function setCalFormat(f){state.calFormat=f;renderCalendar()}

function renderRaceChart(){
  const nights=filteredNights();
  const box=document.getElementById('raceChart');
  if(nights.length<2){box.innerHTML='<div class="empty-box">Race chart appears once 2+ nights are logged in this window.</div>';return}
  const st=computeStandings(nights),top=st.slice(0,5),cols=['#FCDD09','#10b981','#f43f5e','#60a5fa','#c084fc'];
  const W=760,H=180,pad=28;
  const cum={};top.forEach(p=>cum[p.player]=[]);
  top.forEach(p=>{let s=0;nights.forEach(n=>{
    const e=n.entries[p.player]||{},pts=rankPts(e.rapid,n.rapidCanceled)+rankPts(e.blitz)+rankPts(e.bullet)+(Number(e.bountyPts)||0);s+=pts;cum[p.player].push(s);
  })});
  const maxY=Math.max(10,...Object.values(cum).flat());
  const x=i=>pad+i*((W-pad*2)/Math.max(1,nights.length-1));
  const y=v=>H-pad-(v/maxY)*(H-pad*2);
  let svg=`<svg viewBox="0 0 ${W} ${H}" style="width:100%;min-width:560px;height:auto">`;
  for(let g=0;g<=3;g++){const yy=pad+g*((H-pad*2)/3);svg+=`<line x1="${pad}" y1="${yy}" x2="${W-pad}" y2="${yy}" stroke="rgba(255,255,255,.08)"/>`;}
  top.forEach((p,idx)=>{
    const pts=cum[p.player].map((v,i)=>`${x(i)},${y(v)}`).join(' ');
    svg+=`<polyline fill="none" stroke="${cols[idx]}" stroke-width="2.5" points="${pts}"/>`;
    cum[p.player].forEach((v,i)=>{svg+=`<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="${cols[idx]}"/>`});
  });
  svg+='</svg>';
  box.innerHTML=svg+'<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;font-size:11px">'+top.map((p,i)=>`<span><span class="dot" style="background:${cols[i]}"></span>${esc(p.player)} (${cum[p.player].at(-1)} pts)</span>`).join('')+'</div>';
}

function renderHallOfFame(){
  const nights=state.nights;
  let nightWins={},legWins={rapid:{},blitz:{},bullet:{}},bestNight={pts:0,who:'—',date:''};
  nights.forEach(n=>{
    const bestTwo=p=>{const e=n.entries[p]||{},pts=[rankPts(e.rapid,n.rapidCanceled),rankPts(e.blitz),rankPts(e.bullet)].sort((a,b)=>b-a);return pts[0]+pts[1]+(Number(e.bountyPts)||0)};
    const rows=computeStandings([n]).sort((a,b)=>bestTwo(b.player)-bestTwo(a.player)||b.tbGamePts-a.tbGamePts);
    if(rows[0]){const w=rows[0].player,pts=bestTwo(w);nightWins[w]=(nightWins[w]||0)+1;if(pts>bestNight.pts)bestNight={pts,who:w,date:n.date};}
    ['rapid','blitz','bullet'].forEach(f=>{
      if(f==='rapid'&&n.rapidCanceled)return;
      Object.entries(n.entries||{}).forEach(([p,e])=>{if(Number(e[f])===1)legWins[f][p]=(legWins[f][p]||0)+1});
    });
  });
  const topOf=obj=>Object.entries(obj).sort((a,b)=>b[1]-a[1])[0];
  const up=biggestUpset();
  const nw=topOf(nightWins),br=topOf(legWins.blitz),bu=topOf(legWins.bullet),ra=topOf(legWins.rapid);
  document.getElementById('hofPanel').innerHTML=`
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">MOST NIGHTLY WINS</div><strong>${nw?`${esc(nw[0])} (${nw[1]})`:'—'}</strong></div>
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">HIGHEST SINGLE NIGHT</div><strong>${bestNight.pts?`${esc(bestNight.who)} · ${bestNight.pts} pts (${bestNight.date})`:'—'}</strong></div>
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">BIGGEST UPSET</div><strong>${up?`${esc(up.winner)} (+${up.diff} vs ${esc(up.loser)})`:'—'}</strong></div>
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">RAPID KING</div><strong>${ra?`${esc(ra[0])} (${ra[1]})`:'—'}</strong></div>
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">BLITZ KING</div><strong>${br?`${esc(br[0])} (${br[1]})`:'—'}</strong></div>
    <div class="card" style="margin:0"><div style="font-size:11px;color:#9ca3af">BULLET KING</div><strong>${bu?`${esc(bu[0])} (${bu[1]})`:'—'}</strong></div>`;
}

function renderAverages(){
  const dated=state.nights.map(n=>({n,d:dateOf(n)})).filter(x=>x.d);
  const latest=dated.map(x=>x.d).sort().at(-1)||MIN_DATE,d=new Date(latest+'T12:00:00Z'),start=new Date(d);
  if(state.avgMode==='week')start.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));else start.setUTCDate(1);
  const end=new Date(start);if(state.avgMode==='week')end.setUTCDate(start.getUTCDate()+6);else{end.setUTCMonth(start.getUTCMonth()+1);end.setUTCDate(0)}
  const iso=x=>x.toISOString().slice(0,10),nights=dated.filter(x=>x.d>=iso(start)&&x.d<=iso(end)).map(x=>x.n);
  document.getElementById('avgLabel').textContent=`${iso(start)} to ${iso(end)} · ${nights.length} recorded night(s)`;
  for(const [id,mode] of [['avgWeek','week'],['avgMonth','month']])document.getElementById(id).classList.toggle('on',state.avgMode===mode);
  const out=document.getElementById('avgResults');out.replaceChildren();
  for(const leg of ['rapid','blitz','bullet']){
    const c=document.createElement('div');c.className='card';c.style.margin='0';
    const rows=PLAYERS.map(player=>{const pl=nights.flatMap(n=>{if(leg==='rapid'&&n.rapidCanceled)return[];const v=n.entries[player]?.[leg];return v!=='DNP'&&Number(v)>0?[Number(v)]:[]});return{player,count:pl.length,avg:pl.reduce((a,b)=>a+b,0)/(pl.length||1)}}).filter(r=>r.count>=3).sort((a,b)=>a.avg-b.avg||b.count-a.count);
    c.innerHTML=`<div class="gold" style="font-weight:700;font-size:13px;text-transform:capitalize;margin-bottom:6px">${leg}</div>`+(rows.length?rows.map((r,i)=>`<div style="border-top:1px solid rgba(255,255,255,.08);padding:4px 0;font-size:12px">#${i+1} ${esc(r.player)} · ${r.avg.toFixed(2)} (${r.count})</div>`).join(''):'<div style="font-size:11px;color:#9ca3af">No player has 3 appearances yet.</div>');
    out.appendChild(c);
  }
}

function render(){
  const active=filteredNights();
  const st=computeStandings(active),canceled=active.length===1&&active[0].rapidCanceled;
  document.getElementById('nightsCountBadge').textContent=`${active.length} night(s) logged (${state.window})`;
  document.getElementById('tableTitle').textContent=state.window==='season'?'Season Standings':state.window==='month'?'This Month Standings':'This Week Standings';
  const top3=st.slice(0,3),order=[{i:1,l:'2nd',m:'🥈',c:''},{i:0,l:'1st',m:'🥇',c:'pod1'},{i:2,l:'3rd',m:'🥉',c:''}];
  document.getElementById('podiumGrid').innerHTML=order.map(({i,l,m,c})=>{
    const p=top3[i];if(!p)return'';
    const isMe=state.user&&p.player.toLowerCase()===state.user.toLowerCase();
    const b=[];if(canceled)b.push('Rapid Canceled');if(p.rapidPts>0)b.push(`Rapid ${p.rapidPts}p`);if(p.blitzPts>0)b.push(`Blitz ${p.blitzPts}p`);if(p.bulletPts>0)b.push(`Bullet ${p.bulletPts}p`);if(p.bountyPts>0)b.push(`Bounty +${p.bountyPts}p`);if(isMe)b.push('⭐ YOU');
    return `<article class="pod ${c}" onclick="openProfile('${esc(p.player)}')"><div style="display:flex;justify-content:space-between;font-size:11px;font-weight:800;color:#d1d5db"><span>${m} ${l} Place</span><span>TB ${p.tbGamePts.toFixed(1)}</span></div><div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:10px"><strong style="font-size:16px">${esc(p.player)}</strong><span class="gold" style="font-size:20px;font-weight:900">${p.totalPts} <small style="color:#9ca3af;font-size:11px">pts</small></span></div><div style="margin-top:8px">${b.map(x=>`<span class="tag">${x}</span>`).join('')}</div></article>`;
  }).join('');
  document.getElementById('standingsBody').innerHTML=st.map((row,i)=>{
    const rank=i+1,rb=rank===1?'gold':rank===2?'#e2e8f0':rank===3?'#fbbf24':'#9ca3af';
    const isMe=state.user&&row.player.toLowerCase()===state.user.toLowerCase();
    const form=row.form.slice(-5).map(f=>`<span class="dot d-${f}"></span>`).join('');
    const rc=canceled?formatLegCell('Canceled',0,true):`<span style="color:#d1d5db">${row.rapidPts} pts</span>`;
    const bc=canceled?formatLegCell(row.blitzRank,row.blitzPts,false):`<span style="color:#d1d5db">${row.blitzPts} pts</span>`;
    const uc=canceled?formatLegCell(row.bulletRank,row.bulletPts,false):`<span style="color:#d1d5db">${row.bulletPts} pts</span>`;
    return `<tr class="${isMe?'me-row':''}"><td style="color:${rb};font-weight:800">#${rank}</td><td class="clickable" onclick="openProfile('${esc(row.player)}')">${esc(row.player)}${isMe?' <span class="gold" style="font-size:10px">(You)</span>':''}</td><td class="c">${form||'—'}</td><td class="c">${rc}</td><td class="c">${bc}</td><td class="c">${uc}</td><td class="r gold" style="font-weight:800">${row.totalPts}</td><td class="r" style="color:#d1d5db">${row.tbGamePts.toFixed(1)}</td></tr>`;
  }).join('');
  renderMyHQ();renderRaceChart();renderCalendar();renderAverages();renderAwards();renderHunt();renderHallOfFame();renderLiveSchedule();updateAuthBtn();
}
function setWindow(w){
  state.window=w;
  ['season','month','week'].forEach(x=>document.getElementById('win'+x[0].toUpperCase()+x.slice(1)).classList.toggle('on',w===x));
  render();
}

function populateH2H(){
  const names=[...new Set([...ALL_GAMES.flatMap(g=>[g.white?.username,g.black?.username]).filter(Boolean),...PLAYERS])].sort((a,b)=>a.localeCompare(b));
  const opts=names.map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('');
  const l=document.getElementById('h2hLeft'),r=document.getElementById('h2hRight');
  l.innerHTML=opts;r.innerHTML=opts;
  const pairs={};
  ALL_GAMES.forEach(g=>{
    const w=(g.white?.username||'').toLowerCase(),k=(g.black?.username||'').toLowerCase();
    if(!w||!k||w===k)return;
    const key=[w,k].sort().join('|');pairs[key]=(pairs[key]||0)+1;
  });
  const bestPair=Object.entries(pairs).sort((a,b)=>b[1]-a[1])[0];
  if(bestPair){
    const [a,b]=bestPair[0].split('|');
    l.value=names.find(n=>n.toLowerCase()===a)||a;
    r.value=names.find(n=>n.toLowerCase()===b)||b;
  }else if(names.length>1){l.value=names[0];r.value=names[1];}
  compareH2H();
}
function compareH2H(){
  const a=document.getElementById('h2hLeft').value,b=document.getElementById('h2hRight').value,panel=document.getElementById('h2hPanel');
  if(!a||!b)return;
  if(a.toLowerCase()===b.toLowerCase()){panel.innerHTML='<div class="score-box" style="text-align:center;color:#9ca3af;font-size:12px">Pick two different players.</div>';return}
  const h2h=ALL_GAMES.filter(g=>{const w=(g.white?.username||'').toLowerCase(),k=(g.black?.username||'').toLowerCase(),al=a.toLowerCase(),bl=b.toLowerCase();return (w===al&&k===bl)||(w===bl&&k===al)});
  let aw=0,bw=0,dr=0;
  h2h.forEach(g=>{const aW=(g.white?.username||'').toLowerCase()===a.toLowerCase();if(g.white?.result==='win')aW?aw++:bw++;else if(g.black?.result==='win')aW?bw++:aw++;else dr++});
  const tot=h2h.length||1,pa=(aw/tot)*100,pd=(dr/tot)*100,pb=(bw/tot)*100;
  panel.innerHTML=`<div class="score-box"><div class="score-row"><div class="score-name">${esc(a)}<div class="gold" style="font-size:20px;font-weight:900">${aw}</div><div style="font-size:10px;color:#9ca3af">WINS</div></div><div style="font-size:11px;color:#9ca3af"><strong style="font-size:14px;color:#fff">${dr}</strong><br>DRAWS</div><div class="score-name">${esc(b)}<div style="font-size:20px;font-weight:900;color:#fda4af">${bw}</div><div style="font-size:10px;color:#9ca3af">WINS</div></div></div><div class="bar-wrap"><div class="bar-a" style="width:${pa}%"></div><div class="bar-d" style="width:${pd}%"></div><div class="bar-b" style="width:${pb}%"></div></div><div style="text-align:center;font-size:11px;color:#9ca3af;margin-top:8px">${h2h.length} tournament game(s)</div>${h2h.length?`<div class="games-scroll" style="margin-top:10px">${h2h.map(gameRow).join('')}</div>`:'<div style="text-align:center;font-size:12px;color:#9ca3af;margin-top:10px">No recorded games yet between these two.</div>'}</div>`;
}

function openProfile(name){
  const modal=document.getElementById('profileModal'),st=computeStandings(state.nights);
  const row=st.find(r=>r.player.toLowerCase()===name.toLowerCase())||{player:name,totalPts:0,tbGamePts:0,legsPlayed:0,rapidPts:0,blitzPts:0,bulletPts:0};
  const ps=playerStatsFor(name);
  const topRivals=ps.rivals.sort((a,b)=>b[1].g-a[1].g).slice(0,3);
  modal.innerHTML=`<div class="modal"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0;font-size:18px">${esc(row.player)}</h3><button class="btn" onclick="closeProfile()">✕</button></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;font-size:12px">
    <span class="pill p-all">Season: ${row.totalPts} pts</span><span class="pill p-all">TB: ${row.tbGamePts.toFixed(1)}</span>
    <span class="pill p-all">Games: ${ps.my.length} (${ps.w}W-${ps.l}L-${ps.d}D)</span>
    ${ps.ratings.rapid?`<span class="pill p-rapid">Rapid ${ps.ratings.rapid}</span>`:''}
    ${ps.ratings.blitz?`<span class="pill p-blitz">Blitz ${ps.ratings.blitz}</span>`:''}
    ${ps.ratings.bullet?`<span class="pill p-bullet">Bullet ${ps.ratings.bullet}</span>`:''}
  </div>
  <div class="sub-title"><span>Top Rivals</span></div>
  ${topRivals.length?topRivals.map(([r,o])=>`<div style="border-top:1px solid rgba(255,255,255,.08);padding:5px 0;font-size:12px">vs ${esc(r)} — ${o.g} games (${o.w}W-${o.l}L)</div>`).join(''):'<div style="color:#9ca3af;font-size:12px">No games recorded yet.</div>'}
  <div class="sub-title"><span>Recent Games</span></div>
  ${ps.my.length?`<div class="games-scroll">${ps.my.slice(0,12).map(gameRow).join('')}</div>`:'<div class="empty-box">No games in games.json yet.</div>'}
  </div>`;
  modal.classList.remove('hide');
}
function closeProfile(){document.getElementById('profileModal').classList.add('hide')}

/* ================= LINK CONTROLLER ================= */
function getStoredLinks(){try{return JSON.parse(localStorage.getItem('exhibit_links_json')||'{}')}catch(_){return {}}}
function saveLinksLocal(obj){
  localStorage.setItem('exhibit_links_json',JSON.stringify(obj));
  UPCOMING_LINKS=Object.assign({},UPCOMING_LINKS,obj);
  renderLiveSchedule();
}
function allLinks(){return Object.assign({},UPCOMING_LINKS,getStoredLinks())}
function openController(){
  let bg=document.getElementById('ctrlModal');
  if(!bg){bg=document.createElement('div');bg.id='ctrlModal';bg.className='modal-bg';bg.onclick=e=>{if(e.target===bg)closeController()};document.body.appendChild(bg)}
  const links=allLinks(),dates=Object.keys(links).sort().reverse(),defDate=todayEAT(),cur=links[defDate]||{};
  bg.innerHTML=`<div class="modal" style="max-width:620px">
    <div style="display:flex;justify-content:space-between;align-items:center">
      <h3 style="margin:0;font-size:17px">🔗 Tournament Link Controller</h3>
      <button class="btn" onclick="closeController()">✕</button>
    </div>
    <p style="font-size:11px;color:#9ca3af;margin:6px 0 12px">Paste full Chess.com tournament URLs or just the numbers (e.g. <code>31376016</code>).</p>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">
      <input id="ctrlDate" type="date" class="sel" style="min-width:150px" value="${defDate}" onchange="loadDateIntoController(this.value)">
      <button class="btn" onclick="setCtrlDate('${todayEAT()}')">Today</button>
      <button class="btn" onclick="setCtrlDate('${addDays(todayEAT(),1)}')">Tomorrow</button>
    </div>
    <div style="display:grid;gap:8px">
      <label style="font-size:11px;color:#6ee7b7;font-weight:700">🟢 RAPID LINK / ID
        <input id="ctrlRapid" class="sel" style="width:100%;margin-top:4px" placeholder="https://www.chess.com/play/tournament/... or 31376016" value="${esc(cur.rapid||'')}">
      </label>
      <label style="font-size:11px;color:#fcd34d;font-weight:700">🟡 BLITZ LINK / ID
        <input id="ctrlBlitz" class="sel" style="width:100%;margin-top:4px" placeholder="https://www.chess.com/play/tournament/... or ID" value="${esc(cur.blitz||'')}">
      </label>
      <label style="font-size:11px;color:#fda4af;font-weight:700">🔴 BULLET LINK / ID
        <input id="ctrlBullet" class="sel" style="width:100%;margin-top:4px" placeholder="https://www.chess.com/play/tournament/... or ID" value="${esc(cur.bullet||'')}">
      </label>
    </div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px">
      <button class="btn gold" style="border-color:rgba(252,221,9,.5)" onclick="saveFromController()">✓ Save & Preview Live</button>
      <button class="btn" onclick="downloadLinksJson()">⬇ Download links.json</button>
      <button class="btn" onclick="copyLinksJson()">📋 Copy JSON</button>
    </div>
    <div class="sub-title" style="margin-top:16px"><span>Saved Dates (${dates.length})</span></div>
    <div style="max-height:140px;overflow-y:auto;font-size:12px">
      ${dates.length?dates.map(d=>{
        const x=links[d]||{};
        const tags=['rapid','blitz','bullet'].filter(f=>x[f]).map(f=>`<span class="pill p-${f}">${f[0].toUpperCase()}</span>`).join(' ');
        return `<div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,.08);padding:6px 0">
          <span class="clickable" onclick="loadDateIntoController('${d}')">${d}</span>
          <span>${tags||'<span style="color:#6b7280">empty</span>'} <button class="btn" style="padding:2px 7px;font-size:10px;margin-left:6px" onclick="deleteLinkDate('${d}')">🗑</button></span>
        </div>`;
      }).join(''):'<div style="color:#9ca3af;padding:6px 0">No links saved yet.</div>'}
    </div>
    <div class="sub-title" style="margin-top:14px"><span>Publish to GitHub (optional)</span></div>
    <p style="font-size:11px;color:#9ca3af;margin:0 0 6px">Fine-grained token with <strong>Contents: Read & Write</strong> on <code>etpucci/exhibitC-chess-leaderboard</code>.</p>
    <div style="display:grid;gap:6px">
      <input id="ctrlToken" class="sel" type="password" placeholder="github_pat_... (or ghp_...)" value="${esc(localStorage.getItem('exhibit_gh_token')||'')}">
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <input id="ctrlRepo" class="sel" style="flex:2;min-width:150px" value="${esc(localStorage.getItem('exhibit_gh_repo')||'etpucci/exhibitC-chess-leaderboard')}">
        <input id="ctrlBranch" class="sel" style="flex:1;min-width:80px" value="${esc(localStorage.getItem('exhibit_gh_branch')||'main')}">
      </div>
      <button class="btn" style="border-color:rgba(96,165,250,.5);color:#93c5fd" onclick="publishLinksToGitHub()">🚀 Publish links.json to GitHub</button>
    </div>
    <div id="ctrlStatus" style="font-size:11px;margin-top:8px;color:#9ca3af"></div>
  </div>`;
  bg.classList.remove('hide');
}
function closeController(){const m=document.getElementById('ctrlModal');if(m)m.classList.add('hide')}
function setCtrlDate(d){const el=document.getElementById('ctrlDate');if(el){el.value=d;loadDateIntoController(d)}}
function loadDateIntoController(d){
  const links=allLinks(),cur=links[d]||{};
  document.getElementById('ctrlDate').value=d;
  document.getElementById('ctrlRapid').value=cur.rapid||'';
  document.getElementById('ctrlBlitz').value=cur.blitz||'';
  document.getElementById('ctrlBullet').value=cur.bullet||'';
}
function saveFromController(){
  const d=document.getElementById('ctrlDate').value;
  const obj=getStoredLinks(),entry={};
  const r=normalizeLink(document.getElementById('ctrlRapid').value);
  const b=normalizeLink(document.getElementById('ctrlBlitz').value);
  const u=normalizeLink(document.getElementById('ctrlBullet').value);
  if(r)entry.rapid=r;if(b)entry.blitz=b;if(u)entry.bullet=u;
  if(Object.keys(entry).length)obj[d]=entry;else delete obj[d];
  saveLinksLocal(obj);openController();showToast(`Saved links for ${d} (preview updated)`);
}
function deleteLinkDate(d){const obj=getStoredLinks();delete obj[d];saveLinksLocal(obj);openController()}
function downloadLinksJson(){
  const merged=Object.assign({},UPCOMING_LINKS,getStoredLinks());
  const blob=new Blob([JSON.stringify(merged,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='links.json';a.click();
  showToast('Downloaded links.json — upload to repo root');
}
function copyLinksJson(){
  const merged=Object.assign({},UPCOMING_LINKS,getStoredLinks());
  navigator.clipboard?.writeText(JSON.stringify(merged,null,2));
  showToast('links.json copied to clipboard');
}
async function publishLinksToGitHub(){
  const st=document.getElementById('ctrlStatus');
  const token=document.getElementById('ctrlToken').value.trim();
  const repo=document.getElementById('ctrlRepo').value.trim();
  const branch=document.getElementById('ctrlBranch').value.trim()||'main';
  if(!token){st.textContent='⚠️ Enter a GitHub token first.';st.style.color='#fda4af';return}
  localStorage.setItem('exhibit_gh_token',token);
  localStorage.setItem('exhibit_gh_repo',repo);
  localStorage.setItem('exhibit_gh_branch',branch);
  const merged=Object.assign({},UPCOMING_LINKS,getStoredLinks()),content=JSON.stringify(merged,null,2);
  st.textContent='⏳ Checking existing links.json…';st.style.color='#93c5fd';
  try{
    let sha;
    const getRes=await fetch(`https://api.github.com/repos/${repo}/contents/links.json?ref=${encodeURIComponent(branch)}`,{headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json'}});
    if(getRes.ok){const j=await getRes.json();sha=j.sha}else if(getRes.status!==404){throw new Error('GitHub GET '+getRes.status)}
    st.textContent='🚀 Committing links.json…';
    const bytes=new TextEncoder().encode(content);let bin='';bytes.forEach(b=>bin+=String.fromCharCode(b));
    const body={message:'Update tournament links via controller',content:btoa(bin),branch};if(sha)body.sha=sha;
    const putRes=await fetch(`https://api.github.com/repos/${repo}/contents/links.json`,{method:'PUT',headers:{Authorization:`Bearer ${token}`,Accept:'application/vnd.github+json','Content-Type':'application/json'},body:JSON.stringify(body)});
    if(!putRes.ok){const err=await putRes.text();throw new Error('GitHub PUT '+putRes.status+': '+err)}
    st.textContent='✅ Published! GitHub Pages will update in ~30 seconds.';st.style.color='#6ee7b7';showToast('Published links.json to GitHub!');
  }catch(e){st.textContent='❌ '+e.message;st.style.color='#fda4af'}
}

function copyRecap(){
  const st=computeStandings(state.nights),[p1,p2,p3]=st,m=mondayOf(todayEAT()),last=state.nights.at(-1);
  const text=[`🏆 exhibit Chess Club — ${last?last.date:todayEAT()} Recap`,`🥇 ${p1?`${p1.player} — ${p1.totalPts} pts`:''}`,`🥈 ${p2?`${p2.player} — ${p2.totalPts} pts`:''}`,`🥉 ${p3?`${p3.player} — ${p3.totalPts} pts`:''}`,`🎯 Next hunt (${huntDate(m)}): ${huntTarget(m)} (+5 pts)`,'Rapid 8:30 PM · Blitz 9:05 PM · Bullet 9:30 PM EAT'].join('\n');
  navigator.clipboard?.writeText(text);showToast('IG Recap copied!');
}
function downloadStory(){
  const st=computeStandings(state.nights).slice(0,3),c=document.createElement('canvas');c.width=1080;c.height=1920;
  const ctx=c.getContext('2d');
  const g=ctx.createLinearGradient(0,0,1080,1920);g.addColorStop(0,'#090b0f');g.addColorStop(1,'#171c26');ctx.fillStyle=g;ctx.fillRect(0,0,1080,1920);
  ctx.fillStyle='#078930';ctx.fillRect(0,0,360,18);ctx.fillStyle='#FCDD09';ctx.fillRect(360,0,360,18);ctx.fillStyle='#DA121A';ctx.fillRect(720,0,360,18);
  ctx.fillStyle='#FCDD09';ctx.font='bold 44px Inter, sans-serif';ctx.fillText('EXHIBIT CHESS CLUB',80,160);
  ctx.fillStyle='#9ca3af';ctx.font='28px Inter, sans-serif';ctx.fillText('NIGHTLY GAUNTLET · SEASON STANDINGS',80,210);
  st.forEach((p,i)=>{
    const y=360+i*260;ctx.fillStyle='rgba(17,21,29,.95)';ctx.strokeStyle=i===0?'#FCDD09':'rgba(255,255,255,.15)';ctx.lineWidth=4;
    ctx.beginPath();if(ctx.roundRect)ctx.roundRect(80,y,920,210,28);else ctx.rect(80,y,920,210);ctx.fill();ctx.stroke();
    ctx.fillStyle=i===0?'#FCDD09':'#e5e7eb';ctx.font='bold 34px Inter, sans-serif';ctx.fillText(`#${i+1} ${p.player}`,120,y+75);
    ctx.fillStyle='#FCDD09';ctx.font='bold 54px Inter, sans-serif';ctx.fillText(`${p.totalPts} pts`,120,y+155);
    ctx.fillStyle='#9ca3af';ctx.font='28px Inter, sans-serif';ctx.fillText(`TB ${p.tbGamePts.toFixed(1)}`,740,y+155);
  });
  ctx.fillStyle='#fff';ctx.font='bold 36px Inter, sans-serif';ctx.fillText('Rapid 8:30 PM · Blitz 9:05 PM · Bullet 9:30 PM EAT',80,1760);
  const a=document.createElement('a');a.download=`exhibit-recap-${todayEAT()}.png`;a.href=c.toDataURL('image/png');a.click();
}
function showToast(msg){
  const t=document.getElementById('toastText'),b=document.getElementById('toastBanner');
  if(t)t.textContent=msg;
  if(b){b.classList.remove('hide');b.classList.add('toast-show');setTimeout(()=>{b.classList.add('hide');b.classList.remove('toast-show')},3500);}
}

document.getElementById('h2hBtn').addEventListener('click',compareH2H);
document.getElementById('h2hLeft').addEventListener('change',compareH2H);
document.getElementById('h2hRight').addEventListener('change',compareH2H);
document.getElementById('calPrev').addEventListener('click',()=>{const [y,m]=state.calMonth.split('-').map(Number),k=new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);if(k>=MIN_DATE.slice(0,7)){state.calMonth=k;renderCalendar()}});
document.getElementById('calNext').addEventListener('click',()=>{const [y,m]=state.calMonth.split('-').map(Number);state.calMonth=new Date(Date.UTC(y,m,1)).toISOString().slice(0,7);renderCalendar()});
document.getElementById('calToday').addEventListener('click',()=>{const t=todayEAT();state.calMonth=t.slice(0,7);state.calSelected=t;state.calFormat='summary';renderCalendar()});
document.getElementById('avgWeek').addEventListener('click',()=>{state.avgMode='week';renderAverages()});
document.getElementById('avgMonth').addEventListener('click',()=>{state.avgMode='month';renderAverages()});
document.getElementById('rulesToggle').addEventListener('click',()=>document.getElementById('rulesPanel').classList.toggle('hide'));
document.getElementById('hofToggle').addEventListener('click',()=>document.getElementById('hofPanel').classList.toggle('hide'));
document.getElementById('toastClose').addEventListener('click',()=>{const b=document.getElementById('toastBanner');b.classList.add('hide');b.classList.remove('toast-show')});
document.getElementById('copyIgBtn').addEventListener('click',copyRecap);
document.getElementById('downloadStoryBtn').addEventListener('click',downloadStory);
document.getElementById('openControllerBtn').addEventListener('click',openController);

async function syncLiveJson(){
  try{
    const r=await fetch('./leaderboard.json?t='+Date.now());if(!r.ok)return;
    const d=await r.json();
    if(Array.isArray(d.nights)){
      const mp=new Map([[DEC29.date,structuredClone(DEC29)]]);
      d.nights.filter(n=>dateOf(n)>=MIN_DATE&&n.entries).forEach(n=>mp.set(dateOf(n),{...n,entries:normEntries(n.entries)}));
      state.nights=[...mp.values()].sort((a,b)=>dateOf(a).localeCompare(dateOf(b)));
      state.calSelected=dateOf(state.nights.at(-1));state.calMonth=state.calSelected.slice(0,7);
      render();
    }
  }catch(_){}
}
async function loadGames(){
  try{
    const r=await fetch('./games.json?t='+Date.now());
    if(r.ok){
      const d=await r.json();ALL_GAMES=Array.isArray(d.games)?d.games:[];
      ALL_GAMES.forEach(g=>{playerName(g.white?.username);playerName(g.black?.username)});
    }
  }catch(_){}
  populateH2H();renderCalendar();renderAwards();renderHallOfFame();render();
}
async function loadLinksJson(){
  try{
    const r=await fetch('./links.json?t='+Date.now());
    if(r.ok){const d=await r.json();if(d&&typeof d==='object')UPCOMING_LINKS=Object.assign({},UPCOMING_LINKS,d,getStoredLinks())}
  }catch(_){}
  renderLiveSchedule();
}

render();populateH2H();loadLinksJson();syncLiveJson();loadGames();
setInterval(()=>{
  const e=eatNowParts();const clk=document.getElementById('eatClock');
  if(clk)clk.textContent=`${String(e.H).padStart(2,'0')}:${String(e.M).padStart(2,'0')}:${String(e.S).padStart(2,'0')} EAT`;
},1000);
renderLiveSchedule();setInterval(renderLiveSchedule,30000);
