// Optional argument: an earlier standalone build. Compare real orbit frames,
// including the first frame of a second gesture after the worker settles.
const {chromium,firefox}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const current=path.resolve(__dirname,'../../index.html');
const surface=String.raw`f(x,y)=\operatorname{comp}_{\vec{r}(x)}{\vec{r}(y)}`;
const helix=String.raw`\vec{r}(t)=\hat{i}\cos{t}+\hat{j}\sin{t}+t\hat{k}`;
const bracket=String.raw`\vec{r}(t)=\langle \cos{t},\sin{t},t\rangle`;

async function trial(browser,file,curve,edit=false){
 const page=await browser.newPage({viewport:{width:1180,height:620}});
 page.setDefaultTimeout(120000);
 const errors=[],rebuilt=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.text().startsWith('Orbit sampled'))rebuilt.push(m.text())});
 let html=fs.readFileSync(file,'utf8');
 // Both the page and the view worker run this code. A pure camera turn
 // should only reproject the existing world geometry and markers.
 for(const fn of ['heightSurfacePolygons','vgComputeExtrema','vgCurveIntervals']){
  const index=html.indexOf('function '+fn+'(');
  assert(index>0);
  const start=html.indexOf('{',index)+1;
  html=html.slice(0,start)+`if(typeof vgOffscreen!=='undefined'&&vgNavigating())console.log('Orbit sampled ${fn}');`+html.slice(start);
 }
 await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',body:html}));
 await page.addInitScript(()=>localStorage.setItem('vectorgraph-v1',JSON.stringify({mode:'3d',expressions:[],constants:[]})));
 await page.goto('http://localhost:4321/');
 const idle=()=>page.waitForFunction(()=>!drawPending&&!vgNavigation.busy&&!vgNavigation.finishing&&!implicitJobs.current);
 await idle();await page.evaluate(()=>document.fonts.ready);
 await page.evaluate(({curve,surface,edit})=>{
  mode='3d';span=10;quality=42;scale=1;pan={x:0,y:0,z:0};yaw=-.47;pitch=.51;
  constants=[];expressions=[{id:1,text:curve,show:true,color:'#ff80a8'},{id:2,text:edit?'':surface,show:true,color:'#ffba66'}];
  rebuildDefinitions();renderRows();
  const present=vgPresentFrame;
  window.arrivals=[];
  vgPresentFrame=frame=>{present(frame);arrivals.push(performance.now())};
  if(edit){
   const input=document.querySelector('[data-id="2"] .latex-input');
   input.value=surface;input.dispatchEvent(new Event('input',{bubbles:true}));
  }else schedule();
 },{curve,surface,edit});
 await idle();
 const snapshot=()=>page.evaluate(async()=>{
  if(previousGraphErrors.size||vgNavigation.failed||implicitJobs.failed)throw Error('Graph failed');
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  return {hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pixels))),
   yaw,pitch,markers:vgExtremaHits.map(hit=>hit.point)};
 });
 const snapshots=[await snapshot()];
 const rect=await page.locator('#graph').boundingBox();
 const x=Math.round(rect.x+135),y=Math.round(rect.y+240);
 await page.mouse.move(x,y);
 const gestures=[];
 for(let j=0;j<2;j++){
  await page.mouse.down();
  await page.evaluate(async({x,y})=>{
   const tick=()=>new Promise(requestAnimationFrame);
   await tick();arrivals.length=0;window.start=performance.now();
   for(let i=1;i<=45;i++){
    canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:x+i*2,clientY:y,buttons:1}));
    await tick();
   }
   window.end=performance.now();
  },{x:x+j*90,y});
  await idle();
  const stats=await page.evaluate(()=>{
   const frames=arrivals.filter(t=>t<=end).length;
   return {firstMs:Math.round(arrivals[0]-start),frames,elapsedMs:Math.round(end-start),fps:+(1000*frames/(end-start)).toFixed(1)};
  });
  assert(Number.isFinite(stats.firstMs),'No worker frame reached the canvas');
  gestures.push(stats);
  snapshots.push(await snapshot());
  await page.mouse.up();await idle();
  snapshots.push(await snapshot());
 }
 console.log(path.basename(file),curve,{gestures,rebuilt});
 assert.deepEqual(errors,[]);
 if(file===current){
  assert.deepEqual(rebuilt,[],'Rebuilt geometry on orbit');
  assert(await page.evaluate(()=>vgAsyncSurfaceScene()&&vgNavigation.settledView!==null));
 }
 assert(snapshots[4].yaw>snapshots[0].yaw+1);
 await page.close();
 return snapshots;
}
(async()=>{
 const browser=await (process.env.FIREFOX?firefox.launch({headless:false,firefoxUserPrefs:{'webgl.force-enabled':true,'gfx.webrender.all':true}}):
  chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']}));
 try{
  const before=process.argv[2]&&await trial(browser,path.resolve(process.argv[2]),helix);
  const after=await trial(browser,current,helix);
  const reference=await trial(browser,current,bracket);
  assert.deepEqual(after,reference,'Helix differs from angle brackets');
  if(before)assert.deepEqual(after,before,'Helix changed from earlier build');
  const repeated=await trial(browser,current,helix.replace('{j}','{i}'),true);
  assert.deepEqual(repeated,await trial(browser,current,bracket.replace('},\\sin{t}', '}+\\sin{t},0'),true),'Repeated axis changed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
