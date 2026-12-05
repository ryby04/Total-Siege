const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto('http://localhost:8099/index.html?v=3'); await p.tap('[data-go=sSolo]'); await p.tap('.mapc[data-m=highlands]'); await p.tap('#soloGo'); await p.waitForTimeout(1200);
 const toScreen=async(x,y)=>p.evaluate(({x,y})=>{const c=__ts.cam();return [(x-c.x)*c.z+innerWidth/2,(y-c.y)*c.z+innerHeight/2]},{x,y});
 await p.tap('[data-a=cmdr]'); await p.waitForTimeout(200);
 const tree=await p.evaluate(()=>{const S=__ts.state(),c=S.ents.find(e=>e.owner===0&&e.type==='commander');return S.feats.filter(f=>f.k==='tree').sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y))[0]});
 await p.evaluate(t=>{const c=__ts.cam();c.x=t.x;c.y=t.y;},tree);
 const n0=await p.evaluate(()=>__ts.state().feats.length);
 await p.tap('[data-a=reclaim]'); const ts=await toScreen(tree.x,tree.y); await p.touchscreen.tap(ts[0],ts[1]); await p.waitForTimeout(300);
 console.log('cmdr order:',await p.evaluate(()=>JSON.stringify(__ts.state().ents.find(e=>e.type==='commander'&&e.owner===0).order)));
 // queue mode: two solar collectors
 await p.tap('[data-a=queue]');
 const sites=await p.evaluate(()=>{const S=__ts.state(),c=S.ents.find(e=>e.owner===0&&e.type==='commander');const out=[];for(let r=160;r<500&&out.length<2;r+=60)for(let a=0;a<12&&out.length<2;a++){const s=Sim.siteFor(S,'solar',c.x+Math.cos(a/2)*r,c.y+Math.sin(a/2)*r);if(Sim.canPlace(S,'solar',s.x,s.y)&&!out.some(o=>Math.hypot(o.x-s.x,o.y-s.y)<120))out.push(s)}return out});
 await p.tap('.ic[data-t=solar]');
 for(const st of sites){ await p.evaluate(st=>{const c=__ts.cam();c.x=st.x;c.y=st.y;},st); const q=await toScreen(st.x,st.y); await p.touchscreen.tap(q[0],q[1]); await p.waitForTimeout(150); await p.tap('[data-a=confirm]'); await p.waitForTimeout(150); }
 await p.tap('[data-a=cancel]');
 const c=await p.evaluate(()=>{const e=__ts.state().ents.find(e=>e.type==='commander'&&e.owner===0);return {o:e.order&&e.order.t,q:(e.q||[]).map(o=>o.t+':'+(o.b||''))}}); console.log('cmdr after queue:',JSON.stringify(c));
 await p.evaluate(t=>{const c=__ts.cam();c.x=t.x+60;c.y=t.y+60;c.z=1.1},tree); await p.waitForTimeout(700);
 await p.screenshot({path:'qa/v3-queue-reclaim.png'});
 await p.evaluate(()=>{const S=__ts.state();for(let i=0;i<1800;i++)Sim.step(S,[])});
 console.log('features removed:',n0-await p.evaluate(()=>__ts.state().feats.length),'solars:',await p.evaluate(()=>__ts.state().ents.filter(e=>e.type==='solar').map(e=>e.done).join()));
 console.log('errors',JSON.stringify(errs)); await b.close();
})();
