/* Admin page + extras. Settings live in links.json under _site. */
const SITE_DEF = {
  banner: '', hidden: [], removed: [], points: [10, 7, 5, 3, 2, 1, 0.5],
  bossWin: 5, bossDraw: 2, completer: 1, streakNights: 3, streakPts: 3,
  tiers: { Wins: [1, 25, 100], Games: [5, 50, 200], Nights: [2, 10, 30], Bounties: [1, 5, 20] }
};
const site = () => {
  const raw = allLinks()._site || {};
  return {
    ...SITE_DEF,
    ...raw,
    points: Array.isArray(raw.points) && raw.points.length === 7 ? raw.points : SITE_DEF.points,
    tiers: { ...SITE_DEF.tiers, ...(raw.tiers || {}) }
  };
};
const removedPlayers = () => new Set([...(site().removed || []), ...(site().hidden || [])].map(p => String(p).toLowerCase()));
const isRemovedPlayer = name => removedPlayers().has(String(name || '').toLowerCase());
const _standings = computeStandings;
computeStandings = l => {
  const h = removedPlayers();
  return _standings(l).filter(r => !h.has(r.player.toLowerCase()));
};
const _trophies = getTrophiesFor;
getTrophiesFor = (u, row, ps, rank) => {
  const es = state.nights.map(n => n.entries[u]).filter(Boolean);
  const have = {
    Wins: ps.w,
    Games: ps.my.length,
    Nights: es.filter(e => ['rapid', 'blitz', 'bullet'].some(f => e[f] && e[f] !== 'DNP')).length,
    Bounties: es.filter(e => (e.dailyPts || 0) + (e.weeklyPts || 0) + (e.bossPts || 0) > 0).length
  };
  const out = _trophies(u, row, ps, rank).filter(t => !['First Blood', 'Club Regular', 'Season Veteran', 'Giant Slayer'].includes(t.name));
  Object.entries(site().tiers).forEach(([k, t]) =>
    t.forEach((goal, i) => out.push({ icon: ['🥉', '🥈', '🥇'][i], name: `${k} ${goal}`, unlocked: have[k] >= goal, hint: `${Math.min(have[k], goal)}/${goal}` }))
  );
  return out;
};
const _render = render;
render = function () {
  const s = site();
  if (typeof setPts === 'function') setPts({ pts: s.points });
  _render.apply(this, arguments);
  let b = document.getElementById('siteBanner');
  if (!b) { b = document.createElement('div'); b.id = 'siteBanner'; b.className = 'card'; document.body.prepend(b); }
  b.textContent = s.banner ? '📢 ' + s.banner : '';
  b.style.display = s.banner ? 'block' : 'none';
  const l = document.getElementById('bossBountyLine');
  if (l) l.textContent = `Beat ${getBountyCfg().bossUser}: +${s.bossWin} · Draw: +${s.bossDraw}`;
};
document.head.insertAdjacentHTML('beforeend', '<style>#adminModal{background:#0b0e13;padding:0;overflow-y:auto;align-items:flex-start}#adminModal .modal{width:100%;max-height:none;min-height:100%;overflow:visible;border:0;border-radius:0;margin:0 auto}</style>');
const _open = openAdmin;
openAdmin = function () {
  const bg = document.getElementById('adminModal'), top = bg.scrollTop;
  _open();
  if (!state.isAdmin) return;
  bg.onclick = null; bg.removeAttribute('onclick');
  const box = bg.querySelector('.modal');
  box.querySelectorAll('.x-extra').forEach(el => el.remove());
  box.querySelectorAll('.sub-title').forEach(t => { if (t.textContent.includes('Manual Award')) { t.nextElementSibling?.remove(); t.remove(); } });
  box.querySelector('[onclick="clearAdminOverrides()"]')?.remove();
  const closeBtn = box.querySelector('[onclick="closeAdmin()"]');
  if (closeBtn) closeBtn.textContent = '← Back';
  const s = site();
  const names = [...new Map([...PLAYERS, ...ALL_GAMES.flatMap(g => [g.white?.username, g.black?.username]).filter(Boolean)].map(p => [p.toLowerCase(),p])).values()].sort((a,b)=>a.localeCompare(b));
  const opts = names.map(p => `<option>${esc(p)}</option>`).join('');
  const inp = (id, label, v, type = 'text') => `<label style="font-size:11px;display:block;margin-top:6px">${label}<input id="${id}" type="${type}" class="sel" style="width:100%" value="${esc(String(v))}"></label>`;
  const log = Object.entries(getAdminOverrides().bounty || {}).flatMap(([d, o]) =>
    Object.entries(o || {}).filter(x => x[1]).map(([p, v]) => `<div style="font-size:12px;margin-top:4px">${esc(d)} · ${esc(p)} · ${v > 0 ? '+' : ''}${v} <button class="btn" data-undo="${esc(d)}|${esc(p)}">Undo</button></div>`)
  ).join('');
  box.insertAdjacentHTML('beforeend', `
  <div class="x-extra">
    <div class="sub-title"><span>➕ Add / Take Points</span></div>
    <select id="xPlayer" class="sel">${opts}</select> <input id="xDate" type="date" class="sel" value="${todayEAT()}"> <input id="xAmt" type="number" class="sel" placeholder="e.g. 5 or -3"> <button class="btn gold" id="xAdd">Apply</button>${log}
    <div class="sub-title"><span>⚙️ Points (from next nightly run)</span></div>
    ${inp('xPoints', 'Places 1st to 7th+', s.points.join(','))}${inp('xBossWin', 'Boss win', s.bossWin, 'number')}${inp('xBossDraw', 'Boss draw', s.bossDraw, 'number')}${inp('xCompleter', 'Completer', s.completer, 'number')}${inp('xStreakN', 'Streak: nights in a row', s.streakNights, 'number')}${inp('xStreakP', 'Streak bonus', s.streakPts, 'number')}
    <div class="sub-title"><span>🏅 Achievements (bronze, silver, gold)</span></div>
    ${Object.entries(s.tiers).map(([k, t]) => inp('xTier' + k, k, t.join(','))).join('')}
    <div class="sub-title"><span>📢 Announcement</span></div>${inp('xBanner', 'Blank = no banner', s.banner)}
      <div class="sub-title"><span>👥 Player Management</span></div>
      <p style="font-size:12px;color:#aab3c2">Remove players from active rankings and menus without deleting their game history. Restore anytime.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">
        <section style="border:1px solid #334155;border-radius:12px;padding:10px"><strong style="color:#6ee7b7">Active players</strong><div id="xActivePlayers" style="margin-top:8px;max-height:260px;overflow:auto"></div></section>
        <section style="border:1px solid #334155;border-radius:12px;padding:10px"><strong style="color:#fda4af">Removed players</strong><div id="xRemovedPlayers" style="margin-top:8px;max-height:260px;overflow:auto"></div></section>
      </div>
    <button class="btn gold" id="xSave" style="margin-top:10px">✓ Save &amp; Publish Site Settings</button>
  </div>`);
    function drawPlayerManagement(){
      const removed=removedPlayers();
      const all=[...new Map([...names,...(s.removed||[]),...(s.hidden||[])].map(p=>[p.toLowerCase(),p])).values()];
      for(const [id,players,action] of [
        ['xActivePlayers',all.filter(p=>!removed.has(p.toLowerCase())),'Remove'],
        ['xRemovedPlayers',all.filter(p=>removed.has(p.toLowerCase())),'Restore']
      ]){
        const el=document.getElementById(id);if(!el)continue;
        el.replaceChildren();
        if(!players.length){const empty=document.createElement('p');empty.textContent='None';empty.style.color='#9ca3af';el.appendChild(empty)}
        for(const player of players){
          const row=document.createElement('div');row.style.cssText='display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #29303c';
          const label=document.createElement('span');label.textContent=player;label.style.cssText='font-size:12px;overflow-wrap:anywhere';
          const btn=document.createElement('button');btn.type='button';btn.className='btn';btn.textContent=action;
          btn.style.cssText='padding:5px 9px;font-size:11px;flex-shrink:0';
          btn.addEventListener('click',async()=>{
            if(action==='Remove'&&!confirm('Remove '+player+' from active rankings and menus? Historical records will be kept.'))return;
            rememberToken();const cur=allLinks(),cfg={...SITE_DEF,...(cur._site||{})};
            const list=new Map([...(cfg.removed||[]),...(cfg.hidden||[])].map(p=>[p.toLowerCase(),p]));
            if(action==='Remove')list.set(player.toLowerCase(),player);else list.delete(player.toLowerCase());
            cfg.removed=[...list.values()];cfg.hidden=[];cur._site=cfg;
            saveLinksLocal(cur);
            populateH2H();render();openAdmin();
            const ok=await publishIfPossible();
            showToast(ok?player+' '+(action==='Remove'?'removed':'restored')+' and published':'Saved locally; publish links.json to sync other devices');
          });
          row.append(label,btn);el.appendChild(row);
        }
      }
    }
    drawPlayerManagement();
  const val = id => document.getElementById(id).value;
  const parseList = id => val(id).split(',').map(x => Number(x.trim()));
  const done = async () => {
    if (typeof applyAdminOverridesToNights === 'function') applyAdminOverridesToNights(state.nights);
    openAdmin();
    render();
    if (typeof publishIfPossible === 'function') await publishIfPossible();
  };
  const change = (d, p, fn) => {
    rememberToken();
    const ov = getAdminOverrides();
    ov.bounty = ov.bounty || {};
    ov.bounty[d] = ov.bounty[d] || {};
    const v = fn(ov.bounty[d][p] || 0);
    if (v) ov.bounty[d][p] = v; else delete ov.bounty[d][p];
    saveAdminOverrides(ov);
    done();
  };
  document.getElementById('xAdd').onclick = () => { const a = Number(val('xAmt')); if (a && val('xDate')) change(val('xDate'), val('xPlayer'), v => v + a); };
  box.querySelectorAll('[data-undo]').forEach(b => { b.onclick = () => { const [d, p] = b.dataset.undo.split('|'); change(d, p, () => 0); }; });
  document.getElementById('xSave').onclick = () => {
    rememberToken();
    const points = parseList('xPoints');
    const tiers = {};
    Object.keys(s.tiers).forEach(k => { tiers[k] = parseList('xTier' + k); });
    if (points.length !== 7 || [points, ...Object.values(tiers)].flat().some(Number.isNaN) || Object.values(tiers).some(t => t.length !== 3)) {
      return showToast('Need 7 place numbers and 3 per achievement');
    }
    const cur = allLinks();
    cur._site = {
      banner: val('xBanner').trim(),
      removed: [...new Map([...(s.removed||[]),...(s.hidden||[])].map(p=>[p.toLowerCase(),p])).values()], hidden: [],
      points, tiers,
      bossWin: Number(val('xBossWin')), bossDraw: Number(val('xBossDraw')),
      completer: Number(val('xCompleter')), streakNights: Number(val('xStreakN')), streakPts: Number(val('xStreakP'))
    };
    saveLinksLocal(cur);
    done();
  };
  bg.scrollTop = top;
  if (location.hash !== '#admin') history.pushState(null, '', '#admin');
};
const _close = closeAdmin;
closeAdmin = () => { _close(); if (location.hash === '#admin') history.replaceState(null, '', location.pathname); };
addEventListener('popstate', () => { if (location.hash !== '#admin') _close(); else openAdmin(); });
