// Time actual pointer and wheel events. A worker reply only counts once it
// changes the displayed camera. Optional argument: the previous standalone HTML.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {vectors,surface}=require('./fixtures/component.cjs');
const current=path.join(__dirname,'../../index.html');
const texts=[...vectors,surface,String.raw`f(x,y,z)=\sin(x)\cos(y)\exp(-z^{2}/9)`];
async function trial(browser,file,depth){
 const page=await browser.newPage({viewport:{width:1270,height:640}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  const body=fs.readFileSync(file,'utf8')
   .replace('const settled=vgWorkerLayer?', 'self.pathUsed=null;const settled=vgWorkerLayer?')
   .replace('vgBindFogGeometry(g,frame);',"vgBindFogGeometry(g,frame);self.pathUsed='gpu';")
   .replace('packVolumeDepth(depth,geo,strokes);',"packVolumeDepth(depth,geo,strokes);self.pathUsed='cpu';")
   .replace('self.postMessage({frame,scene,key','self.postMessage({pathUsed:self.pathUsed,frame,scene,key');
  await page.route('http://localhost:4321/',route=>route.fulfill({contentType:'text/html',body}));
  await page.goto('http://localhost:4321/');
  const idle=()=>page.waitForFunction(()=>!drawPending&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing&&!zoomMotion);
  await idle();
  await page.evaluate(({texts,depth})=>{
   constants=[];mode='3d';span=9;cubeSize=.36;quality=42;scale=1;yaw=.4;pitch=.45;pan={x:0,y:0,z:0};
   expressions=texts.map((text,i)=>({text,id:i+1,color:['#72d8bb','#66cbff','#b18bff','#ffb968'][i],show:i>=2}));
   if(depth)renderModes.depth=depth;
   rebuildDefinitions();vgStartNavigation();
   const shown=new WeakMap(),present=vgPresentFrame;
   vgPresentFrame=frame=>{present(frame);shown.set(frame,performance.now())};
   window.resetTrace=()=>{window.trace=[];window.initialView=JSON.stringify(projectSnapshot().view);window.started=performance.now()};
   resetTrace();
   vgNavigation.worker.addEventListener('message',({data})=>{
    if(!shown.has(data.frame))return;
    trace.push({ms:Math.round(shown.get(data.frame)-started),changed:data.key!==initialView,
     path:data.pathUsed,partial:data.partial,settled:!!data.settled});
   });
   schedule();
  },{texts,depth});
  await idle();
  const times={},hashes=[];
  const start=()=>page.evaluate(()=>resetTrace());
  const report=async name=>{
   const trace=await page.evaluate(()=>window.trace);
   const changed=trace.find(f=>f.changed);
   if(name!=='release'){
    assert(changed,name+' never moved');
    times[name+' first']=changed.ms;
    if(file===current)assert(trace[0].changed,name+' rendered the previous view');
   }
   assert(trace.some(f=>f.path===(depth||'cpu')),name+' missing requested depth pass');
   times[name+' done']=trace.at(-1).ms;
   if(name!=='pan'){
    assert(trace.at(-1).settled&&!trace.at(-1).partial);
    assert(await page.evaluate(()=>!vgNavigation.failed&&!previousGraphErrors.size&&vgNavigation.status==='WebGL 2 volume'));
    hashes.push(await page.evaluate(async()=>{
     const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
     return Array.from(new Uint32Array(await crypto.subtle.digest('SHA-256',pixels)));
    }));
   }
  };
  await page.mouse.move(860,320);await page.keyboard.down('x');await page.mouse.down();
  await start();await page.mouse.move(915,320,{steps:8});
  await page.waitForFunction(()=>!drawPending&&!vgNavigation.busy&&vgNavigation.frames.has(vgNavigation.key));
  await report('pan');
  await start();await page.mouse.up();await page.keyboard.up('x');await idle();await report('release');
  for(const delta of [135,-135]){
   const before=await page.evaluate(()=>scale);
   await start();await page.mouse.wheel(0,delta);
   await page.waitForFunction(before=>scale!==before,before);await idle();
   await report(delta>0?'zoom out':'zoom in');
  }
  console.log(path.basename(file),depth||'default',JSON.stringify(times));
  assert.deepEqual(errors,[]);
  return hashes;
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const prior=process.argv[2]&&await trial(browser,process.argv[2]);
  const hashes=await trial(browser,current);
  if(prior)assert.deepEqual(hashes,prior,'Default settled image changed after an X drag or wheel zoom');
  await trial(browser,current,'gpu');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
