// Optional argument: the previous standalone HTML. Time a real X drag and
// wheel zoom, separating foreground stalls from background completion time.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {vectors,surface}=require('./fixtures/component.cjs');
const current=path.join(__dirname,'../../index.html');
async function trial(browser,file,dim){
 const page=await browser.newPage({viewport:{width:1270,height:640}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  const body=fs.readFileSync(file,'utf8');
  await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',body}));
  await page.goto('http://localhost:4321/');
  const idle=()=>page.waitForFunction(()=>!drawPending&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing&&!zoomMotion);
  await idle();
  const [x,y]=await page.evaluate(([texts,dim])=>{
   mode=dim;constants=[];span=8;quality=42;scale=1;pan={x:0,y:0,z:0};
   expressions=texts.map((text,id)=>({text,id:id+1,show:true,color:['#72d8bb','#66cbff','#e4d27c'][id]}));
   rebuildDefinitions();
   window.foreground=[];window.frames=[];
   const render=draw;
   draw=(...args)=>{
    const t=performance.now();render(...args);foreground.push(performance.now()-t);
   };
   vgStartNavigation();
   vgNavigation.worker.addEventListener('message',({data})=>{
    if(data.frame)frames.push({ms:Math.round(performance.now()-window.started),partial:data.partial,settled:!!data.settled});
   });
   const r=canvas.getBoundingClientRect();
   schedule();
   return [r.left+r.width*.55,r.top+r.height*.61];
  },[[...vectors,surface],dim]);
  await idle();
  const start=()=>page.evaluate(()=>{frames.length=0;window.started=performance.now()});
  const elapsed=()=>page.evaluate(()=>Math.round(performance.now()-started));
  await page.mouse.move(x,y);await page.keyboard.down('x');await page.mouse.down();
  await start();
  for(let i=1;i<=8;i++)await page.mouse.move(x+i*5,y);
  await page.waitForFunction(()=>vgNavigation.failed||(!drawPending&&!vgNavigation.busy&&vgNavigation.frames.has(vgNavigation.key)));
  const pan=await page.evaluate(()=>frames);
  assert(pan.length);
  await start();await page.mouse.up();await page.keyboard.up('x');await idle();
  const releaseMs=await elapsed();
  const release=await page.evaluate(()=>frames);
  await start();await page.mouse.wheel(0,135);
  await page.waitForFunction(()=>scale<1);await idle();
  const zoomMs=await elapsed();
  const mainMs=await page.evaluate(()=>Math.round(Math.max(0,...foreground)));
  console.log(path.basename(file),dim,{firstPanMs:pan[0].ms,releaseMs,zoomMs,longestPageDrawMs:mainMs});
  assert(await page.evaluate(()=>!vgNavigation.failed&&!implicitJobs.failed&&!previousGraphErrors.size));
  if(file===current){
   assert.equal(mainMs,0,'graph rendering blocked the page');
   if(dim==='3d')assert(pan.some(f=>f.partial),'no frame with exposed tiles pending');
   assert(release.some(f=>f.settled&&f.partial)&&!release.at(-1).partial,'extrema did not finish asynchronously');
   // Interrupt the next extrema search as soon as the layer is visible.
   // Returning to the previous camera must restore its own geometry and hits.
   await page.evaluate(()=>{
    const prior=pan.x;
    window.interrupted=false;
    function retarget({data}){
     if(!data.settled||!data.partial)return;
     vgNavigation.worker.removeEventListener('message',retarget);
     window.interrupted=true;
     pan.x=prior;schedule();
    }
    vgNavigation.worker.addEventListener('message',retarget);
    pan.x+=1.13;schedule();
   });
   await idle();
   assert(await page.evaluate(()=>interrupted&&!vgNavigation.failed&&!foreground.length));
   const comparison=await page.evaluate(()=>{
    const pixels=()=>ctx.getImageData(0,0,canvas.width,canvas.height).data;
    const before=pixels(),markers=JSON.stringify(vgExtremaHits.map(h=>h.point));
    const clickable=vgExtremaHits.some(h=>vgExtremumAt(...h.p)?.entry===expressions[2]);
    draw(true);
    const after=pixels();
    return {clickable,markers:markers===JSON.stringify(vgExtremaHits.map(h=>h.point)),pixels:before.every((v,i)=>v===after[i])};
   });
   assert.deepEqual(comparison,{clickable:true,markers:true,pixels:true});
  }
  assert.deepEqual(errors,[]);
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  if(process.argv[2])await trial(browser,process.argv[2],'3d');
  for(const dim of ['3d','2d'])await trial(browser,current,dim);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
