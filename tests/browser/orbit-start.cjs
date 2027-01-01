// Optional previous standalone HTML. Time the actual canvas update, including
// worker startup, vs a second gesture after pointerup. No timing thresholds.
const {chromium,firefox}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {vectors,surface}=require('./fixtures/component.cjs');
const current=path.resolve(__dirname,'../../index.html');
const scenes={
 sheet:['r(u,v)=<u cos(v),v sin(u),sqrt(v)>'],
 helix:[vectors[1]],
 component:[...vectors,surface]
};
async function trial(browser,file,name,cpu){
 const page=await browser.newPage({viewport:{width:1080,height:550}});
 page.setDefaultTimeout(120000);
 const errors=[],work=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{
  if(m.text().startsWith('Orbit work'))work.push(m.text());
  if(/GPU fallback|Background renderer unavailable/.test(m.text()))errors.push(m.text());
 });
 const html=fs.readFileSync(file,'utf8')
  .replace('const values=vgSurfaceGrid(', "console.log('Orbit work: sample');const values=vgSurfaceGrid(")
  .replace('const buffer={vao,vbo,count:data.length/4}',"console.log('Orbit work: upload');const buffer={vao,vbo,count:data.length/4}")
  .replace('self.postMessage(vgComputeExtrema(',"console.log('Orbit work: extrema');self.postMessage(vgComputeExtrema(");
 await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',body:html}));
 await page.addInitScript(()=>localStorage.setItem('vectorgraph-v1',JSON.stringify({mode:'3d',expressions:[],constants:[]})));
 await page.goto('http://localhost:4321/');
 const idle=()=>page.waitForFunction(()=>!drawPending&&!vgNavigation.busy&&!vgNavigation.finishing&&!implicitJobs.current);
 await idle();
 await page.evaluate(async({texts,cpu})=>{
  await document.fonts.ready;
  const start=vgStartNavigation,present=vgPresentFrame,render=draw;
  window.stats={started:0,seeds:0,retired:0,settles:0,moves:0};
  vgStartNavigation=()=>{
   stats.started++;
   start();
   const w=vgNavigation.worker,send=w.postMessage.bind(w),receive=w.onmessage;
   w.postMessage=(d,...args)=>{
    if(d.retire)stats.retired++;
    if(d.meshes)stats.seeds++;
    if(d.settle)stats.settles++;
    if(d.scene&&!d.settle)stats.moves++;
    send(d,...args);
   };
   w.onmessage=event=>{
    if(window.hold&&event.data.frame){
     window.hold=false;window.resumeFrame=()=>receive(event);
    }else receive(event);
   };
  };
  window.times=[];
  canvas.addEventListener('pointermove',()=>{if(drag)window.began=performance.now()},true);
  const shown=()=>{if(window.began){times.push(Math.round(performance.now()-began));window.began=null}};
  vgPresentFrame=frame=>{present(frame);shown()};
  draw=(...args)=>{const value=render(...args);shown();return value};
  if(cpu)for(const key in renderModes)renderModes[key]='cpu';
  constants=[];mode='3d';quality=42;span=6;pan={x:0,y:0,z:0};scale=1;yaw=.6;pitch=.58;
  expressions=texts.map((text,i)=>({id:i+1,text,show:true,color:['#ff80a8','#62afff','#e4d27c'][i]}));
  rebuildDefinitions();renderRows();schedule();
 },{texts:scenes[name],cpu});
 await idle();
 const snapshot=()=>page.evaluate(async()=>{
  if(vgNavigation.failed||previousGraphErrors.size||implicitJobs.failed)throw Error('Render failed');
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  return {hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data))),yaw,markers:vgExtremaHits.map(h=>h.point)};
 });
 const snapshots=[await snapshot()];
 const direct=await page.evaluate(()=>vgDirectCamera());
 if(file===current&&!direct){
  assert(await page.evaluate(()=>!!vgNavigation.settledView),'Initial camera did not seed worker');
  if(name==='sheet')assert(work.includes('Orbit work: sample'));
  if(!cpu&&name!=='helix')assert(work.includes('Orbit work: upload'));
  if(name==='component')assert(work.includes('Orbit work: extrema'));
 }
 work.length=0;
 await page.evaluate(()=>{for(const k in stats)stats[k]=0});
 const box=await page.locator('#graph').boundingBox();
 let x=Math.round(box.x+90);
 await page.mouse.move(x,196);
 for(let i=0;i<2;i++){
  await page.mouse.down();
  await page.mouse.move(x+=4,196);await idle();
  snapshots.push(await snapshot());
  await page.mouse.up();await idle();
  snapshots.push(await snapshot());
  if(name==='sheet')assert.deepEqual(snapshots.at(-1),snapshots.at(-2),'Release changed the sheet');
 }
 const metrics=await page.evaluate(()=>({times,stats}));
 console.log(path.basename(file),name,cpu?'Canvas':'WebGL',metrics,work);
 assert.equal(metrics.times.length,2);
 assert(snapshots[3].yaw>snapshots[1].yaw&&snapshots[1].yaw>snapshots[0].yaw);
 assert.notDeepEqual(snapshots[1].hash,snapshots[0].hash);
 if(file===current&&!direct){
  const {started,seeds,retired,settles,moves}=metrics.stats;
  assert.deepEqual({started,seeds,retired,moves},{started:0,seeds:0,retired:0,moves:2});
  assert.deepEqual(work,[],'Repeated geometry work during an orbit or release');
  if(name==='sheet'){
   assert.equal(settles,0);
   // Release while the exact camera is still in flight, then deliver it.
   await page.evaluate(()=>window.hold=true);
   await page.mouse.down();await page.mouse.move(x+=4,196);
   await page.waitForFunction(()=>window.resumeFrame!==undefined);
   await page.mouse.up();await page.waitForFunction(()=>vgNavigation.next?.settle);
   await page.evaluate(()=>window.resumeFrame());await idle();
   assert(await page.evaluate(()=>stats.settles===0&&vgNavigation.settledView&&JSON.parse(vgNavigation.key).yaw===yaw));
   const released=await snapshot();
   await page.evaluate(()=>draw(true));
   assert.deepEqual(released,await snapshot(),'Quick release did not retain the exact final image');
  }
 }
 assert.deepEqual(errors,[]);
 await page.close();
 return snapshots;
}
(async()=>{
 const browser=await (process.env.FIREFOX?firefox.launch({headless:false,firefoxUserPrefs:{'webgl.force-enabled':true,'gfx.webrender.all':true}}):
  chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']}));
 try{
  for(const name of Object.keys(scenes))for(const cpu of [false,true]){
   const before=process.argv[2]&&await trial(browser,path.resolve(process.argv[2]),name,cpu);
   const after=await trial(browser,current,name,cpu);
   if(before)assert.deepEqual(after,before,'Changed '+name+' pixels or markers');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
