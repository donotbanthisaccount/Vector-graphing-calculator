// Run with Playwright. Optional argument compares against an earlier HTML build.
const {chromium,firefox}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const current=path.resolve(__dirname,'../../index.html');
async function test(browser,file){
 const page=await browser.newPage({viewport:{width:1100,height:620}});
 const errors=[];
 page.setDefaultTimeout(90000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('vectorgraph-v1',JSON.stringify({mode:'3d',expressions:[],constants:[]})));
 await page.goto(pathToFileURL(file).href);
 const idle=()=>page.waitForFunction(()=>!drawPending&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing);
 await idle();await page.evaluate(()=>document.fonts.ready);
 await page.evaluate(()=>{
  window.metrics={};
  const render=draw,present=vgPresentFrame;
  draw=(...args)=>{metrics.draws++;return render(...args)};
  vgPresentFrame=(...args)=>{metrics.frames++;return present(...args)};
  window.setRow=(id,text)=>{
   const input=document.querySelector('[data-id="'+id+'"] .latex-input');
   input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));
  };
 });
 const hashes=[];
 for(const [dim,text] of [['2d',String.raw`y=2\int_{0}^{x}\sin^{2}(t)dt`],['3d','z=sin(x)cos(y)']]){
  await page.evaluate(({dim,text})=>{
   mode=dim;expressions=[{text,id:1,show:true,color:'#66cbff'}];
   constants=[];rebuildDefinitions();renderRows(1);schedule();
   const input=document.querySelector('.latex-input');
   input.setSelectionRange(text.length,text.length);
  },{dim,text});
  await idle();
  const typed=await page.evaluate(async()=>{
   const tick=()=>new Promise(requestAnimationFrame);
   await tick();window.metrics={draws:0,frames:0};
   const times=[];
   for(const key of '+0.123'){
    const t=performance.now();
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
    await tick();times.push(Math.round(performance.now()-t));
   }
   return {times,text:expressions[0].text,saved:JSON.parse(localStorage.getItem('vectorgraph-v1')).expressions[0].text};
  });
  assert.equal(typed.text,text+'+0.123');assert.equal(typed.saved,typed.text);
  await idle();
  const result=await page.evaluate(async()=>{
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   return {...metrics,hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pixels))),
    errors:[...previousGraphErrors],failed:vgNavigation.failed};
  });
  console.log(path.basename(file),dim,'key to next frame (ms)',typed.times,'page draws',result.draws,'worker images',result.frames);
  hashes.push(result.hash);
  assert.deepEqual(result.errors,[]);assert(!result.failed);
  if(file===current){assert.equal(result.draws,0);assert(result.frames>0)}
 }
 if(file===current){
  const delay=page.locator('#typingDelay');
  await page.click('#graphSettings');
  assert.equal(await delay.inputValue(),'20');
  assert(await page.evaluate(()=>$('typingControls').previousElementSibling.id==='vectorFieldControls'));
  await delay.press('End');
  assert.equal(await page.locator('#typingDelayValue').textContent(),'500 ms');
  await page.click('#closeGraphSettings');
  await page.evaluate(async()=>{
   const last=metrics.frames;
   setRow(1,'z=x+y');
   await new Promise(requestAnimationFrame);
   if(!drawPending||metrics.frames!==last||vgNavigation.busy)throw Error('Delay skipped');
  });
  await idle();
  await page.click('#graphSettings');
  await delay.press('Home');
  assert.equal(await delay.inputValue(),'0');
  await page.click('#closeGraphSettings');
  await page.evaluate(()=>{const input=document.querySelector('#expressions .latex-input');enterExpressionEdit(input.closest('.expr'),input)});
  // Hold an obsolete render until another edit arrives, even on fast GPUs.
  await page.evaluate(async()=>{
   const worker=vgNavigation.worker;
   const send=worker.postMessage.bind(worker);
   worker.postMessage=(message,...args)=>{
    if(message.settle){window.held=worker;return}
    send(message,...args);
   };
   setRow(1,'z=x');
   setRow(1,'z=x+');
   await new Promise(requestAnimationFrame);
   if(!window.held||!vgNavigation.busy||JSON.parse(vgNavigation.scene).expressions[0].text!=='z=x+')throw Error('Latest edit missed the first animation frame');
  });
  await page.waitForFunction(()=>window.held&&vgNavigation.busy);
  await page.keyboard.press('y');
  assert.equal(await page.evaluate(()=>expressions[0].text),'z=x+y');
  await idle();
  assert(await page.evaluate(()=>held!==vgNavigation.worker&&!metrics.draws&&!previousGraphErrors.size&&!vgNavigation.failed));
  await page.keyboard.press('Control+z');
  assert.equal(await page.evaluate(()=>expressions[0].text),'z=x+');
  await page.keyboard.press('Control+y');await idle();
  assert.equal(await page.evaluate(()=>expressions[0].text),'z=x+y');
  // Manual entry, invalid then corrected, and a dependent constant.
  await page.locator('#expressions .math-editor-tab').last().click();
  const input=page.locator('#expressions .latex-input');
  await input.fill('y=sin(');await idle();
  assert(await page.evaluate(()=>previousGraphErrors.has(1)));
  await input.fill('y=a*x');
  await page.evaluate(()=>{
   constants=[{id:2,text:'a=1',color:'#ffd069',show:true}];rebuildDefinitions();renderConstants();setRow(2,'a=3');
  });
  await idle();
  assert(await page.evaluate(()=>scalarVals.a===3&&!metrics.draws&&!vgNavigation.failed&&!previousGraphErrors.size));
  await page.evaluate(()=>{vgReleaseViewWorker();window.Worker=undefined;setRow(1,'y=2x')});
  await idle();
  assert(await page.evaluate(()=>metrics.draws>0&&!previousGraphErrors.size),'Missing foreground fallback');
  await page.reload();await idle();
  assert.equal(await delay.inputValue(),'0');
  assert.equal(await page.locator('#typingDelayValue').textContent(),'0 ms');
 }
 assert.deepEqual(errors,[]);await page.close();return hashes;
}
(async()=>{
 const browser=await (process.env.FIREFOX?firefox.launch({headless:false,firefoxUserPrefs:{'webgl.force-enabled':true,'gfx.webrender.all':true}}):chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']}));
 try{
  const before=process.argv[2]&&await test(browser,path.resolve(process.argv[2]));
  const after=await test(browser,current);
  if(before)assert.deepEqual(after,before,'Final graph changed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
