const { chromium } = require('/workspace/paddle-golive-qa/node_modules/playwright');
(async()=>{
 const b=await chromium.launch(); const errs=[];
 const mkPage=async(w,h,mobile)=>{const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:mobile?3:1,hasTouch:!!mobile,isMobile:!!mobile});const p=await ctx.newPage();p.on('pageerror',e=>errs.push(w+'x'+h+': '+e.message));return p};
 const setup=async(p,mobile)=>{await p.goto('http://localhost:8099/index.html?v=4');const t=mobile?'tap':'click';await p[t]('[data-go=sSolo]');await p[t]('.mapc[data-m=highlands]');await p[t]('#soloGo');await p.waitForTimeout(800);
   await p.evaluate(()=>{const S=__ts.state();S.players[0].ai=true;for(let i=0;i<7000;i++)Sim.step(S,[]);S.players[0].ai=false;const c=S.ents.find(e=>e.owner===0&&e.type==='commander');__ts.sel([c.id]);const cam=__ts.cam();cam.x=c.x;cam.y=c.y;});await p.waitForTimeout(900);};
 const info=async p=>p.evaluate(()=>{const r=id=>{const e=document.getElementById(id);const b=e.getBoundingClientRect();return [Math.round(b.left),Math.round(b.top),Math.round(b.width),Math.round(b.height)]};const bot=document.getElementById('bot');return {top:r('top'),side:r('side'),mini:r('mini'),bot:r('bot'),botScroll:bot.scrollWidth>bot.clientWidth+1,miniParent:document.getElementById('mini').parentNode.id||'body'}});
 // phone landscape
 let p=await mkPage(852,393,true); await setup(p,true); console.log('phone-landscape',JSON.stringify(await info(p))); await p.screenshot({path:'qa/layout-phone-landscape.png'});
 // rotate mid-game -> portrait, then back
 await p.setViewportSize({width:393,height:852}); await p.waitForTimeout(600); console.log('rotated->portrait',JSON.stringify(await info(p))); await p.screenshot({path:'qa/layout-phone-portrait.png'});
 await p.setViewportSize({width:852,height:393}); await p.waitForTimeout(600); console.log('rotated->landscape',JSON.stringify(await info(p)), 'tick advancing', await p.evaluate(()=>{const a=__ts.state().tick;return new Promise(r=>setTimeout(()=>r(__ts.state().tick-a),500))}));
 // tap a unit order in landscape
 await p.tap('[data-a=army]'); await p.waitForTimeout(200);
 await p.screenshot({path:'qa/layout-phone-landscape-army.png'}); console.log('landscape army bar',JSON.stringify(await info(p)));
 // desktops
 for(const [w,h] of [[1920,1080],[1440,900],[1280,800]]){ p=await mkPage(w,h,false); await setup(p,false); console.log('desktop',w,h,JSON.stringify(await info(p)));
   if(w===1920){
     // mouse: drag-box select, right-click move, hotkeys
     await p.mouse.move(700,300); await p.mouse.down(); await p.mouse.move(1500,900,{steps:5}); await p.mouse.up(); await p.waitForTimeout(150);
     const n=await p.evaluate(()=>__ts.state().ents.filter(e=>e.owner===0).length); const selN=await p.evaluate(()=>document.getElementById('sel').innerText); console.log('box select:',selN.replace(/\n/g,' '));
     await p.keyboard.down('Control'); await p.keyboard.press('Digit1'); await p.keyboard.up('Control');
     await p.mouse.click(1100,500,{button:'right'}); await p.waitForTimeout(100);
     await p.keyboard.press('p'); await p.mouse.click(1300,400); await p.waitForTimeout(100);
     const orders=await p.evaluate(()=>__ts.state().ents.filter(e=>e.owner===0&&e.kind==='unit').map(e=>e.order&&e.order.t).join(','));
     console.log('orders after right-click + P:',orders);
     await p.keyboard.press('Escape'); await p.keyboard.press('c'); await p.keyboard.press('Digit1'); console.log('group1 recalled:',(await p.evaluate(()=>document.getElementById('sel').innerText)).split('\n')[0]);
     await p.keyboard.press('s'); console.log('after S:',await p.evaluate(()=>__ts.state().ents.filter(e=>e.owner===0&&e.kind==='unit'&&e.order&&e.order.t==='patrol').length),'patrolling');
     const z0=await p.evaluate(()=>__ts.cam().z); await p.mouse.move(1100,500); await p.mouse.wheel(0,-300); await p.waitForTimeout(100); console.log('wheel zoom',z0,'->',await p.evaluate(()=>__ts.cam().z.toFixed(2)));
     const c0=await p.evaluate(()=>__ts.cam().x); await p.mouse.move(1919,500); await p.waitForTimeout(600); console.log('edge scroll dx',Math.round(await p.evaluate(()=>__ts.cam().x)-c0));
     await p.mouse.move(1100,500);
     // build by mouse: select commander, pick solar, click once
     await p.keyboard.press('c'); await p.waitForTimeout(150); await p.click('.ic[data-t=solar]');
     const st=await p.evaluate(()=>{const S=__ts.state(),c=S.ents.find(e=>e.owner===0&&e.type==='commander');for(let r=160;r<600;r+=40)for(let a=0;a<12;a++){const s=Sim.siteFor(S,'solar',c.x+Math.cos(a/2)*r,c.y+Math.sin(a/2)*r);if(Sim.canPlace(S,'solar',s.x,s.y)){const cm=__ts.cam();return [(s.x-cm.x)*cm.z+innerWidth/2,(s.y-cm.y)*cm.z+innerHeight/2]}}});
     await p.mouse.move(st[0],st[1]); await p.waitForTimeout(100); await p.screenshot({path:'qa/layout-desktop-1920-place.png'}); await p.mouse.click(st[0],st[1]); await p.waitForTimeout(150);
     console.log('mouse-placed build:',await p.evaluate(()=>{const c=__ts.state().ents.find(e=>e.owner===0&&e.type==='commander');return c.order&&c.order.t}));
     await p.waitForTimeout(400); await p.screenshot({path:'qa/layout-desktop-1920.png'});
   } else await p.screenshot({path:`qa/layout-desktop-${w}.png`});
 }
 console.log('errors',JSON.stringify(errs)); await b.close();
})();
