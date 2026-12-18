/* DraftLab UI: draft room, opponent scouting, self scouting, method. */
(function(){
  let state = null;
  let champs = {};
  let champNames = [];
  let view = 'draft';
  let search = '';
  let tagFilter = null;
  let scoutTeam = null;
  let scoutGn = 1;

  const $ = sel => document.querySelector(sel);
  const esc = s => DL.escape(s);
  const pct = v => (v==null ? '—' : Math.round(v*100) + '%');

  function toast(msg){
    const t = $('#toast');
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(t._h);
    t._h = setTimeout(()=>{ t.style.display='none'; }, 2200);
  }

  function img(name){ const c = champs[name]; return c ? c.img : ''; }

  function champChip(name, extra){
    return '<span class="pill" style="padding-left:4px">' + (img(name)?'<img src="'+img(name)+'" style="width:20px;height:20px;border-radius:4px;object-fit:cover">':'') +
      esc(name) + (extra?' <span class="hint">'+extra+'</span>':'') + '</span>';
  }

  function boot(){
    Promise.all([
      fetch('data/aggregates.json').then(r=>r.json()),
      fetch('data/champions.json').then(r=>r.json())
    ]).then(([agg, ch])=>{
      DL.data = agg;
      champs = ch.champions;
      champNames = Object.keys(champs).sort((a,b)=>a.localeCompare(b));
      state = DL.load() || DL.defaultState();
      const ds = DL.scout.ds(state);
      if(!state.us){ const c9 = ds.teams.find(t=>t.name==='Cloud9 Kia'); state.us = (c9||ds.teams[0]).id; }
      if(!state.opp){ const o = ds.teams.find(t=>t.id!==state.us); state.opp = o.id; }
      scoutTeam = state.opp;
      DL.save(state);
      wireTabs();
      render();
    }).catch(err=>{
      document.body.innerHTML = '<p style="padding:40px">Could not load the aggregate data: '+esc(err.message)+'</p>';
    });
  }

  function wireTabs(){
    $('#tabs').addEventListener('click', e=>{
      const b = e.target.closest('button[data-view]');
      if(!b) return;
      view = b.dataset.view;
      document.querySelectorAll('#tabs button').forEach(x=> x.setAttribute('aria-selected', String(x.dataset.view===view)));
      document.querySelectorAll('.view').forEach(v=> v.classList.toggle('active', v.id==='view-'+view));
      render();
      window.scrollTo({top:0, behavior:'smooth'});
    });
  }

  function render(){
    if(view==='draft') renderDraft();
    else if(view==='scout') renderScout('scout');
    else if(view==='self') renderScout('self');
    else renderMethod();
  }

  function teamSelect(id, selected, label){
    const ds = DL.scout.ds(state);
    const teams = ds.teams.slice().sort((a,b)=> a.name.localeCompare(b.name));
    return '<label class="hint" for="'+id+'">'+label+'</label><select id="'+id+'">' +
      teams.map(t=>'<option value="'+t.id+'" '+(String(t.id)===String(selected)?'selected':'')+'>'+esc(t.name)+'</option>').join('') +
      '</select>';
  }

  function scopeToggle(){
    return '<span class="pill" role="group" aria-label="Data scope">' +
      '<button data-scope="recent" style="'+(state.scope==='recent'?'color:#fff;font-weight:700':'')+'">2026 season</button>' +
      '<span style="color:#3b4c60">|</span>' +
      '<button data-scope="all" style="'+(state.scope==='all'?'color:#fff;font-weight:700':'')+'">All 2025-26</button></span>';
  }

  /* ---------- draft room ---------- */
  function renderDraft(){
    const el = $('#view-draft');
    const ds = DL.scout.ds(state);
    const us = DL.scout.team(ds, state.us), opp = DL.scout.team(ds, state.opp);
    const step = DL.nextStep(state);
    const gn = state.gameIndex + 1;
    const pool = DL.fearlessPool(state);
    const used = DL.usedThisGame(state);
    const score = DL.seriesScore(state);
    const plan = DL.scout.banPlan(ds, state.opp, Math.min(gn,5), 2).slice(0,6);
    const hotNames = new Set(plan.slice(0,3).map(p=>p.name));
    const game = DL.currentGame(state);
    const sideFor = s => s==='blue' ? us : opp;
    const bansOf = s => game.actions.filter(a=>a.side===s && a.kind==='ban');
    const picksOf = s => game.actions.filter(a=>a.side===s && a.kind==='pick');

    const sideBlock = (s)=>{
      const team = sideFor(s);
      const bans = bansOf(s), picks = picksOf(s);
      const onClock = step && step.side===s;
      const banSlots = [];
      for(let i=0;i<5;i++){
        const a = bans[i];
        banSlots.push('<div class="ban '+(a?'filled':'')+'">' +
          (a?'<img src="'+img(a.champ)+'" alt="'+esc(a.champ)+'"><span class="num">'+a.seq+'</span><span class="cname">'+esc(a.champ)+'</span>':'<span class="num">ban '+(i+1)+'</span>') +
          '</div>');
      }
      const pickSlots = [];
      for(let i=0;i<5;i++){
        const a = picks[i];
        const label = a && a.role ? a.role : 'PICK '+(i+1);
        pickSlots.push('<div class="pick '+(a?'filled':'empty')+'" '+(a?'data-pick="'+a.seq+'"':'')+'><span class="role">'+label+'</span>' +
          (a?'<img src="'+img(a.champ)+'" alt="'+esc(a.champ)+'"><span class="cname">'+esc(a.champ)+'</span>':'<span class="cname" style="bottom:38%">—</span>') +
          '</div>');
      }
      return '<div class="side '+s+' '+(onClock?'onclock':'')+'">' +
        '<div class="head"><div><div class="name">'+esc(team?team.name:'—')+'</div>' +
        '<div class="tag">'+(s==='blue'?'Blue side · first pick':'Red side · second pick')+'</div></div>' +
        '<div class="tag">'+(team?team.games+' games · '+pct(DL.scout.winRate(team))+' WR':'')+'</div></div>' +
        '<div class="bans">'+banSlots.join('')+'</div>' +
        '<div class="picks">'+pickSlots.join('')+'</div>' +
        '<div class="order">'+DL.ORDER.map(o=>{
          const done = game.actions.some(a=>a.seq===o.seq);
          const now = step && step.seq===o.seq;
          return '<span class="step '+o.side+' '+(done?'done':'')+' '+(now?'now':'')+'" title="'+o.kind+' '+o.side+'">'+(o.kind==='ban'?'B':'P')+'</span>';
        }).join('')+'</div></div>';
    };

    const poolHtml = champNames.map(name=>{
      const c = champs[name];
      const inGame = used.get(name);
      const lockedGame = pool.get(name);
      const cls = inGame ? 'used' : (lockedGame ? 'locked' : '');
      return '<button class="champ '+cls+'" data-champ="'+esc(name)+'" title="'+esc(name)+(lockedGame?' — played in game '+lockedGame:'')+'">' +
        '<img src="'+c.img+'" alt="'+esc(name)+'" loading="lazy">' +
        (lockedGame?'<span class="lock">G'+lockedGame+'</span>':'') +
        (inGame==='ban'?'<span class="banned"></span>':'') +
        (hotNames.has(name)&&!inGame&&!lockedGame?'<span class="hot">▲</span>':'') +
        '<span class="nm">'+esc(name)+'</span></button>';
    }).join('');

    el.innerHTML =
      '<div class="seriesbar">' +
        '<div class="teamsel">'+teamSelect('sel-us', state.us, 'Us')+'</div>' +
        '<div class="vs">vs</div>' +
        '<div class="teamsel">'+teamSelect('sel-opp', state.opp, 'Opponent')+'</div>' +
        '<label class="hint">Format</label>' +
        '<select id="sel-format" style="min-width:90px">' +
          '<option value="1" '+(state.format==1?'selected':'')+'>Bo1</option>' +
          '<option value="3" '+(state.format==3?'selected':'')+'>Bo3</option>' +
          '<option value="5" '+(state.format==5?'selected':'')+'>Bo5</option></select>' +
        '<label class="pill" style="cursor:pointer"><input type="checkbox" id="chk-fearless" '+(state.fearless?'checked':'')+' style="accent-color:#4ade80"> Fearless</label>' +
        scopeToggle() +
        '<span class="pill mono">Game '+gn+' · '+score.us+'-'+score.opp+'</span>' +
        '<button class="pill" id="btn-undo">↶ Undo</button>' +
        '<button class="pill" id="btn-reset">Reset series</button>' +
        '<button class="pill" id="btn-print">Print sheet</button>' +
      '</div>' +
      (insightStrip(opp, gn)) +
      '<div class="draftgrid">'+sideBlock('blue')+sideBlock('red')+'</div>' +
      (step ? '<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between">' +
          '<div><b>'+esc(step.side==='blue'?us.name:opp.name)+'</b> to '+step.kind+' · action '+step.seq+' of 20' +
          (pool.size?'<span class="badge" style="margin-left:8px">Fearless pool: '+pool.size+' champions locked</span>':'')+'</div>' +
          '<div class="hint">Click a champion to fill the slot'+(hotNames.size?' · ▲ marks their priority picks':'')+'</div></div></div>'
        : '<div class="card" style="margin-top:14px"><div class="row" style="justify-content:space-between"><b>Draft complete.</b>' +
          '<div class="row"><button class="pill" data-win="us">We won this game</button>' +
          '<button class="pill" data-win="opp">They won</button>' +
          '<button class="pill" data-win="skip">Skip result</button></div></div>' +
          (state.gameIndex+1 < state.format ? '<div class="hint" style="margin-top:8px">Starting the next game carries every champion picked so far into the Fearless pool.</div>' : '') +
          '</div>') +
      (plan.length ? '<div class="card" style="margin-top:14px"><h3>Ban plan · '+esc(opp.name)+' in Game '+Math.min(gn,5)+' · sample '+plan[0].games+' games</h3><div class="row">' +
          plan.map(p=>'<button class="pill" data-plan="'+esc(p.name)+'" style="padding-left:4px">' +
            '<img src="'+img(p.name)+'" style="width:22px;height:22px;border-radius:4px;object-fit:cover">' +
            '<b>'+esc(p.name)+'</b><span class="hint">'+p.n+'/'+p.games+' picks · '+pct(p.rawWr)+' WR · threat '+(p.score*100).toFixed(0)+'</span></button>').join('') +
          '</div><div class="hint" style="margin-top:8px">Threat = pick rate in that game x win rate, shrunk toward 50% for small samples. Click to ban.</div></div>' : '') +
      '<div class="poolwrap"><div class="poolhead">' +
        '<input id="pool-search" type="text" placeholder="Search champion… (Enter picks the first match)" value="'+esc(search)+'">' +
        '<div class="filters">'+['ALL','Fighter','Tank','Mage','Marksman','Assassin','Support'].map(t=>
          '<button data-tag="'+t+'" class="'+(((t==='ALL')&&!tagFilter)||tagFilter===t?'on':'')+'">'+t+'</button>').join('')+'</div>' +
        '<span class="hint" id="pool-count"></span></div>' +
        '<div class="pool" id="pool">'+poolHtml+'</div></div>';

    $('#sel-us').onchange = e=>{ state.us = e.target.value; DL.save(state); render(); };
    $('#sel-opp').onchange = e=>{ state.opp = e.target.value; scoutTeam = state.opp; DL.save(state); render(); };
    $('#sel-format').onchange = e=>{ state.format = Number(e.target.value); DL.save(state); render(); };
    $('#chk-fearless').onchange = e=>{ state.fearless = e.target.checked; DL.save(state); render(); };
    $('#btn-undo').onclick = ()=>{ DL.undo(state); render(); };
    $('#btn-reset').onclick = ()=>{ if(confirm('Reset the whole series?')){ DL.resetSeries(state); render(); } };
    $('#btn-print').onclick = ()=> window.print();
    el.querySelectorAll('[data-scope]').forEach(b=> b.onclick = ()=>{ state.scope = b.dataset.scope; DL.save(state); render(); });
    el.querySelectorAll('[data-win]').forEach(b=> b.onclick = ()=>{
      const w = b.dataset.win==='skip' ? null : b.dataset.win;
      const r = DL.nextGame(state, w);
      if(!r.ok) toast(r.reason); else render();
    });
    el.querySelectorAll('[data-pick]').forEach(slot=> slot.onclick = ()=>{
      const seq = Number(slot.dataset.pick);
      const act = game.actions.find(a=>a.seq===seq);
      if(!act) return;
      const i = act.role ? DL.ROLES.indexOf(act.role) : -1;
      act.role = i >= DL.ROLES.length-1 ? null : DL.ROLES[i+1];
      DL.save(state); render();
    });
    el.querySelectorAll('[data-plan]').forEach(b=> b.onclick = ()=>{
      const r = DL.assign(state, b.dataset.plan);
      if(!r.ok) toast(r.reason); else render();
    });
    $('#pool').addEventListener('click', e=>{
      const b = e.target.closest('[data-champ]');
      if(!b) return;
      const r = DL.assign(state, b.dataset.champ);
      if(!r.ok) toast(r.reason); else render();
    });
    const searchEl = $('#pool-search');
    searchEl.oninput = e=>{ search = e.target.value; applyPoolFilter(); };
    searchEl.onkeydown = e=>{
      if(e.key==='Enter'){
        const first = document.querySelector('#pool .champ:not(.used):not(.locked)');
        if(first){ const r = DL.assign(state, first.dataset.champ); if(!r.ok) toast(r.reason); else render(); }
      }
    };
    el.querySelectorAll('[data-tag]').forEach(b=> b.onclick = ()=>{ tagFilter = b.dataset.tag==='ALL'?null:b.dataset.tag; render(); });
    applyPoolFilter();
  }

  function applyPoolFilter(){
    const pool = document.querySelector('#pool');
    if(!pool) return;
    const q = search.trim().toLowerCase();
    let shown = 0;
    pool.querySelectorAll('.champ').forEach(el=>{
      const name = el.dataset.champ;
      const tags = (champs[name]||{}).tags || [];
      const vis = (!q || name.toLowerCase().indexOf(q) >= 0) && (!tagFilter || tags.indexOf(tagFilter) >= 0);
      el.style.display = vis ? '' : 'none';
      if(vis) shown++;
    });
    const c = document.querySelector('#pool-count');
    if(c) c.textContent = shown + ' champions';
  }

  function insightStrip(opp, gn){
    const ds = DL.scout.ds(state);
    const plan = DL.scout.banPlan(ds, opp.id, Math.min(gn,5), 2);
    const fp = DL.scout.firstPick(opp, 1)[0];
    const fb = DL.scout.fallbacks(opp, 4).filter(f=>f.n>=3)[0];
    if(!plan.length) return '';
    const top = plan[0];
    return '<div class="card" style="margin-bottom:14px;border-left:3px solid #4ade80">' +
      '<div class="row" style="gap:18px;flex-wrap:wrap">' +
        '<span><span class="hint">Biggest threat in Game '+Math.min(gn,5)+'</span><br><b>'+esc(top.name)+'</b> · '+top.n+' of '+top.games+' games ('+pct(top.rate)+'), '+pct(top.rawWr)+' WR</span>' +
        (fp?'<span><span class="hint">Their first pick</span><br><b>'+esc(fp.name)+'</b> · '+fp.n+' times</span>':'') +
        (fb?'<span><span class="hint">Late-series crutch</span><br><b>'+esc(fb.name)+'</b> · '+fb.n+' picks in games 3-5</span>':'') +
        '<span style="margin-left:auto"><span class="hint">Sample</span><br><b>'+opp.games+' games</b> · '+opp.series+' series</span>' +
      '</div></div>';
  }

  /* ---------- scouting ---------- */
  function bar(v, cls){
    return '<div class="bar '+(cls||'')+'"><i style="width:'+Math.max(2,Math.round((v||0)*100))+'%"></i></div>';
  }

  function renderScout(mode){
    const isSelf = mode==='self';
    const el = $('#view-' + (isSelf?'self':'scout'));
    const ds = DL.scout.ds(state);
    const teamId = isSelf ? state.us : scoutTeam;
    const team = DL.scout.team(ds, teamId);
    if(!team){ el.innerHTML = '<p>No team selected.</p>'; return; }
    const us = DL.scout.team(ds, state.us);
    const lg = DL.scout.league(ds);
    const gn = scoutGn;
    const plan = DL.scout.banPlan(ds, team.id, gn, 2).slice(0,8);
    const g = DL.scout.gn(team, gn);
    const pool = DL.scout.pool(team, gn, 10);
    const fb = DL.scout.fallbacks(team, 10);
    const firstBans = DL.scout.firstBan(team, 5);
    const firstPicks = DL.scout.firstPick(team, 5);
    const impacts = Object.keys(team.picks).map(c=>Object.assign({c:c}, DL.scout.banImpact(team, c)))
      .filter(x=> x.bansAgainst >= 4 && x.picks >= 4 && x.delta != null)
      .sort((a,b)=> Math.abs(b.delta) - Math.abs(a.delta)).slice(0,8);
    const insights = DL.scout.insights(ds, team);
    const teamsSorted = ds.teams.slice().sort((a,b)=> a.name.localeCompare(b.name));

    const head = isSelf
      ? '<div class="seriesbar"><span class="pill mono">Self-scout</span>' +
        '<span class="pill">'+esc(us?us.name:'Our team')+' · '+team.games+' games · '+pct(DL.scout.winRate(team))+' WR</span>' +
        scopeToggle()+'</div>' +
        '<p class="hint" style="margin:0 0 12px">The same engine pointed at our own draft. If a pattern shows up here, the opponent can see it too.</p>'
      : '<div class="seriesbar"><label class="hint">Opponent</label>' +
        '<select id="scout-team">'+teamsSorted.map(t=>'<option value="'+t.id+'" '+(t.id===teamId?'selected':'')+'>'+esc(t.name)+'</option>').join('')+'</select>' +
        '<span class="pill mono">'+team.games+' games · '+team.series+' series · '+pct(DL.scout.winRate(team))+' WR</span>' +
        scopeToggle()+'<button class="pill" id="use-opp">Use as draft opponent →</button></div>';

    el.innerHTML = head +
      '<div class="grid3">' +
        '<div class="card"><div class="stat"><span>Games in sample</span><b>'+team.games+'</b><span>'+ds.meta.series+' series league-wide · patches '+ds.meta.patches[0]+'–'+ds.meta.patches[ds.meta.patches.length-1]+'</span></div></div>' +
        '<div class="card"><div class="stat"><span>Win rate</span><b>'+pct(DL.scout.winRate(team))+'</b><span>'+team.wins+'W '+(team.games-team.wins)+'L</span></div></div>' +
        '<div class="card"><div class="stat"><span>Their favourite first ban</span><b style="font-size:18px">'+(firstBans[0]?esc(firstBans[0].name):'—')+'</b><span>'+(firstBans[0]?firstBans[0].n+' of '+team.games+' games ('+pct(firstBans[0].rate)+')':'no sample')+'</span></div></div>' +
      '</div>' +
      (insights.length?'<div class="card" style="margin-top:14px"><h3>What the numbers say</h3>' +
        insights.map(i=>'<div class="insight">'+i.html+'</div>').join('')+'</div>':'') +
      '<div class="card" style="margin-top:14px">' +
        '<div class="row" style="justify-content:space-between;align-items:baseline"><h3 style="margin:0">Ban plan by game number</h3>' +
        '<div class="filters">'+[1,2,3,4,5].map(n=>'<button data-gn="'+n+'" class="'+(n===gn?'on':'')+'">Game '+n+' <span class="hint">'+DL.scout.gn(team,n).games+'g</span></button>').join('')+'</div></div>' +
        (plan.length?'<table style="margin-top:10px"><thead><tr><th>Champion</th><th class="num">Picks / games</th><th>Pick rate</th><th class="num">Win rate</th><th class="num">Threat</th><th class="num">First picks</th></tr></thead><tbody>' +
          plan.map(p=>'<tr><td><div class="row" style="gap:8px"><img src="'+img(p.name)+'" style="width:26px;height:26px;border-radius:5px;object-fit:cover">'+esc(p.name)+'</div></td>' +
            '<td class="num mono">'+p.n+' / '+p.games+'</td>' +
            '<td style="min-width:130px"><div style="display:flex;align-items:center;gap:8px">'+bar(p.rate)+'<span class="hint mono">'+pct(p.rate)+'</span></div></td>' +
            '<td class="num mono">'+pct(p.rawWr)+' <span class="hint">(n='+p.n+')</span></td>' +
            '<td class="num mono">'+(p.score*100).toFixed(0)+'</td>' +
            '<td class="num mono">'+(p.firstPicks||0)+'</td></tr>').join('')+'</tbody></table>'
          : '<p class="hint" style="margin-top:10px">Not enough games at this game number in the selected scope.</p>') +
      '</div>' +
      '<div class="grid2" style="margin-top:14px">' +
        '<div class="card"><h3>Their pick pool · Game '+gn+'</h3><table><tbody>' +
          pool.map(p=>'<tr><td><div class="row" style="gap:8px"><img src="'+img(p.name)+'" style="width:24px;height:24px;border-radius:5px;object-fit:cover">'+esc(p.name)+'</div></td>' +
            '<td class="num mono">'+p.n+'× · '+pct(p.rate)+'</td>' +
            '<td class="num mono">'+pct(p.wr)+' <span class="hint">('+p.wins+'W)</span></td></tr>').join('')+'</tbody></table></div>' +
        '<div class="card"><h3>What a ban is worth</h3>' +
          '<p class="hint" style="margin-top:-4px">Their win rate with the champion against their win rate in games where the opponent banned it.</p>' +
          '<table><thead><tr><th>Champion</th><th class="num">With it</th><th class="num">Denied</th><th class="num">Gap</th></tr></thead><tbody>' +
          impacts.map(x=>'<tr><td><div class="row" style="gap:8px"><img src="'+img(x.c)+'" style="width:24px;height:24px;border-radius:5px;object-fit:cover">'+esc(x.c)+'</div></td>' +
            '<td class="num mono">'+pct(x.wrPicked)+' <span class="hint">n='+x.picks+'</span></td>' +
            '<td class="num mono">'+pct(x.wrDenied)+' <span class="hint">n='+x.bansAgainst+'</span></td>' +
            '<td class="num mono" style="color:'+(x.delta>0?'#4ade80':'#ff8f8f')+'">'+(x.delta>0?'+':'')+Math.round(x.delta*100)+'</td></tr>').join('')+'</tbody></table></div>' +
      '</div>' +
      '<div class="grid2" style="margin-top:14px">' +
        '<div class="card"><h3>Games 3-5 fallbacks</h3>' +
          '<p class="hint" style="margin-top:-4px">Champions they still pick once the Fearless pool has eaten their first choices.</p>' +
          '<table><tbody>'+fb.filter(f=>f.n>=2).map(f=>'<tr><td><div class="row" style="gap:8px"><img src="'+img(f.name)+'" style="width:24px;height:24px;border-radius:5px;object-fit:cover">'+esc(f.name)+'</div></td>' +
            '<td class="num mono">'+f.n+' late picks</td>' +
            '<td class="num mono hint">'+(f.earlyShare?Math.round((1-f.earlyShare)*100)+'% only late':'mostly late')+'</td></tr>').join('')+'</tbody></table></div>' +
        '<div class="card"><h3>Draft context · league</h3><table><tbody>' +
          '<tr><td>Blue side win rate</td><td class="num mono">'+pct(lg.blueWR)+' <span class="hint">n='+lg.blueG+'</span></td></tr>' +
          '<tr><td>Red side win rate</td><td class="num mono">'+pct(lg.redWR)+' <span class="hint">n='+lg.redG+'</span></td></tr>' +
          '<tr><td>First-pick team win rate</td><td class="num mono">'+pct(lg.firstPickWR)+' <span class="hint">n='+lg.firstPickN+'</span></td></tr>' +
          '<tr><td>Fearless repeats in data</td><td class="num mono">'+ds.meta.fearlessSeriesWithRepeat+' series</td></tr></tbody></table>' +
          '<h3 style="margin-top:16px">Their first picks</h3><div class="row">'+(firstPicks.map(p=>champChip(p.name, p.n+'×')).join('')||'<span class="hint">no sample</span>')+'</div>' +
          '<h3 style="margin-top:16px">Their first bans</h3><div class="row">'+(firstBans.map(p=>champChip(p.name, p.n+'×')).join('')||'<span class="hint">no sample</span>')+'</div>' +
        '</div></div>';

    const sel = $('#scout-team');
    if(sel) sel.onchange = e=>{ scoutTeam = e.target.value; render(); };
    el.querySelectorAll('[data-scope]').forEach(b=> b.onclick = ()=>{ state.scope = b.dataset.scope; DL.save(state); render(); });
    el.querySelectorAll('[data-gn]').forEach(b=> b.onclick = ()=>{ scoutGn = Number(b.dataset.gn); render(); });
    const useOpp = $('#use-opp');
    if(useOpp) useOpp.onclick = ()=>{ state.opp = scoutTeam; DL.save(state); view='draft';
      document.querySelectorAll('#tabs button').forEach(x=> x.setAttribute('aria-selected', String(x.dataset.view==='draft')));
      document.querySelectorAll('.view').forEach(v=> v.classList.toggle('active', v.id==='view-draft'));
      render(); };
  }

  /* ---------- method ---------- */
  function renderMethod(){
    const el = $('#view-method');
    const ds = DL.scout.ds(state);
    const m = ds.meta;
    el.innerHTML =
      '<div class="card"><h3>What this is</h3>' +
      '<p>DraftLab is a draft room and scouting desk for League of Legends coaches. The board runs the real 20-action pro draft order, tracks the Fearless pool across a series, and shows the opponent\u2019s tendencies for the exact game number you are drafting, with the sample size behind every number.</p>' +
      '<p>Everything on the scouting pages is computed from GRID\u2019s official esports data for the Sky\u2019s The Limit 2026 hackathon: <b>'+m.games+' valid games</b> across <b>'+m.series+' series</b>, <b>'+m.teams+' teams</b> and <b>'+m.champions+' champions</b>, patches '+m.patches[0]+' to '+m.patches[m.patches.length-1]+' (LCK, LEC, LTA North/South, LCS). The 2026-season scope on every page narrows it to patches 16.x ('+DL.data.recent.meta.games+' games).</p></div>' +
      '<div class="grid2" style="margin-top:14px">' +
        '<div class="card"><h3>How the numbers are built</h3><ol style="margin:0;padding-left:20px;line-height:1.7">' +
          '<li>Each GRID series feed is streamed and every <span class="mono">team-picked-character</span> / <span class="mono">team-banned-character</span> event is read with its draft slot number.</li>' +
          '<li>Actions are joined to the per-game table for patch, game number, sides and winner. Sessions GRID flags invalid are dropped.</li>' +
          '<li>Only counts and rates are kept: the raw data is licensed to entrants and may not be redistributed, so it never enters this repo.</li>' +
          '<li>Win rates are shrunk toward 50% with a 2.5-win prior so a two-game sample cannot top a table.</li>' +
          '<li>Ban threat = pick rate at that game number x shrunk win rate. Ban value compares their win rate with the champion against their win rate in games where the opponent banned it.</li></ol></div>' +
        '<div class="card"><h3>Checks and limits</h3>' +
          '<p class="badge">Draft order check: '+m.draftOrderCheck.standard20+' of '+m.games+' games match the standard 20-action order exactly; '+m.draftOrderCheck.other+' feeds are missing one action and are still counted for picks and bans.</p>' +
          '<p class="badge">Fearless check: across '+m.series+' series, '+m.fearlessSeriesWithRepeat+' had a champion picked twice. The data is fearless draft, which is why the board locks picks from earlier games.</p>' +
          '<div class="warnbox">No player-level champion mapping is published in the aggregate, so nothing here claims \u201cplayer X plays champion Y\u201d. The board assigns roles by hand, the way a coach drafts.</div>' +
          '<div class="warnbox">Bans repeat across a series in this data; picks do not. That is the coaching problem the board is built around.</div></div>' +
      '</div>' +
      '<div class="card" style="margin-top:14px"><h3>Running it yourself</h3><p>Clone the GRID starter repo next to the project, then:</p>' +
      '<pre class="mono" style="background:#0a0e13;border:1px solid #243243;border-radius:8px;padding:12px;overflow:auto">pip install zstandard\nSTL_DATA_DIR=../stl-hackathon-2026-grid-starter python3 pipeline/ingest.py\npython3 pipeline/build.py\npython3 -m http.server -d web 8080</pre>' +
      '<p class="hint">The board itself needs no pipeline: it runs from <span class="mono">data/aggregates.json</span> plus the champion list, so it also works at a booth with no connection.</p></div>' +
      '<div class="footer"><span>DraftLab · Cloud9 × JetBrains Sky\u2019s The Limit Hackathon 2026 · Category 2 (League of Legends)</span>' +
      '<span>DraftLab isn\u2019t endorsed by Riot Games and doesn\u2019t reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.</span></div>';
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
