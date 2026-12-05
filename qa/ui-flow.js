const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
(async()=>{
 const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true,isMobile:true});
 const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.goto('http://localhost:8099/index.html'); await p.tap('[data-go=sSolo]'); await p.tap('.mapc[data-m=arctic]'); await p.tap('#soloGo'); await p.waitForTimeout(1200);
 const toScreen=async(x,y)=>p.evaluate(({x,y})=>{const c=__ts.cam();return [(x-c.x)*c.z+innerWidth/2,(y-c.y)*c.z+innerHeight/2]},{x,y});
 const sp=await p.evaluate(()=>{const S=__ts.state(),P=S.players[0];return S.spots.slice().sort((a,b)=>Math.hypot(a.x-P.sx,a.y-P.sy)-Math.hypot(b.x-P.sx,b.y-P.sy))[0]});
 await p.tap('.ic[data-t=extractor]'); const s=await toScreen(sp.x+10,sp.y-8); await p.touchscreen.tap(s[0],s[1]); await p.waitForTimeout(200); await p.tap('[data-a=confirm]');
 await p.waitForTimeout(300);
 console.log('after confirm:',await p.evaluate(()=>__ts.state().ents.filter(e=>e.owner===0).map(e=>e.type+(e.done?'':'@'+e.prog.toFixed(2))).join(',')));
 await p.evaluate(()=>{const S=__ts.state();S.players[0].m=1000;for(let i=0;i<300;i++)Sim.step(S,[])});
 // build an aircraft plant via UI
 const st=await p.evaluate(()=>{const S=__ts.state(),c=S.ents.find(e=>e.owner===0&&e.type==='commander');const ex=S.ents.find(e=>e.type==='extractor');window.__exdone=ex&&ex.done;for(let r=120;r<500;r+=40)for(let a=0;a<12;a++){const x=c.x+Math.cos(a/2)*r,y=c.y+Math.sin(a/2)*r;if(Sim.canPlace(S,'airplant',x,y,0))return {x,y}}});console.log('extractor done',await p.evaluate(()=>window.__exdone));await p.evaluate(st=>{const c=__ts.cam();c.x=st.x;c.y=st.y;},st);console.log('site',JSON.stringify(st))
 console.log('sel before', await p.evaluate(()=>[...document.querySelectorAll('#selInfo,#sel,.selinfo')].map(e=>e.innerText).join('|'))); await p.tap('.ic[data-t=airplant]'); const q=await toScreen(st.x,st.y); await p.touchscreen.tap(q[0],q[1]); await p.waitForTimeout(150); console.log('snap',await p.evaluate(()=>{const S=__ts.state(),pl=__ts.place();const s=Sim.siteFor(S,pl.type,pl.x,pl.y);return JSON.stringify(s)+Sim.canPlace(S,pl.type,s.x,s.y)}),'place',await p.evaluate(()=>JSON.stringify(__ts.place())),'q',q,await p.evaluate(()=>JSON.stringify(__ts.cam())), await p.evaluate(()=>document.body.innerText.slice(0,0)), await p.evaluate(()=>document.querySelector('#orders')&&document.querySelector('#orders').innerText)); await p.tap('[data-a=confirm]'); await p.waitForTimeout(200); console.log(await p.evaluate(()=>document.querySelector('.toast')&&document.querySelector('.toast').innerText));
 await p.evaluate(()=>{const S=__ts.state();for(let i=0;i<900;i++){S.players[0].m=S.players[0].capM;S.players[0].e=S.players[0].capE;Sim.step(S,[])}});
 const ap=await p.evaluate(()=>{const S=__ts.state();const f=S.ents.find(e=>e.owner===0&&e.type==='airplant');return f&&{x:f.x,y:f.y,done:f.done,prog:f.prog}});
 console.log('airplant',JSON.stringify(ap));
 if(ap){ const a=await toScreen(ap.x,ap.y); await p.touchscreen.tap(a[0],a[1]); await p.waitForTimeout(120); await p.touchscreen.tap(a[0],a[1]); await p.waitForTimeout(200); await p.tap('.ic[data-t=hawk]'); await p.tap('.ic[data-t=thunder]'); await p.waitForTimeout(200);
   await p.screenshot({path:'qa/ui-factory.png'});
   await p.evaluate(()=>{const S=__ts.state();for(let i=0;i<1800;i++){S.players[0].m=S.players[0].capM;S.players[0].e=S.players[0].capE;Sim.step(S,[])}});
   console.log('units:',await p.evaluate(()=>__ts.state().ents.filter(e=>e.owner===0&&e.kind==='unit').map(e=>e.type).join(','))); }
 await p.waitForTimeout(500); await p.screenshot({path:'qa/ui-arctic.png'});
 console.log('errors',JSON.stringify(errs)); await b.close();
})();
