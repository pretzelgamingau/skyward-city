// Greedy simulated player to measure pacing. Usage: node tools/bot.js [hours] [actEverySec] [perkLevels-json]
const M=require('./load.js')();
const {U,D,ST,SIM,clock}=M; const {B,R,MAP,DIST,DN}=D;
const HOURS=+process.argv[2]||150, ACT=+process.argv[3]||30, DT=5; let PAYBACK=7200;
const prev = process.argv[4] ? {meta:Object.assign({legacy:0,perks:{},ach:{},cities:0,lifetime:0,best:[]},JSON.parse(process.argv[4]))} : null;
const S=ST.newCity(prev); SIM.rebuild(S);
const G=SIM.G; const log=[]; let t=0;
const say=m=>{log.push(`${(t/3600).toFixed(2)}h ${m}`)};
function layDistrict(d){ const dx=(d%DN)*DIST, dy=Math.floor(d/DN)*DIST; const tiles=[];
  for(const yy of [dy+2,dy+8]) for(let i=0;i<DIST;i++) tiles.push([dx+i,yy]);
  for(const xx of [dx+2,dx+8]) for(let i=0;i<DIST;i++) tiles.push([xx,dy+i]);
  const ok=tiles.filter(([x,y])=>!SIM.canRoad(S,x,y,1)&&S.terrain[y*MAP+x]!==ST.T_WATER);
  SIM.paintRoads(S,ok,1); }
function freeTiles(s=1){ const out=[]; if(G.dirty) SIM.rebuild(S);
  for(let y=0;y<MAP;y++)for(let x=0;x<MAP;x++){ let ok=true; for(let a=0;a<s&&ok;a++)for(let b=0;b<s&&ok;b++){ const xx=x+b,yy=y+a; if(xx>=MAP||yy>=MAP){ok=false;break;} const i=yy*MAP+xx; if(!S.dist[SIM.dOf(xx,yy)].own||S.road[i]||G.occ[i]>=0||S.terrain[i]===ST.T_WATER||S.terrain[i]===ST.T_ROCK) ok=false; }
    if(!ok) continue; let adj=false; for(let a=-1;a<=s&&!adj;a++)for(let b=-1;b<=s&&!adj;b++){ if((a===-1||a===s)&&(b===-1||b===s)) continue; if(a>=0&&a<s&&b>=0&&b<s) continue; const xx=x+b,yy=y+a; if(xx>=0&&yy>=0&&xx<MAP&&yy<MAP&&G.conn[yy*MAP+xx]) adj=true; }
    if(adj) out.push([x,y]); }
  return out; }
function bestType(cat){ let best=null; for(const d of Object.values(B)) if(d.c===cat&&d.s===1&&SIM.unlocked(S,d)&&(!best||d.tier>best.tier)) best=d; return best; }
let lastSvc=0, metroLines=0, busDone={};
layDistrict(S.start);
const milestones={};
function act(){
  const E=G.eco;
  // research
  const free=SIM.resSlots(S)-S.res.act.length;
  if(free>0){ const c=Object.keys(R).filter(id=>SIM.canResearch(S,id).ok && !(R[id].excl && /b$/.test(id))).sort((a,b)=>SIM.resCost(S,a)-SIM.resCost(S,b)); for(const id of c.slice(0,free)){ if(SIM.startResearch(S,id).ok){} } }
  if(SIM.charterAvailable(S)) { SIM.chooseCharter(S,'transit'); say('charter'); }
  // districts
  for(let d=0;d<DN*DN;d++) if(SIM.canBuyDistrict(S,d).ok){ const k=SIM.ownedCount(S); SIM.buyDistrict(S,d); layDistrict(d); say(`district #${k+1} (lvl ${SIM.cityLevel(S)}, pop ${U.fmt(E.pop)}, inc ${U.money(E.net)}/s)`); milestones['d'+(k+1)]=t; break; }
  // landmarks
  for(const d of Object.values(B)) if(d.c==='lnd'&&SIM.unlocked(S,d)&&!S.blds.some(b=>b.t===d.id)&&SIM.buildCost(S,d.id)<S.cash*0.5){ const ft=freeTiles(d.s).filter(([x,y])=>!d.water||SIM.waterAdj(S,x,y,d.s)); if(ft.length){ const r=SIM.build(S,d.id,ft[0][0],ft[0][1]); if(r.ok){ say('built '+d.n); if(d.final) milestones.spire=t; } } }
  // transit: bus line per owned district, metro chain later
  S.dist.forEach((di,d)=>{ if(!di.own||busDone[d]) return; const dx=(d%DN)*DIST, dy=Math.floor(d/DN)*DIST; const a=[dx+2,dy+1], b=[dx+8,dy+7];
    if(S.cash<SIM.buildCost(S,'busstop')*2+30000*SIM.diff(S)) return;
    if(SIM.build(S,'busstop',dx+2,dy+1).ok && SIM.build(S,'busstop',dx+8,dy+7).ok){ const n=S.stops.length; const r=SIM.createLine(S,'bus',[S.stops[n-2].id,S.stops[n-1].id]); busDone[d]=1; } else busDone[d]=1; });
  if(SIM.unlocked(S,B.metro)){ const owned=S.dist.map((d,i)=>d.own?i:-1).filter(i=>i>=0); const need=Math.floor(owned.length/3); if(metroLines<need){ const cost=SIM.buildCost(S,'metro')*3+D.MODES.metro.veh*SIM.diff(S)*5+D.MODES.metro.track*20*SIM.diff(S); if(S.cash>cost*2){ const ft=freeTiles(1); const pick=owned.slice(metroLines*3,metroLines*3+3).map(d=>{const cx=(d%DN)*DIST+5,cy=Math.floor(d/DN)*DIST+5; return ft.sort((p,q)=>Math.hypot(p[0]-cx,p[1]-cy)-Math.hypot(q[0]-cx,q[1]-cy))[0];}).filter(Boolean); const ids=[]; for(const [x,y] of pick){ if(SIM.build(S,'metro',x,y).ok) ids.push(S.stops[S.stops.length-1].id);} if(ids.length>=2) SIM.createLine(S,'metro',ids); metroLines++; } } }
  S.lines.forEach((ln,k)=>{ const li=G.lines[k]; if(li&&li.crowd>1&&SIM.vehCost(S,ln)<S.cash*0.05) SIM.addVeh(S,ln); if(li&&li.crowd>1&&ln.veh>=SIM.maxVeh(S,ln)&&SIM.tierCost(S,ln)<S.cash*0.1) SIM.upTier(S,ln); });
  // civic projects: keep enough rep for the next district, spend the surplus
  { const need=SIM.districtCost(S).rep*(SIM.ownedCount(S)<16?1:0); for(let i=0;i<20;i++){ const ids=['tax','house','ride','tour','cheap'].sort((a,b)=>SIM.civicCost(S,a)-SIM.civicCost(S,b)); const id=ids[0]; if(S.rep-SIM.civicCost(S,id)>need) SIM.buyCivic(S,id); else break; } }
  // goals
  SIM.updateGoals(S); for(const g of S.goals.list.slice()) if(g.done) SIM.claimGoal(S,g);
  // redevelop obsolete low-tier buildings
  for(const b of S.blds){ const d=B[b.t]; const o=SIM.redevelopOptions(S,b).pop(); if(o && B[o.id].tier>=d.tier+2 && o.cost<S.cash*0.25){ SIM.redevelop(S,b,o.id); } }
  // dynamic payback: rational to accept paybacks up to the time needed to afford the next district
  const dc=SIM.districtCost(S).cash; PAYBACK=Math.max(7200, Math.min(4*3600, (dc-S.cash)/Math.max(1,G.eco.net)));
  if(SIM.ownedCount(S)>=16) PAYBACK=6*3600;
  // spend loop
  for(let it=0; it<60; it++){
    if(G.dirty) SIM.rebuild(S), SIM.tick(S,0);
    const E=G.eco;
    // candidates
    let best=null, bestR=0;
    S.blds.forEach((b,i)=>{ const d=B[b.t]; if(b.l>=d.max||d.c==='trn'||d.c==='lnd'||d.c==='svc') return; const bi=G.bi[i]; if(!bi||!bi.conn) return;
      const c=SIM.upCost(S,b,1); if(c>S.cash) return; const g=Math.max(bi.inc,1)*(SIM.lvlMult(b.l+1)/SIM.lvlMult(b.l)-1); const r=g/c; if(c/g>PAYBACK) return; if(r>bestR){bestR=r;best={k:'up',b,c};} });
    // new building
    const ft=freeTiles(1);
    if(ft.length){
      const needJobs = E.jobs < E.workers*1.05;
      const cats = needJobs? ['com','off','ind'] : ['res'];
      for(const cat of cats){ const d=bestType(cat); if(!d) continue; const c=SIM.buildCost(S,d.id); if(c>S.cash) continue;
        const catInc = E[cat]||0; const catVal = S.blds.filter((b,i)=>B[b.t].c===cat&&G.bi[i]&&G.bi[i].conn).reduce((a,b)=>a+B[b.t].val*SIM.lvlMult(b.l),0)||d.val;
        const f = catInc>0? catInc/catVal : 0.5; const g=d.val*f*1.2; const r=g/c; if(c/g>PAYBACK*2) continue; if(r*1.0>bestR){bestR=r;best={k:'new',d,c,ft};} }
      // redevelop maxed
    }
    // services every ~10 buildings
    if(ft.length && S.blds.length - lastSvc >= 10){ const svcs=Object.values(B).filter(d=>d.c==='svc'&&d.s===1&&SIM.unlocked(S,d)); const d=svcs[Math.floor(Math.random()*svcs.length)]; if(d&&SIM.buildCost(S,d.id)<S.cash*0.3){ const p=ft[Math.floor(Math.random()*ft.length)]; SIM.build(S,d.id,p[0],p[1]); lastSvc=S.blds.length; continue; } }
    if(!best) {
      // redevelop maxed buildings
      const mx=S.blds.find(b=>b.l>=B[b.t].max&&SIM.redevelopOptions(S,b).length);
      if(mx){ const o=SIM.redevelopOptions(S,mx).pop(); if(o.cost<S.cash){ SIM.redevelop(S,mx,o.id); continue; } }
      break; }
    if(best.k==='up') SIM.upgrade(S,best.b,1);
    else { const p=best.ft[Math.floor(Math.random()*Math.min(best.ft.length,8))]; SIM.build(S,best.d.id,p[0],p[1]); }
  }
}
let nextAct=0, nextLog=0;
const T0=Date.now();
while(t<HOURS*3600){
  SIM.step(S,DT,{night:0}); t+=DT; clock.t+=DT*1000;
  if(t>=nextAct){ act(); nextAct=t+ACT; }
  if(t>=nextLog){ const E=G.eco; say(`lvl ${SIM.cityLevel(S)} pop ${U.fmt(E.pop)} inc ${U.money(E.net)}/s cash ${U.money(S.cash)} rep ${U.fmt(S.rep)} hap ${E.hap.toFixed(0)} cong ${(E.cong*100).toFixed(0)}% riders ${U.fmt(E.riders)} blds ${S.blds.length} dist ${SIM.ownedCount(S)} res ${Object.keys(S.res.done).length} fare ${(E.fare/E.gross*100).toFixed(0)}% tour ${(E.tour/E.gross*100).toFixed(0)}%`); nextLog=t+(t<7200?1800:10*3600); }
  if(S.completed){ say('CITY COMPLETE'); break; }
}
console.log(log.join('\n'));
console.log('legacy gain', SIM.legacyGain(S), 'real secs', (Date.now()-T0)/1000);
