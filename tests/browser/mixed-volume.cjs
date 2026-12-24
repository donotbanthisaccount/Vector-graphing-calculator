// Optional argument: the previous standalone HTML, for pixel and timing comparisons.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {vectors,surface}=require('./fixtures/component.cjs');
const current=path.join(__dirname,'../../index.html');
const texts=[...vectors,surface,String.raw`f(x,y,z)=\sin(x)\cos(y)\exp(-z^{2}/9)`];
async function trial(browser,file){
 const page=await browser.newPage({viewport:{width:1380,height:680}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 try{
  const body=fs.readFileSync(file,'utf8');
  await page.route('http://localhost:4321/',route=>route.fulfill({contentType:'text/html',body}));
  await page.goto('http://localhost:4321/');
  const idle=()=>page.waitForFunction(()=>!drawPending&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing);
  await idle();
  const result=await page.evaluate(async texts=>{
   constants=[];mode='3d';span=9;cubeSize=.36;quality=42;scale=1;yaw=.4;pitch=.45;pan={x:0,y:0,z:0};
   expressions=texts.map((text,i)=>({text,id:i+1,color:['#72d8bb','#66cbff','#b18bff','#ffb968'][i],show:i>=2}));
   rebuildDefinitions();
   const [,,s,f]=expressions;
   const mesh=surfaceMesh(s,'scalar2',true,true);
   const list=[{entry:s,kind:'scalar2'},{entry:f,kind:'cloud3'}];
   const median=a=>+a.sort((a,b)=>a-b)[Math.floor(a.length/2)].toFixed(1);
   const masks=[],hashes=[],frames={};
   const digest=async data=>Array.from(new Uint32Array(await crypto.subtle.digest('SHA-256',data)));
   window.frameHash=()=>digest(ctx.getImageData(0,0,canvas.width,canvas.height).data);
   // A fresh set of frames per angle prevents reuse of a stale projection.
   for(let i=-2;i<11;i++){
    yaw=.4+i*.07;
    const input=new Map([[s,[{mesh,material:s}]]]);
    const geo=volumeGeometry(CW,CH,undefined,true);
    const start=performance.now();
    paintVolumeGeometry(list,geo,input,false);
    if(i>=0){masks.push(performance.now()-start);hashes.push(await digest(geo.depth));}
   }
   let order=[];
   if(gpuGeometry.composite){
    const composite=gpuGeometry.composite,paint=paintVolumeGeometry;
    gpuGeometry.composite=function(){order.push('geometry');return composite.call(this)};
    paintVolumeGeometry=(...args)=>{order.push('mask');return paint(...args)};
   }
   drag={button:0};
   for(const scene of ['surface','volume','both']){
    s.show=scene!=='volume';f.show=scene!=='surface';
    const times=[];
    for(let i=-1;i<5;i++){
     yaw=.4+i*.027;order=[];
     const start=performance.now();
     draw(true);
     ctx.getImageData(0,0,1,1); // Include completion of WebGL commands.
     if(i>=0)times.push(performance.now()-start);
    }
    if(f.show&&gpuStatus!=='WebGL 2 volume'||gpuGeometry.failed||previousGraphErrors.size)throw Error('Render failed: '+gpuStatus);
    frames[scene]=median(times);
    hashes.push(await frameHash());
   }
   return {hashes,order,frames,mask:median(masks),faces:mesh.polygons.length};
  },texts);
  if(file===current)assert.deepEqual(result.order,['mask','geometry'],'depth should run before waiting for the GPU');
  console.log(path.basename(file),result.faces,'faces, median ms',result.frames,'mask',result.mask);
  // Exercise the real worker on the same definitions and check the final image.
  await page.evaluate(()=>{yaw=.7;schedule()});
  await page.waitForFunction(()=>vgNavigation.failed||(!drawPending&&!vgNavigation.busy&&vgNavigation.frames.has(vgNavigation.key)));
  assert(await page.evaluate(()=>!vgNavigation.failed&&vgNavigation.status==='WebGL 2 volume'));
  result.hashes.push(await page.evaluate(()=>frameHash()));
  await page.evaluate(()=>{drag=null;schedule()});await idle();
  result.hashes.push(await page.evaluate(()=>frameHash()));
  assert(await page.evaluate(()=>!vgNavigation.failed&&!previousGraphErrors.size));
  // A skipped volume or a failed GPU shader must still paint the surface once.
  await page.evaluate(()=>{drag={button:0};expressions[3].show=false;draw(true)});
  const alone=await page.evaluate(()=>frameHash());
  await page.evaluate(()=>{expressions[3].show=true;expressions[3].text='f(x,y,z)=0';rebuildDefinitions();draw(true)});
  assert.deepEqual(await page.evaluate(()=>frameHash()),alone);
  await page.evaluate(text=>{
   expressions[3].text=text;rebuildDefinitions();renderModes.volume='cpu';draw(true);
  },texts[3]);
  const cpu=await page.evaluate(()=>frameHash());
  await page.evaluate(()=>{
   renderModes.volume='gpu';installGPUProgram=()=>{throw Error('intentional shader failure')};draw(true);
  });
  assert.equal(await page.evaluate(()=>gpuStatus),'CPU volume fallback');
  assert.deepEqual(await page.evaluate(()=>frameHash()),cpu);
  assert.deepEqual(errors,[]);
  return result.hashes;
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const prior=process.argv[2]&&await trial(browser,process.argv[2]);
  const hashes=await trial(browser,current);
  if(prior)assert.deepEqual(hashes,prior,'changed depth, orbit or settled pixels');
  console.log('Mixed volume, background renderer, empty volume and shader fallback passed.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
