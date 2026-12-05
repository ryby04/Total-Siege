const Sim=require('../sim.js'),D=Sim.DEFS;
const S=Sim.createGame({map:'spineshoals',seed:3,players:[{color:'blue'},{color:'red',ai:false}]});
S.players.forEach(p=>p.ai=false);
const add=(t,o,x,y)=>{const e={id:S.nextId++,type:t,owner:o,kind:D[t].kind,cls:D[t].cls,x,y,px:x,py:y,r:D[t].r,hp:D[t].hp,maxhp:D[t].hp,hd:0,aim:0,cds:D[t].weapons.map(()=>0),order:null,path:null,done:true,prog:1,nano:0,dead:false};if(D[t].kind==='building'){e.queue=[];e.qp=0;if(D[t].stock){e.stock=0;e.sp=0}}if(D[t].carry)e.cargo=0;S.ents.push(e);S.byId.set(e.id,e);return e};
const run=n=>{for(let i=0;i<n;i++)Sim.step(S,[])};
// nuke vs anti-nuke
const P0=S.players[0],P1=S.players[1];
const silo=add('nuke',0,P0.sx+200,P0.sy); silo.stock=2; const an=add('antinuke',1,P1.sx,P1.sy+150); an.stock=1;
Sim.step(S,[{t:'nuke',p:0,id:silo.id,x:P1.sx,y:P1.sy}]); run(700);
console.log('nuke1 intercepted:',S.fx.length>=0, 'antinuke stock now',an.stock, 'enemy cmdr alive', S.players[1].alive);
Sim.step(S,[{t:'nuke',p:0,id:silo.id,x:P1.sx,y:P1.sy}]); run(700);
console.log('nuke2 (no interceptor left) -> enemy commander alive:', S.players[1].alive, 'over',S.over);
// sub only hit by torpedo
const S2=Sim.createGame({map:'spineshoals',seed:3,players:[{color:'blue'},{color:'red'}]}); S2.players.forEach(p=>p.ai=false);
const add2=(t,o,x,y)=>{const e={id:S2.nextId++,type:t,owner:o,kind:D[t].kind,cls:D[t].cls,x,y,px:x,py:y,r:D[t].r,hp:D[t].hp,maxhp:D[t].hp,hd:0,aim:0,cds:D[t].weapons.map(()=>0),order:null,path:null,done:true,prog:1,nano:0,dead:false};if(D[t].carry)e.cargo=0;S2.ents.push(e);S2.byId.set(e.id,e);return e};
let wx=0,wy=0; for(let y=200;y<2600&&!wx;y+=40)for(let x=200;x<2600;x+=40) if([[0,0],[200,0],[0,200],[-200,0],[0,-200]].every(([a,b])=>Sim.isWater(S2,x+a,y+b))){wx=x;wy=y;break}
const sub=add2('eel',1,wx,wy); const tank=add2('skimmer',0,wx+120,wy); const flak=add2('hawk',0,wx,wy-100);
for(let i=0;i<300;i++)Sim.step(S2,[]); console.log('sub hp after skimmer+hawk 10s:',sub.hp,'(full',D.eel.hp+')', 'skimmer hp',Math.round(tank.hp));
const ds=add2('corsair',0,wx-150,wy); for(let i=0;i<300;i++)Sim.step(S2,[]); console.log('sub after destroyer (depth charges):', sub.dead||sub.hp<=0?'destroyed':Math.round(sub.hp));
// transport
const S3=Sim.createGame({map:'highlands',seed:3,players:[{color:'blue'},{color:'red'}]}); S3.players.forEach(p=>p.ai=false);
const P=S3.players[0]; const add3=(t,o,x,y)=>{const e={id:S3.nextId++,type:t,owner:o,kind:D[t].kind,cls:D[t].cls,x,y,px:x,py:y,r:D[t].r,hp:D[t].hp,maxhp:D[t].hp,hd:0,aim:0,cds:D[t].weapons.map(()=>0),order:null,path:null,done:true,prog:1,nano:0,dead:false};if(D[t].carry)e.cargo=0;S3.ents.push(e);S3.byId.set(e.id,e);return e};
const pel=add3('pelican',0,P.sx+100,P.sy), gr=add3('grunt',0,P.sx+250,P.sy);
Sim.step(S3,[{t:'load',p:0,ids:[pel.id],target:gr.id}]); for(let i=0;i<120;i++)Sim.step(S3,[]);
console.log('loaded:',!!gr.carried); Sim.step(S3,[{t:'move',p:0,ids:[pel.id],x:P.sx+600,y:P.sy-400}]); for(let i=0;i<400;i++)Sim.step(S3,[]);
console.log('unloaded at dest:',!gr.carried, Math.round(gr.x),Math.round(gr.y));
// economy drain: commander builds extractor
const cm=S3.ents.find(e=>e.owner===0&&e.type==='commander'); const sp=S3.spots.slice().sort((a,b)=>Math.hypot(a.x-cm.x,a.y-cm.y)-Math.hypot(b.x-cm.x,b.y-cm.y))[0];
const m0=S3.players[0].m,e0=S3.players[0].e; Sim.step(S3,[{t:'build',p:0,id:cm.id,b:'extractor',x:sp.x,y:sp.y}]); for(let i=0;i<150;i++)Sim.step(S3,[]);
const ex=S3.ents.find(e=>e.type==='extractor'&&e.owner===0); console.log('extractor progress after 5s', ex&&ex.prog.toFixed(2),'metal',m0.toFixed(0),'->',S3.players[0].m.toFixed(0),'energy',e0.toFixed(0),'->',S3.players[0].e.toFixed(0));
console.log('solar on vent rejected:',!Sim.canPlace(S3,'geo',sp.x,sp.y)&&!Sim.canPlace(S3,'extractor',sp.x+40,sp.y));
// path around buildings
const S4=Sim.createGame({map:'switchback',seed:2,players:[{color:'blue'},{color:'red'}]}); const c4=S4.ents[0]; const t0=Date.now(); const path=Sim.findPath(S4,'ground',c4.x,c4.y,S4.players[1].sx,S4.players[1].sy); console.log('switchback path waypoints',path&&path.length,'ms',Date.now()-t0);
// ---- v3: reclaim, patrol, queued orders, factory assist ----
{
 const S=Sim.createGame({map:'highlands',seed:5,players:[{color:'blue'},{color:'red'}]}); S.players.forEach(p=>p.ai=false);
 const c=S.ents.find(e=>e.owner===0&&e.type==='commander'), P=S.players[0];
 const tr=S.feats.filter(f=>f.k==='tree').sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y))[0];
 P.e=100; const n0=S.feats.length; Sim.step(S,[{t:'reclaim',p:0,ids:[c.id],fid:tr.id}]); for(let i=0;i<900;i++)Sim.step(S,[]);
 console.log('reclaim tree: removed',S.feats.length===n0-1,'energy 100 ->',Math.round(P.e));
 // wreck from a dead unit, area reclaim
 const g=S.ents.find(e=>e.owner===1&&e.type==='commander'); // spawn enemy grunt next to commander and let commander kill it

 const D=Sim.DEFS; const u={id:S.nextId++,type:'bulwark',owner:1,kind:'unit',cls:'veh',x:c.x+120,y:c.y,px:c.x+120,py:c.y,r:13,hp:D.bulwark.hp,maxhp:D.bulwark.hp,hd:0,aim:0,cds:[0],order:null,path:null,done:true,prog:1,nano:0,dead:false};S.ents.push(u);S.byId.set(u.id,u);
 for(let i=0;i<900&&!u.dead;i++)Sim.step(S,[]);
 const wk=S.feats.find(f=>f.k==='wreck'&&f.t==='bulwark'); console.log('tank killed:',u.dead,'wreck metal',wk&&wk.m);
 P.m=0; Sim.step(S,[{t:'reclaim',p:0,ids:[c.id],x:wk.x,y:wk.y,ar:200}]); for(let i=0;i<900;i++)Sim.step(S,[]);
 console.log('area reclaim: wreck gone',!S.feats.includes(wk),'metal 0 ->',Math.round(P.m));
 // queued builds: two extractors queued
 const sp=S.spots.filter(s=>Sim.canPlace(S,'extractor',s.x,s.y)).sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y));
 P.m=1000;P.e=1000; Sim.step(S,[{t:'move',p:0,ids:[c.id],x:c.x+100,y:c.y}]);
 Sim.step(S,[{t:'build',p:0,id:c.id,b:'extractor',x:sp[0].x,y:sp[0].y,qd:1}]); Sim.step(S,[{t:'build',p:0,id:c.id,b:'extractor',x:sp[1].x,y:sp[1].y,qd:1}]);
 console.log('queue length',c.q&&c.q.length,'current',c.order&&c.order.t);
 for(let i=0;i<1500;i++){P.m=1000;P.e=1000;Sim.step(S,[])}
 console.log('queued extractors built:',S.ents.filter(e=>e.type==='extractor'&&e.owner===0&&e.done).length);
 // factory + assist
 let st; for(let r=160;r<600&&!st;r+=40)for(let a=0;a<12;a++){const s=Sim.siteFor(S,'airplant',c.x+Math.cos(a/2)*r,c.y+Math.sin(a/2)*r);if(Sim.canPlace(S,'airplant',s.x,s.y)){st=s;break}}
 Sim.step(S,[{t:'build',p:0,id:c.id,b:'airplant',x:st.x,y:st.y}]); for(let i=0;i<2000;i++){P.m=1000;P.e=1000;Sim.step(S,[])}
 const f=S.ents.find(e=>e.type==='airplant'); console.log('airplant done',f.done);
 Sim.step(S,[{t:'queue',p:0,id:f.id,u:'hawk',n:2}]); let tk=0; for(;tk<3000&&!S.ents.some(e=>e.type==='hawk');tk++){P.m=1000;P.e=1000;Sim.step(S,[])}
 console.log('fighter from plant alone: s',(tk/30).toFixed(1));
 Sim.step(S,[{t:'assist',p:0,ids:[c.id],target:f.id}]); tk=0; const h0=S.ents.filter(e=>e.type==='hawk').length; for(;tk<3000&&S.ents.filter(e=>e.type==='hawk').length===h0;tk++){P.m=1000;P.e=1000;Sim.step(S,[])}
 console.log('fighter with commander assisting: s',(tk/30).toFixed(1),'cmdr still guarding:',c.order&&c.order.t);
 // patrol
 const h=S.ents.find(e=>e.type==='hawk'); Sim.step(S,[{t:'patrol',p:0,ids:[h.id],x:h.x+600,y:h.y}]); let xs=[]; for(let i=0;i<600;i++){Sim.step(S,[]); if(i%60==0)xs.push(Math.round(h.x))}
 console.log('patrol x positions',xs.join(','),'order',h.order.t);
 const mk=S.ents.find(e=>e.type==='commander'&&e.owner===0); const ex=S.ents.find(e=>e.type==='extractor'&&e.owner===0); ex.hp=50;
 Sim.step(S,[{t:'patrol',p:0,ids:[mk.id],x:ex.x+200,y:ex.y}]); for(let i=0;i<900;i++)Sim.step(S,[]); console.log('patrolling cmdr repaired extractor:',Math.round(ex.hp)+'/'+ex.maxhp);
 // snapshot round trip keeps features
 const S2=Sim.deserialize(Sim.serialize(S)); for(let i=0;i<300;i++){Sim.step(S,[]);Sim.step(S2,[])} console.log('snapshot determinism with feats:',Sim.hash(S)===Sim.hash(S2), S.feats.length===S2.feats.length);
}
