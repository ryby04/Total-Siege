const Sim=require('./sim.js');
const maps=process.argv[2]?[process.argv[2]]:Sim.Maps.MAPS.map(m=>m.id); const n=+(process.argv[3]||4), T=+(process.argv[4]||30*60*14);
for(const map of maps){
 const run=()=>{const S=Sim.createGame({map,seed:7,players:Array.from({length:n},(_, i)=>({color:Sim.COLORS[i].id,ai:true}))});const t0=Date.now();let mx=0;
  for(let i=0;i<T&&!S.over;i++){const t=Date.now();Sim.step(S,[]);mx=Math.max(mx,Date.now()-t)}
  const types={};for(const e of S.ents)types[e.type]=(types[e.type]||0)+1;
  return {h:Sim.hash(S),tick:S.tick,over:S.over,win:S.winner,ms:Date.now()-t0,maxStep:mx,ents:S.ents.length,types,res:S.players.map(p=>[Math.round(p.im*10)/10,Math.round(p.ie)])}};
 const a=run(); const b=process.argv[5]?a:run();
 console.log(map,JSON.stringify(a),'det:',a.h===b.h);
 }
