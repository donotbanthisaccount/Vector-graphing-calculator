// Pass a previous standalone file to time cold and repeated views and
// check every RGBA byte. Use SIZE=720 for the full ~135k CPU ray budget.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
const {vectors}=require('./fixtures/component.cjs');
const texts=[vectors[0],String.raw`f(x,y,z)=z\int_{x}^{y}e^{t^{2}}dt`];
const current=path.resolve(__dirname,'../../index.html');
async function trial(browser,file){
 const page=await browser.newPage({viewport:{width:1130,height:620}});
 page.setDefaultTimeout(180000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('http://localhost:4321/',route=>route.fulfill({contentType:'text/html',path:path.resolve(file)}));
 await page.goto('http://localhost:4321/');
 await page.evaluate(()=>document.fonts.ready);
 const idle=()=>page.waitForFunction(()=>!drawPending&&!zoomMotion&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing);
 await idle();
 await page.evaluate(({texts,size})=>{
  if(typeof cloudQuality!=='undefined')cloudQuality='direct'; // Exercise the numerical ray fallback.
  mode='3d';constants=[];span=7;scale=1;pan={x:0,y:0,z:0};yaw=-76*Math.PI/180;pitch=5*Math.PI/180;
  expressions=texts.map((text,i)=>({text,id:i+1,show:true,color:i?'#ffb968':'#72d8bb'}));
  rebuildDefinitions();renderRows();
  window.testWidth=size;
 },{texts,size:+process.env.SIZE||124});
 await page.evaluate(()=>{
  CW=testWidth;CH=Math.round(CW*.9);dpr=1;canvas.width=CW;canvas.height=CH;
  if(!vgNavigation.worker)vgStartNavigation();
  window.resetStats=()=>{window.stats={rays:[],aborts:0,frames:0};window.start=performance.now()};
  vgNavigation.worker.addEventListener('message',({data})=>{
   if(data.sampling)stats.rays.push(data.progress.done);
   if(data.cancelled)stats.aborts++;
   if(data.frame)stats.frames++;
  });
  window.pixels=async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',ctx.getImageData(0,0,CW,CH).data)));
  resetStats();schedule();
 });
 const hashes=[];
 async function report(label){
  await idle();
  const result=await page.evaluate(async()=>{
   if(vgNavigation.failed||previousGraphErrors.size||!$('renderStatus').hidden)throw Error('Incomplete view');
   return {ms:Math.round(performance.now()-start),...stats,hash:await pixels()};
  });
  console.log(path.basename(file),label,result.ms+'ms',result.frames+' worker frames','ray passes started at',result.rays);
  hashes.push(result.hash);
  return result;
 }
 await report('initial');
 for(const action of ['rotate','pan','zoom-in','zoom-out','revisit']){
  await page.evaluate(name=>{
   resetStats();
   if(name==='rotate')yaw+=.32;
   if(name==='pan')pan.x+=.35;
   if(name==='zoom-in'||name==='revisit')scale=1.2;
   if(name==='zoom-out')scale=.85;
   schedule();
  },action);
  const result=await report(action);
  if(file===current&&action==='revisit'){
   assert.equal(result.frames,1,'An older camera should have been evicted');
   assert.deepEqual(result.hash,hashes[3]);
  }
 }
 if(file!==current){await page.close();return hashes;}
 // A click during an in-flight mixed render must neither cancel it nor
 // discard a worker reply that arrives while the button is still down.
 await page.evaluate(()=>{
  CW=130;CH=112;canvas.width=CW;canvas.height=CH;span=2;
  expressions[1].text=String.raw`f(x,y,z)=z\int_{x}^{y}\sqrt{1+t^{2}}dt`;
  rebuildDefinitions();renderRows();resetStats();schedule();
 });
 await page.waitForFunction(()=>stats.rays.length);
 await page.mouse.click(810,285);
 await page.mouse.down();
 await page.evaluate(()=>schedule()); // Redundant request for the same pending view.
 const mixed=await report('click during render');
 assert(await page.evaluate(()=>!vgNavigation.active&&!vgNavigation.settling));
 await page.mouse.up();
 await page.mouse.click(810,285);
 await idle();
 assert.deepEqual(await page.evaluate(()=>stats),{rays:[0],aborts:0,frames:1});
 assert.deepEqual(await page.evaluate(()=>pixels()),mixed.hash);
 // Use the full ray budget here. With prepared integrands the small
 // click fixture can finish before even the first progress update.
 await page.evaluate(()=>{
  CW=410;CH=360;canvas.width=CW;canvas.height=CH;
  resetStats();drag={button:0};yaw+=.2;schedule();
 });
 await page.waitForFunction(()=>stats.rays.length&&!$('renderStatus').hidden&&/[1-9]/.test($('renderValue').innerText.split('/')[0]));
 await page.evaluate(()=>{drag=null;schedule()});
 const resumed=await report('mixed release');
 assert(resumed.rays.length===1||resumed.rays.length===2&&resumed.rays[1]>0,'Mixed release discarded sampled rays');
 assert.deepEqual(resumed.hash,await page.evaluate(()=>{draw(true);return pixels()}));
 // Neither a changed field nor a time/geometry edit may reuse a stale frame.
 for(const action of ['shader','time','geometry','rotate','return']){
  await page.evaluate(action=>{
   resetStats();
   if(action==='shader')expressions[1].text='f(x,y,z)=sin(x+t)cos(y)exp(-z^2/9)';
   if(action==='time')frameTime=1.5;
   if(action==='geometry')expressions[0].show=false;
   if(action==='rotate'){window.oldYaw=yaw;yaw+=.6;}
   if(action==='return')yaw=oldYaw;
   rebuildDefinitions();schedule();
  },action);
  const result=await report(action);
  assert.equal(await page.evaluate(()=>vgNavigation.status),'WebGL 2 volume');
  if(action==='return'){
   assert.equal(result.frames,1,'An older camera should have been evicted');
   assert.deepEqual(result.hash,hashes.at(-3));
  }else{
   assert(result.frames>0);
   assert.notDeepEqual(result.hash,hashes.at(-2));
  }
 }
 await page.evaluate(()=>{resetStats();schedule()});
 assert.equal((await report('repeat same view')).frames,0);
 assert.deepEqual(errors,[]);
 await page.close();return hashes.slice(0,6);
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const before=process.argv[2]&&await trial(browser,process.argv[2]);
  const after=await trial(browser,current);
  if(before)assert.deepEqual(after,before,'Changed final pixels');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
