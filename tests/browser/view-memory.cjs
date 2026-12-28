// Run with an optional previous standalone file to see the old retention.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const current=path.join(__dirname,'../../index.html');
async function measure(browser,file){
 const page=await browser.newPage({viewport:{width:980,height:550}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const html=fs.readFileSync(file,'utf8').replace('self.postMessage({frame,scene,key,generation,settled:finished',
  'self.postMessage({memory:{curves:vgCurveMeshes.size,distinct:new Set(vgCurveMeshes.values()).size,surfaces:surfaceMeshCache.size,fields:fieldCache.size,rays:vgRayViews.size},frame,scene,key,generation,settled:finished');
 await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',body:html}));
 await page.goto('http://localhost:4321/');
 const idle=()=>page.waitForFunction(()=>!drawPending&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing);
 await idle();
 await page.evaluate(()=>{
  constants=[];mode='3d';quality=20;span=3;
  expressions=['r(t)=<cos(t),sin(t),t/2>','z=sin(x+y)','F(x,y)=<-y,x>','f(x,y,z)=xyz'].map((text,i)=>({id:i+1,text,color:'#66cbff',extrema:false,show:true}));
  rebuildDefinitions();renderRows();
 });
 await page.evaluate(()=>{
  renderModes.volume='cpu';CW=100;CH=88;dpr=1;canvas.width=CW;canvas.height=CH;
  if(!vgNavigation.worker)vgStartNavigation();
  window.stats=[];
  vgNavigation.worker.addEventListener('message',({data})=>{
   if(data.memory)stats.push({...data.memory,frames:vgNavigation.frames.size,bytes:vgNavigation.bytes});
  });
 });
 for(let i=0;i<24;i++){
  await page.evaluate(i=>{pan.x=.12*i;scale=1+.025*i;yaw=.21+.014*i;schedule()},i);
  await idle();
 }
 const stats=await page.evaluate(()=>stats);
 await page.evaluate(()=>$('clearExpressions').click());
 await idle();
 const cleared=await page.evaluate(()=>({rows:expressions.length,worker:!!vgNavigation.worker,frames:vgNavigation.frames.size,bytes:vgNavigation.bytes,
  meshes:[fieldCache,vgCurveMeshes,surfaceMeshCache,implicitMeshCache,vgExtremaCache,gpuGeometry.surfaceBuffers,...Object.values(vgVisibleMeshes)].reduce((s,v)=>s+v.size,0)}));
 console.log(path.basename(file),'views',stats.length,'first',stats[0],'last',stats.at(-1),'after clear',cleared);
 if(file===current){
  assert.equal(stats.length,24);
  for(const row of stats){
   assert.equal(row.distinct,1);assert.equal(row.fields,1);assert.equal(row.surfaces,1);
   assert(row.curves<=2&&row.rays<=1&&row.frames<=1&&row.bytes<=100*88*4);
  }
  assert.deepEqual(cleared,{rows:0,worker:false,frames:0,bytes:0,meshes:0});
  assert.deepEqual(errors,[]);
 }
 await page.close();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{for(const file of process.argv.slice(2).length?process.argv.slice(2):[current])await measure(browser,path.resolve(file));}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
