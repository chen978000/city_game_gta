import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const p=await browser.newPage({viewport:{width:1540,height:980},hasTouch:true,isMobile:true,deviceScaleFactor:1,userAgent:'Mozilla/5.0 (Linux; Android 13; wv) AppleWebKit/537.36 Chrome/113.0 Mobile Safari/537.36'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 if(process.env.LAYOUT_DIR)await p.route('**/game/game.js',r=>r.fulfill({path:process.env.LAYOUT_DIR+'/game.js'}));
 if(process.env.LAYOUT_DIR)await p.route('**/game/index.html',r=>r.fulfill({path:process.env.LAYOUT_DIR+'/index.html'}));
 await p.goto(process.argv[2],{timeout:140000,waitUntil:'domcontentloaded'});
 const game=p.frameLocator('#game');
 const screen=async(name,profile,cutout)=>{
   await p.selectOption('#profile',profile);await p.selectOption('#cutout',cutout);
   await p.waitForTimeout(540);
   await p.click('#check');await p.waitForTimeout(200);
   const log=await p.evaluate(()=>{const r=window.__233PreviewReport;return [r.horizontalOverflow,r.unsafeControls.map(x=>x.text||x.element),r.unsafeTexts.map(x=>x.element)]});
   console.log(name,profile,JSON.stringify(log).slice(0,440));
   if(name==='roam'||name==='small'){
     const gap=await game.locator('#mobBoard').evaluate(el=>{
       const b=el.getBoundingClientRect(),phone=el.ownerDocument.querySelector('#onMobile')?.getBoundingClientRect();
       return !phone?.width||!b.width||phone.right<=b.left||phone.left>=b.right||phone.bottom<=b.top||phone.top>=b.bottom
     });
     console.log('Phone clear of vehicle button',gap);
     console.log('Viewport, world, stick, fire, jump, belt',await game.locator('body').evaluate(body=>{
       const d=body.ownerDocument;
       return [d.defaultView.innerWidth,d.defaultView.innerHeight,...['#world','#stick','#fireTouch','#leap','#belt button'].map(s=>{
         const b=d.querySelector(s).getBoundingClientRect();return [b.width,b.height].map(Math.round)
       })]
     }))
   }
   if(process.env.CHECK_BOXES&&['roam','small','zsmall'].includes(name))console.log(await game.locator('body').evaluate(body=>{
     const vw=body.ownerDocument.defaultView;
     return Array.from(body.querySelectorAll('button,#stick,#raidNav,#pilot,#belt,#abilityRow,#equipment,#heroTray,.mini,#mobile,#battle')).map(e=>{
       const r=e.getBoundingClientRect(),s=vw.getComputedStyle(e);
       if(!r.width||r.right<0||r.bottom<0||r.left>vw.innerWidth||r.top>vw.innerHeight)return '';
       return [e.id||e.className||e.parentNode.id,e.offsetParent?.id||'-',Math.round(r.left)+','+Math.round(r.top),Math.round(r.width)+'x'+Math.round(r.height),s.position[0],s.left,s.top].join(' ')
     }).filter(Boolean).join('\n')
   }));
   await p.locator('#game').screenshot({path:'dist/check-'+name+'.png',scale:'css',timeout:16000})
 };
 await game.locator('#fireTouch').waitFor({state:'visible',timeout:180000});
 await game.locator('#splash').waitFor({state:'hidden',timeout:180000});
 await screen('roam','redmi-9a','hole');
 await screen('small','compact','notch');
 await game.locator('[data-fast=menu]').tap();
 await screen('pause','oppo-a17','notch');
 await game.locator('[data-go="zombie"]').first().tap();
 await screen('zombie','iphone-14-pro','island');
 await screen('zsmall','compact','notch');
 await game.locator('#zPauseBtn').tap();
 await screen('zpause','xiaomi-14','hole');
 await game.locator('#zResume').tap();
 await screen('zplay','vivo-y17s','hole');
 await game.locator('#fireTouch').tap();
 assert.deepEqual(errors,[]);
 console.log('Preview interactions passed');
} finally{await browser.close()}
