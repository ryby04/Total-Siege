const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
const which = process.argv[2] || 'all';
(async()=>{
 const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']}); const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto('http://localhost:8099/index.html'); await p.waitForTimeout(400);
 if(which==='all'||which==='menu'){ await p.tap('[data-go=sSolo]'); await p.waitForTimeout(400); await p.screenshot({path:'qa/solo-setup.png'}); }
 const spawnAll=async(map,water)=>{
  await p.evaluate(({map})=>{__ts.solo({map,n:4})},{map}); await p.waitForTimeout(1500);
  return p.evaluate(({water})=>{const S=__ts.state(),D=Sim.DEFS,P=S.players[0];
   const types=Object.keys(D).filter(t=>D[t].kind==='unit'&&t!=='commander');
   const land=types.filter(t=>D[t].move==='ground'||D[t].move==='hover'), air=types.filter(t=>D[t].move==='air'), sea=types.filter(t=>D[t].move==='ship');
   const add=(t,x,y,o)=>{const d=D[t];const e={id:S.nextId++,type:t,owner:o,kind:'unit',cls:d.cls,x,y,px:x,py:y,r:d.r,hp:d.hp*.8,maxhp:d.hp,hd:-0.6,aim:-0.3,cds:d.weapons.map(()=>0),order:null,path:null,done:true,prog:1,nano:0,dead:false};if(d.carry)e.cargo=0;S.ents.push(e);S.byId.set(e.id,e);return e};
   let cx=P.sx, cy=P.sy-120;
   if(water){ // find water near
     let best=null,bd=1e9; for(let y=0;y<S.H;y+=40)for(let x=0;x<S.W;x+=40){ if(Sim.isWater(S,x,y)&&Sim.isWater(S,x+120,y)&&Sim.isWater(S,x,y+120)&&Sim.isWater(S,x-120,y)){const d=Math.hypot(x-P.sx,y-P.sy); if(d<bd){bd=d;best=[x,y]}}}
     cx=best[0]; cy=best[1];
     sea.forEach((t,i)=>add(t,cx-90+i*70,cy,0)); air.forEach((t,i)=>add(t,cx-120+i*55,cy-110,0)); add('skimmer',cx-40,cy+90,0); add('riptide',cx+40,cy+90,0);
     add('corsair',cx+60,cy+180,1); add('eel',cx-60,cy+180,1);
   } else { land.forEach((t,i)=>add(t,cx-150+(i%4)*95,cy-60+Math.floor(i/4)*80,0)); air.forEach((t,i)=>add(t,cx-140+i*70,cy-170,0)); }
   const c=__ts.cam(); c.x=cx; c.y=cy; c.z=1.0; return types.length},{water});
 };
 if(which==='all'||which==='land'){ await spawnAll('highlands',false); await p.waitForTimeout(700); await p.screenshot({path:'qa/units-land.png'}); await p.evaluate(()=>{__ts.cam().z=0.5}); await p.waitForTimeout(300); await p.screenshot({path:'qa/units-zoomed-out.png'}); }
 if(which==='all'||which==='sea'){ await p.evaluate(()=>__ts.show('sMain')); await spawnAll('archipelago',true); await p.waitForTimeout(900); await p.screenshot({path:'qa/naval-air.png'}); }
 if(which==='all'||which==='maps'){ for(const m of ['canyon','magma','arctic']){ await p.evaluate(({m})=>{__ts.solo({map:m,n:4})},{m}); await p.waitForTimeout(1200); await p.evaluate(()=>{__ts.cam().z=0.55}); await p.waitForTimeout(400); await p.screenshot({path:`qa/map-${m}.png`}); } }
 if(which==='battle'){ await p.evaluate(()=>{__ts.solo({map:'highlands',n:3})}); await p.waitForTimeout(500);
   await p.evaluate(()=>{const S=__ts.state(); S.players[0].ai=true; for(let i=0;i<30*60*9;i++)Sim.step(S,[]); const e=S.ents.find(e=>e.owner===1&&e.type==='commander')||S.ents[0]; const c=__ts.cam(); let best=null,n=0; for(const u of S.ents){if(u.kind!=='unit'||u.owner!==1)continue; let k=0; for(const v of S.ents) if(v.owner!==u.owner&&Math.hypot(v.x-u.x,v.y-u.y)<400)k++; if(k>n){n=k;best=u}} const t=best||e; c.x=t.x;c.y=t.y;c.z=.9; window.__spect=1; S.players[0].alive=false;});
   await p.waitForTimeout(2500); await p.screenshot({path:'qa/battle.png'}); const fps=await p.evaluate(()=>new Promise(r=>{let n=0,t0=performance.now();function f(){n++; if(performance.now()-t0<2000)requestAnimationFrame(f); else r(n/2)}requestAnimationFrame(f)})); console.log('fps',fps,'ents',await p.evaluate(()=>__ts.state().ents.length)); }
 console.log('errors',JSON.stringify(errs.slice(0,8)));
 await b.close();
})();
