/* DraftLab scouting: turns the aggregate tables into coaching answers. */
(function(){
  const S = DL.scout = {};

  S.ds = function(state){ return DL.data[state.scope] || DL.data.all; };
  S.team = function(ds, id){ return ds.teams.find(t=>t.id===id) || null; };

  S.gn = function(team, gn){
    return (team && team.gn[String(gn)]) || {games:0,bans:{},bansAgainst:{},picks:{},pickWins:{},firstPicks:{}};
  };

  S.shrunkWR = function(wins, n, prior){
    prior = prior || 2.5;
    if(!n) return 0.5;
    return (wins + prior) / (n + 2*prior);
  };

  S.wr = function(wins, n){ return n ? wins/n : null; };

  S.banPlan = function(ds, teamId, gn, minN){
    minN = minN || 2;
    const t = S.team(ds, teamId);
    if(!t) return [];
    const g = S.gn(t, gn);
    const rows = [];
    Object.keys(g.picks).forEach(champ=>{
      const n = g.picks[champ];
      const wins = (g.pickWins && g.pickWins[champ]) || 0;
      const rate = g.games ? n/g.games : 0;
      const wr = S.shrunkWR(wins, n);
      if(n < minN && rate < 0.12) return;
      rows.push({name:champ, n:n, wins:wins, games:g.games, rate:rate, wr:wr, rawWr:S.wr(wins,n),
                 score: rate * wr, firstPicks:(g.firstPicks && g.firstPicks[champ]) || 0});
    });
    rows.sort((a,b)=> b.score - a.score || b.n - a.n);
    return rows;
  };

  S.banImpact = function(team, champ){
    const picks = team.picks[champ] || 0;
    const pickWins = team.pickWins[champ] || 0;
    const bansAgainst = team.bansAgainst[champ] || 0;
    const bansAgainstWins = (team.bansAgainstWins && team.bansAgainstWins[champ]) || 0;
    const wrPicked = S.wr(pickWins, picks);
    const wrDenied = S.wr(bansAgainstWins, bansAgainst);
    return {picks:picks, pickWins:pickWins, bansAgainst:bansAgainst, bansAgainstWins:bansAgainstWins,
            wrPicked:wrPicked, wrDenied:wrDenied,
            delta: (wrPicked!=null && wrDenied!=null) ? wrPicked - wrDenied : null};
  };

  S.pool = function(team, gn, limit){
    limit = limit || 10;
    const g = gn ? S.gn(team, gn) : null;
    const picks = g ? g.picks : team.picks;
    const wins = g ? (g.pickWins||{}) : team.pickWins;
    const games = g ? g.games : team.games;
    return Object.keys(picks).map(name=>({
      name:name, n:picks[name], wins:wins[name]||0, games:games,
      rate: games ? picks[name]/games : 0,
      wr: S.wr(wins[name]||0, picks[name])
    })).sort((a,b)=> b.n - a.n).slice(0,limit);
  };

  S.fallbacks = function(team, limit){
    limit = limit || 10;
    const late = {}, early = {};
    ['3','4','5'].forEach(gn=>{
      const g = team.gn[gn]; if(!g) return;
      Object.keys(g.picks).forEach(c=>{ late[c] = (late[c]||0) + g.picks[c]; });
    });
    ['1','2'].forEach(gn=>{
      const g = team.gn[gn]; if(!g) return;
      Object.keys(g.picks).forEach(c=>{ early[c] = (early[c]||0) + g.picks[c]; });
    });
    const gamesLate = ['3','4','5'].reduce((s,gn)=> s + (((team.gn[gn]||{}).games)||0), 0);
    return Object.keys(late).map(name=>({
      name:name, n:late[name], games:gamesLate, rate: gamesLate ? late[name]/gamesLate : 0,
      earlyShare: (early[name]||0) ? (early[name]/late[name]) : 0
    })).sort((a,b)=> b.n - a.n).slice(0,limit);
  };

  S.firstBan = function(team, limit){
    limit = limit || 5;
    return Object.keys(team.firstBans||{}).map(name=>({name:name, n:team.firstBans[name],
      rate: team.games ? team.firstBans[name]/team.games : 0})).sort((a,b)=>b.n-a.n).slice(0,limit);
  };

  S.firstPick = function(team, limit){
    limit = limit || 5;
    return Object.keys(team.firstPicks||{}).map(name=>({name:name, n:team.firstPicks[name],
      rate: team.games ? team.firstPicks[name]/team.games : 0})).sort((a,b)=>b.n-a.n).slice(0,limit);
  };

  S.winRate = function(team){ return S.wr(team.wins, team.games); };

  S.league = function(ds){
    const l = ds.league;
    const blueG = l.sideGames.blue||0, redG = l.sideGames.red||0;
    return { blueWR: S.wr(l.sideWins.blue||0, blueG), redWR: S.wr(l.sideWins.red||0, redG),
             blueG: blueG, redG: redG,
             firstPickWR: S.wr(l.firstPick.wins||0, l.firstPick.total||0),
             firstPickN: l.firstPick.total||0 };
  };

  S.championMeta = function(ds, name){
    return (ds.champions.find(c=>c.name===name)) || {name:name, picks:0, bans:0, wins:0, presence:0};
  };

  S.topChampions = function(ds, limit){
    return ds.champions.slice().sort((a,b)=> (b.picks+b.bans)-(a.picks+a.bans)).slice(0, limit||12);
  };

  S.insights = function(ds, team){
    const out = [];
    const plan1 = S.banPlan(ds, team.id, 1, 3);
    if(plan1.length){
      const p = plan1[0];
      out.push({html:'<b>' + DL.escape(p.name) + '</b> is their Game 1 priority: ' + p.n + ' picks in ' + p.games +
        ' Game 1s (' + Math.round(p.rate*100) + '%), winning ' + Math.round((p.rawWr||0)*100) + '% of them.'});
    }
    const fb = S.fallbacks(team, 3).filter(f=>f.n>=3);
    if(fb.length){
      const f = fb[0];
      out.push({html:'Once their first choices are gone in Games 3-5 they lean on <b>' + DL.escape(f.name) +
        '</b> (' + f.n + ' late picks across ' + f.games + ' late games).'});
    }
    const imp = Object.keys(team.picks).map(c=>Object.assign({c:c}, S.banImpact(team, c)))
      .filter(x=> x.bansAgainst >= 6 && x.picks >= 6 && x.delta !== null)
      .sort((a,b)=> b.delta - a.delta);
    if(imp.length){
      const a = imp[0];
      out.push({html:'Banning <b>' + DL.escape(a.c) + '</b> bites: they win ' + Math.round(a.wrPicked*100) +
        '% with it (n=' + a.picks + ') and only ' + Math.round(a.wrDenied*100) + '% when it is banned (n=' + a.bansAgainst + ').'});
    }
    const fp = S.firstPick(team, 1)[0];
    if(fp && fp.n >= 3){
      out.push({html:'Their most frequent first pick is <b>' + DL.escape(fp.name) + '</b> (' + fp.n + ' of ' + team.games + ' games).'});
    }
    return out;
  };
})();
