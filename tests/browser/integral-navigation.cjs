// Count distinct cameras that reached the canvas at display refreshes, not
// completed sampling jobs or requestAnimationFrame callbacks on an idle page.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const current=path.resolve(__dirname,'../../index.html');
const texts=[
 String.raw`f(x,y)=\operatorname{comp}_{\vec{r}(x)}{\vec{r}(y)}`,
 String.raw`\vec{r}(t)=\left\langle 3\int_{0}^{t}e^{u^{2}}du,3\sin(t),t/2\right\rangle`,
 'f(x,y,z)=sin(x)cos(y)exp(-z^2/9)'
];
async function run(browser,file){
 const page=await browser.newPage({viewport:{width:1593,height:970}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const body=fs.readFileSync(file,'utf8');
 await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',body}));
 await page.goto('http://localhost:4321/');
 const idle=()=>page.waitForFunction(()=>!drawPending&&!vgNavigation.busy&&!vgNavigation.finishing&&!implicitJobs.current&&!zoomMotion);
 await idle();await page.evaluate(()=>document.fonts.ready);
 const [x,y]=await page.evaluate(texts=>{
  mode='2d';constants=[];span=6;scale=.412;pan={x:3.1,y:-.6,z:0};
  expressions=texts.map((text,i)=>({text,id:i+1,show:i!==2,color:['#ae8bfc','#ff789c','#ffb968'][i]}));
  rebuildDefinitions();renderRows();vgReleaseViewWorker();
  CW=1078;CH=970;dpr=1;canvas.width=CW;canvas.height=CH;
  window.main=0;window.lastCamera=null;window.reports=[];window.visible=[];window.previews=[];
  const render=draw,show=vgPresentFrame;
  draw=(...args)=>{main++;return render(...args)};
  vgStartNavigation();
  const worker=vgNavigation.worker,receive=worker.onmessage;
  let displaying;
  worker.onmessage=e=>{
   displaying=e.data.key;
   if(e.data.progress)reports.push(e.data.progress);
   if(e.data.preview&&e.data.sampling)previews.push(e.data.progress.done);
   receive(e);displaying=null;
  };
  vgPresentFrame=(...args)=>{show(...args);lastCamera=displaying||vgNavigation.key};
  new MutationObserver(()=>{
   if(!$('renderStatus').hidden)visible.push($('renderValue').textContent);
  }).observe($('renderStatus'),{attributes:true,childList:true,subtree:true});
  schedule();
  const r=canvas.getBoundingClientRect();return [r.left+560,r.top+350];
 },texts);
 const check=async()=>{
  await idle();
  return page.evaluate(async()=>{
   if(main||vgNavigation.failed||implicitJobs.failed||previousGraphErrors.size||!$('renderStatus').hidden)throw Error('Failed to settle in the worker');
   const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
   return {hash,view:[pan.x,pan.y,scale],markers:vgExtremaHits.map(h=>h.point),legend:$('cloudlegend').textContent};
  });
 };
 const views=[await check()];
 assert.match(await page.evaluate(()=>vgNavigation.status),/CPU heatmap/);
 for(const gesture of ['pan','zoom']){
  await page.mouse.move(x,y);
  if(file===current&&gesture==='pan')assert.match(await page.locator('#hud').textContent(),/CPU heatmap/);
  await page.evaluate(()=>previews.length=0);
  if(gesture==='pan')await page.mouse.down();
  const frames=await page.evaluate(([x,y,gesture])=>new Promise(resolve=>{
   let start,last,prev=lastCamera,i=0,updates=0;
   const gaps=[];
   function step(t){
    if(!i)start=last=t;
    if(prev!==lastCamera){gaps.push(t-last);last=t;prev=lastCamera;updates++;}
    if(i===90){
     gaps.push(t-last);
     window.endGesture=performance.now();
     return resolve({fps:+(1000*updates/(t-start)).toFixed(1),maxGapMs:Math.round(Math.max(...gaps)),updates});
    }
    if(gesture==='pan')canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:x+2*(i+1),clientY:y+i+1,buttons:1}));
    else if(i%3===0)canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:i<45?-12:15,cancelable:true}));
    i++;requestAnimationFrame(step);
   }
   requestAnimationFrame(step);
  }),[x,y,gesture]);
  if(gesture==='pan')await page.mouse.up();
  await idle();
  const settleMs=await page.evaluate(()=>Math.round(performance.now()-endGesture));
  console.log(path.basename(file),gesture,{...frames,settleMs});
  assert(frames.updates>0);
  // The previous worker waited for a whole 24 ms slice before drawing
  // overlap. Test the new work bound independently of machine speed.
  if(file===current)assert(await page.evaluate(()=>previews.some(n=>n<=8)),'no early camera preview');
  views.push(await check());
 }
 if(!process.env.ONLY_2D){
  await page.evaluate(()=>{mode='3d';reports.length=visible.length=0;schedule()});
  views.push(await check());
  const progress=await page.evaluate(()=>({reports,visible,status:vgNavigation.status}));
  console.log(path.basename(file),'3D',progress);
  if(file===current){
   assert.match(progress.status,/CPU surface sampling/);
   assert(progress.reports.some(({done,total,unit})=>unit==='passes'&&done===3&&total===4));
   assert(progress.reports.every(({done,total})=>done>=0&&done<total));
   // Hold delivery of one completed frame so the HUD timer is tested
   // even on a GPU that finishes the entire render in under 100 ms.
   await page.evaluate(()=>{
    const worker=vgNavigation.worker,receive=worker.onmessage;
    window.held=[];
    worker.onmessage=e=>{if(held.length||e.data.frame)held.push(e);else receive(e)};
    window.releaseFrame=()=>{
     worker.onmessage=receive;
     for(const e of held)receive(e);
    };
    yaw+=.2;schedule();
   });
   await page.waitForFunction(()=>held.length&&!$('renderStatus').hidden);
   assert.match(await page.locator('#renderStatus').innerText(),/Render: [0-9,]+\/[0-9,]+/);
   await page.evaluate(()=>releaseFrame());await check();
  }
 }
 assert.deepEqual(errors,[]);
 await page.close();
 return views;
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  for(let i=0;i<Number(process.env.TRIALS||1);i++){
   const prior=process.argv[2]&&await run(browser,path.resolve(process.argv[2]));
   const result=await run(browser,current);
   if(prior)assert.deepEqual(result,prior,'settled pixels, camera, markers or legend changed');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
