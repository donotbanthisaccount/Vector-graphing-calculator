// Optional argument: previous HTML for the same keystroke and final RGBA comparison.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path');
const current=path.join(__dirname,'../../index.html');
const inputText=String.raw`g(x,y,z)=\left(\sin(x)\cos(y)+\sin(2x+0.3\int_{yz}^{x}e^{t^{2}}dtz)\cos(2y)+\sin(0.4xy)\cos(0.9z)+\sin(y+0.6x)\cos(z+0.4y)+\sin(0.3yz)\cos(x+0.6z)+\sin(x+0.4yz)\cos(0.6x+y)\right)\exp(-z^{2}/9)`;
async function trial(browser,file){
 const page=await browser.newPage({viewport:{width:1100,height:620}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',path:file}));
  await page.goto('http://localhost:4321/');
  await page.evaluate(()=>document.fonts.ready);
  const idle=()=>page.waitForFunction(()=>!drawPending&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing,null,{timeout:60000});
  await idle();
  await page.evaluate(text=>{
   if(typeof cloudQuality!=='undefined')cloudQuality='direct'; // Exercise the numerical ray fallback.
   constants=[];mode='3d';span=1.25;scale=1;pan={x:0,y:0,z:0};quality=42;
   expressions=[{id:1,text:'y=2sin(x)',show:true,color:'#72d8bb'},{id:2,text,show:true,color:'#ffb968'}];
   rebuildDefinitions();renderRows(2);
  },inputText);
  await page.evaluate(()=>{
   // Bound the reference run. Both paths still use the normal quadrature and ray steps.
   CW=112;CH=96;dpr=1;canvas.width=CW;canvas.height=CH;
   const input=document.querySelector('[data-id="2"] .latex-input'),pos=input.value.indexOf('dtz')+3;
   input.setSelectionRange(pos,pos);
   const foreground=draw;
   window.mainDraws=0;
   draw=(...args)=>{mainDraws++;return foreground(...args)};
   window.digest=async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',ctx.getImageData(0,0,canvas.width,canvas.height).data)));
   document.addEventListener('keydown',()=>{
    window.start=performance.now();
    requestAnimationFrame(()=>requestAnimationFrame(()=>window.elapsed=performance.now()-start));
   },{once:true,capture:true});
  });
  await page.keyboard.press('Backspace');
  await page.waitForFunction(()=>window.elapsed!==undefined);
  await idle();
  const result=await page.evaluate(async()=>({text:expressions[1].text,ms:Math.round(elapsed),mainDraws,
   status:vgNavigation.status||gpuStatus,errors:[...previousGraphErrors],pixels:await digest()}));
  console.log(path.basename(file),'Backspace to second animation frame',result.ms,'ms, foreground draws',result.mainDraws,result.status);
  assert.equal(result.text,inputText.replace('dtz','dt'));
  assert.equal(result.status,'CPU volume fallback');
  assert.deepEqual(result.errors,[]);
  if(file!==current)return result.pixels;
  assert.equal(result.mainDraws,0);
  // Exercise navigation and release while this valid integral forces CPU rays.
  await page.evaluate(()=>document.activeElement.blur());
  const background=()=>page.evaluate(()=>!mainDraws&&!vgNavigation.failed&&vgNavigation.status==='CPU volume fallback');
  for(const action of ['orbit','pan']){
   await page.evaluate(action=>{
    drag={button:action==='orbit'?0:2};
    if(action==='orbit')yaw+=.1;else pan.x+=.1;
    schedule();
   },action);
   await page.waitForFunction(()=>!drawPending&&!vgNavigation.busy&&vgNavigation.frames.has(vgNavigation.key),null,{timeout:60000});
   assert(await background(),action);
   await page.evaluate(()=>{drag=null;schedule()});
   await idle();
   assert(await background(),action+' release');
  }
  for(const amount of [1.1,1/1.1]){
   await page.evaluate(amount=>zoomBy(amount,[]),amount);
   await page.waitForFunction(()=>!zoomMotion);
   await idle();
   assert(await background(),'zoom');
  }
  console.log('Integral cloud orbit, pan, release and zoom in/out stayed in the worker');
  // Before another render can reply, supersede it via the real edit handler.
  // The next equation must not wait behind the previous CPU ray loop.
  const replaced=await page.evaluate(()=>new Promise(resolve=>{
   pan.x+=.2;schedule();
   requestAnimationFrame(()=>{
    const old=vgNavigation.worker,wasBusy=vgNavigation.busy;
    const input=document.querySelector('[data-id="2"] .latex-input');
    input.value='g(x,y,z)=sin(x+y+z)';input.dispatchEvent(new Event('input'));
    resolve(wasBusy&&old&&old!==vgNavigation.worker);
   });
  }));
  assert(replaced,'Obsolete render still owns the view worker');
  await idle();
  assert(await page.evaluate(()=>!vgNavigation.failed&&vgNavigation.status==='WebGL 2 volume'&&!previousGraphErrors.size&&!mainDraws));
  // A separate invalid row must not disable asynchronous cloud navigation.
  await page.evaluate(()=>{expressions[0].text='y=sin(';rebuildDefinitions();schedule()});
  await idle();
  assert(await page.evaluate(()=>previousGraphErrors.has(1)));
  await page.evaluate(()=>{drag={button:2};pan.x+=.1;schedule()});
  await idle();
  assert(await page.evaluate(()=>!vgNavigation.failed&&!mainDraws&&vgNavigation.frames.has(vgNavigation.key)));
  await page.evaluate(()=>{drag=null;schedule()});
  await idle();
  for(const text of [String.raw`g(x,y,z)=\int_{y}^{x}e^{t^2}dt+z`,String.raw`h(x,y)=\int_0^{x}e^{t^2}dt+y`]){
   await page.evaluate(text=>{
    mode='2d';showZeroSlice=true;expressions=[{id:3,text,color:'#ffb968',show:true,extrema:false}];
    rebuildDefinitions();schedule();
   },text);
   await idle();
   assert(await page.evaluate(()=>!mainDraws&&!vgNavigation.failed&&!previousGraphErrors.size&&vgNavigation.status==='CPU heatmap fallback'),text);
  }
  // Hide a cloud in the same animation frame that submitted it, before
  // the worker can reply. No keystroke should be needed to unblock orbit.
  for(const keepSurface of [false,true]){
   const cancelled=await page.evaluate(({text,keepSurface})=>new Promise(resolve=>{
    mode='3d';drag=null;
    expressions=[{id:4,text,show:true,color:'#ffb968'}];
    if(keepSurface)expressions.push({id:5,text:'y=2sin(x)',show:true,color:'#72d8bb'});
    rebuildDefinitions();renderRows();schedule();
    requestAnimationFrame(()=>{
     const old=vgNavigation.worker,wasBusy=vgNavigation.busy;
     if(keepSurface)expressions[0].styleVisibility.click();
     else document.querySelector('#expressions .color-dot').dispatchEvent(new MouseEvent('dblclick'));
     resolve(wasBusy&&old&&old!==vgNavigation.worker&&!expressions[0].show);
    });
   }),{text:result.text,keepSurface});
   assert(cancelled,'Hidden field still occupies the view worker');
   await idle();
   const before=await page.evaluate(()=>digest());
   await page.evaluate(()=>{drag={button:0};yaw+=.35;schedule()});
   await idle();
   assert(await page.evaluate(()=>!vgNavigation.failed&&vgNavigation.frames.has(vgNavigation.key)));
   assert.notDeepEqual(await page.evaluate(()=>digest()),before,'Orbit did not update the displayed pixels');
   await page.evaluate(()=>{drag=null;schedule()});
   await idle();
  }
  console.log('Orbit after hiding a busy field passed with and without a remaining surface');
  // Start a real CPU render, retarget it while it is sampling, then
  // release at the new camera. A pure cloud should finish that same pass.
  await page.evaluate(text=>{
   CW=180;CH=128;canvas.width=CW;canvas.height=CH;
   expressions=[{id:6,text,show:true,color:'#ffb968'}];
   rebuildDefinitions();
   window.counts=[];window.cancelled=0;window.starts=0;window.released=false;
   window.previews=[];window.progressLabel='';
   const worker=vgNavigation.worker;
   worker.addEventListener('message',({data})=>{
    if(data.cancelled)cancelled++;
    if(data.sampling)starts++;
    if(data.preview)previews.push(data.key);
    if(starts===1&&data.preview&&!drag){
     drag={button:0};yaw+=.2;schedule();
    }else if(starts>=2&&data.progress){
     counts.push(data.progress);
     if(!released&&data.progress.done>0&&!$('renderStatus').hidden){
      progressLabel=$('renderStatus').innerText;
      released=true;drag=null;schedule();
     }
    }
   });
   schedule();
  },result.text);
  await idle();
  const check=await page.evaluate(()=>({counts,cancelled,starts,previews,progressLabel,released,
   hidden:$('renderStatus').hidden,finished:!vgNavigation.active&&!vgNavigation.failed}));
  assert.equal(check.starts,2,'Releasing the same camera restarted the ray pass');
  assert.equal(check.cancelled,1);
  assert.equal(new Set(check.previews).size,2);
  assert(check.released&&check.hidden&&check.finished);
  assert.match(check.progressLabel,/Render: [\d,]+\/23,040 rays/);
  for(const [i,{done,total}] of check.counts.entries()){
   assert.equal(total,180*128);
   assert(Number.isInteger(done)&&done<total&&(i?done>check.counts[i-1].done:done===0));
  }
  const actual=await page.evaluate(()=>digest());
  const reference=await page.evaluate(()=>{draw(true);return digest()});
  assert.deepEqual(actual,reference,'Cloud preview altered the final pixels');
  console.log('Retargeting, same-view release, ray counts, automatic hiding and full-quality pixels passed');
  assert.deepEqual(errors,[]);
  console.log('Replacement, invalid sibling, navigation, zero slice and heatmap passed');
  return result.pixels;
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const previous=process.argv[2]&&await trial(browser,process.argv[2]);
  const result=await trial(browser,current);
  if(previous)assert.deepEqual(result,previous,'Edited cloud pixels changed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
