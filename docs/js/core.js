/* DraftLab core: champion data, draft order, Fearless series state. */
const DL = window.DL = window.DL || {};

DL.ORDER = [
  {side:'blue',kind:'ban'},{side:'red',kind:'ban'},
  {side:'blue',kind:'ban'},{side:'red',kind:'ban'},
  {side:'blue',kind:'ban'},{side:'red',kind:'ban'},
  {side:'blue',kind:'pick'},{side:'red',kind:'pick'},
  {side:'red',kind:'pick'},{side:'blue',kind:'pick'},
  {side:'blue',kind:'pick'},{side:'red',kind:'pick'},
  {side:'red',kind:'ban'},{side:'blue',kind:'ban'},
  {side:'red',kind:'ban'},{side:'blue',kind:'ban'},
  {side:'red',kind:'pick'},{side:'blue',kind:'pick'},
  {side:'blue',kind:'pick'},{side:'red',kind:'pick'}
].map((s,i)=>({...s, seq:i+1}));

DL.ROLES = ['TOP','JUNGLE','MID','BOT','SUPPORT'];
DL.STATE_KEY = 'draftlab.series.v1';

DL.newGame = function(){ return { actions: [] }; };

DL.defaultState = function(){
  return { us: null, opp: null, format: 3, fearless: true, scope: 'recent',
           gameIndex: 0, games: [ DL.newGame() ], results: [] };
};

DL.load = function(){
  try{
    const raw = localStorage.getItem(DL.STATE_KEY);
    if(!raw) return null;
    const s = JSON.parse(raw);
    if(!s || !Array.isArray(s.games) || !s.games.length) return null;
    return s;
  }catch(e){ return null; }
};

DL.save = function(state){
  try{ localStorage.setItem(DL.STATE_KEY, JSON.stringify(state)); }catch(e){}
};

DL.fearlessPool = function(state){
  const pool = new Map();
  if(!state.fearless) return pool;
  state.games.forEach((g, gi)=>{
    if(gi === state.gameIndex) return;
    g.actions.filter(a=>a.kind==='pick').forEach(a=>{
      if(!pool.has(a.champ)) pool.set(a.champ, gi+1);
    });
  });
  return pool;
};

DL.currentGame = function(state){ return state.games[state.gameIndex]; };

DL.nextStep = function(state){
  const g = DL.currentGame(state);
  return g.actions.length < DL.ORDER.length ? DL.ORDER[g.actions.length] : null;
};

DL.usedThisGame = function(state){
  const used = new Map();
  DL.currentGame(state).actions.forEach(a=>used.set(a.champ, a.kind));
  return used;
};

DL.isAvailable = function(state, champ){
  if(DL.usedThisGame(state).has(champ)) return false;
  if(DL.fearlessPool(state).has(champ)) return false;
  return true;
};

DL.assign = function(state, champ){
  const step = DL.nextStep(state);
  if(!step) return {ok:false, reason:'Draft is complete for this game.'};
  if(!DL.isAvailable(state, champ)){
    const locked = DL.fearlessPool(state).get(champ);
    return {ok:false, reason: locked ? champ + ' was played in game ' + locked + ' — Fearless pool' : champ + ' is already used in this game.'};
  }
  DL.currentGame(state).actions.push({seq:step.seq, side:step.side, kind:step.kind, champ});
  DL.save(state);
  return {ok:true, step};
};

DL.undo = function(state){
  const g = DL.currentGame(state);
  if(!g.actions.length) return false;
  g.actions.pop(); DL.save(state); return true;
};

DL.complete = function(state){ return DL.currentGame(state).actions.length === DL.ORDER.length; };

DL.nextGame = function(state, winner){
  const g = DL.currentGame(state);
  if(g.actions.length !== DL.ORDER.length) return {ok:false, reason:'Finish the draft first.'};
  const {us, opp} = DL.seriesScore(state);
  if(us >= Math.ceil(state.format/2) || opp >= Math.ceil(state.format/2)) return {ok:false, reason:'Series is already decided.'};
  state.results.push(winner || null);
  state.games.push(DL.newGame());
  state.gameIndex = state.games.length - 1;
  DL.save(state);
  return {ok:true};
};

DL.resetSeries = function(state){
  state.games = [DL.newGame()]; state.results = []; state.gameIndex = 0; DL.save(state);
};

DL.seriesScore = function(state){
  let us = 0, opp = 0;
  state.results.forEach(r=>{ if(r==='us') us++; else if(r==='opp') opp++; });
  return {us, opp};
};

DL.escape = function(s){
  return String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
};
