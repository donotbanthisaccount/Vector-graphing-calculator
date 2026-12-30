// Count refreshes that actually receive a new camera on both sides of the
// navigation-worker change. An idle rAF loop alone can report a false 60 FPS.
const {firefox}=require('playwright'),{pathToFileURL}=require('node:url');
const path=require('node:path'),assert=require('node:assert/strict');
const current=path.resolve(__dirname,'../../index.html');
async function measure(browser,file){
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 page.setDefaultTimeout(90000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>localStorage.setItem('vectorgraph-v1',JSON.stringify({mode:'3d',expressions:[],constants:[]})));
 await page.goto(pathToFileURL(file).href);
 const idle=()=>page.waitForFunction(()=>!drawPending&&!zoomMotion&&!implicitJobs.current&&
   (typeof vgNavigation==='undefined'||!vgNavigation.busy&&!vgNavigation.finishing));
 await idle();await page.evaluate(()=>document.fonts.ready);
 await page.evaluate(()=>{
  window.counts={draws:0,bitmaps:0};
  const render=draw;
  draw=(...args)=>{const result=render(...args);counts.draws++;return result};
  if(typeof vgNavigation==='undefined')return;
  const present=vgPresentFrame;
  vgPresentFrame=(...args)=>{present(...args);counts.bitmaps++};
 });
 const hashes=[];
 const hash=async()=>page.evaluate(async()=>{
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pixels)));
 });
 for(const text of ['default','','x']){
  await page.evaluate(text=>{
   if(typeof vgReleaseViewWorker==='function')vgReleaseViewWorker();
   mode='3d';constants=[];scale=1;pan={x:0,y:0,z:0};yaw=.6;pitch=.58;
   if(text==='default'){
    localStorage.removeItem('vectorgraph-v1');initial();
    if(expressions.map(e=>+e.show).join('')!=='11010')throw Error('Default scene has changed');
    yaw=-44*Math.PI/180;pitch=42*Math.PI/180;
   }else expressions=text?[{id:1,text,show:true,color:'#ee88ff'}]:[];
   rebuildDefinitions();renderRows();schedule();
  },text);
  await idle();hashes.push(await hash());
  const hud=await page.evaluate(()=>$('hud').textContent);
  if(process.env.WEBGL)assert.match(hud,/GPU geometry/);
  console.log(path.basename(file),text||'empty',hud);
  const rect=await page.locator('#graph').boundingBox();
  const x=Math.round(rect.x+130),y=Math.round(rect.y+240);
  for(const action of ['orbit','pan','zoom']){
   await page.mouse.move(x,y);
   const button=action==='orbit'?'left':'right';
   if(action!=='zoom'){
    await page.mouse.down({button});
    await page.mouse.move(x+1,y);
    await idle();
   }
   const result=await page.evaluate(async ({action,x,y,steps})=>{
    const tick=()=>new Promise(requestAnimationFrame);
    const start=await tick();
    counts.draws=counts.bitmaps=0;
    let updates=0,now=start,last=start,gap=0,shown=0;
    for(let i=0;i<steps;i++){
     if(action==='zoom')canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:-4,cancelable:true}));
     else canvas.dispatchEvent(new PointerEvent('pointermove',{
      clientX:x+2*(i+1),clientY:y,buttons:action==='pan'?2:1
     }));
     now=await tick();
     const frames=counts.bitmaps+counts.draws;
     if(frames!==shown){updates++;gap=Math.max(gap,now-last);last=now;shown=frames;}
    }
    return {fps:+(1000*updates/(now-start)).toFixed(1),gap:Math.round(Math.max(gap,now-last)),...counts};
   },{action,x,y,steps:Number(process.env.STEPS||45)});
   console.log(action,result);
   await idle();
   assert(await page.evaluate(()=>(typeof vgNavigation==='undefined'||!vgNavigation.failed)&&!previousGraphErrors.size));
   assert(result.fps>0,'No new frames');
   if(file===current)assert(result.draws>0&&!result.bitmaps,'Firefox sent '+(text||'empty')+' '+action+' through the worker');
   // The worker can display a different intermediate tile while held.
   // All released cameras must match the reference, including the default scene.
   if(text!=='default'||action==='zoom')hashes.push(await hash());
   if(action!=='zoom'){
    await page.mouse.up({button});await idle();hashes.push(await hash());
   }
  }
 }
 if(file===current){
  await page.evaluate(()=>{
   const row=expressions[0];
   // The decision must follow current visibility, dimensions and math.
   for(const [text,want] of [['y=2x+1',true],['z=x+y',true],['x^2',true],['y=sin(x)',true],
    ['F(x,y)=<-y,x>',true],['f(x,y,z)=x+y+z',false],['x^2+y^2+z^2=16',false],
    [String.raw`r(t)=<\int_0^t e^{u^2}du,t,1>`,false],[String.raw`y=\int_0^x e^{t^2}dt`,false]]){
    row.text=text;rebuildDefinitions();
    if(vgDirectCamera()!==want)throw Error('Unexpected camera path for '+text);
   }
   row.show=false;
   if(!vgDirectCamera())throw Error('A hidden graph forced worker navigation');
   mode='2d';
   if(vgDirectCamera())throw Error('Changed 2D navigation');
   mode='3d';row.show=true;
   row.text='z=x^2+y^2';rebuildDefinitions();renderRows();schedule();
  });
  await idle();
  await page.evaluate(()=>{counts.draws=counts.bitmaps=0;drag={button:0,moved:true};yaw+=.1;schedule()});
  await idle();
  assert(await page.evaluate(()=>counts.bitmaps>0&&!counts.draws&&!vgNavigation.failed),'Sampled surface missed worker');
  await page.evaluate(()=>{drag=null;schedule()});await idle();
  assert(await page.evaluate(()=>!previousGraphErrors.size&&!vgNavigation.failed),'Sampled surface failed on release');
  const rect=await page.locator('#graph').boundingBox();
  await page.evaluate(()=>{expressions=[];pan={x:0,y:0,z:0};rebuildDefinitions();renderRows();schedule()});
  await idle();
  await page.mouse.move(rect.x+150,rect.y+200);
  await page.keyboard.down('x');await page.mouse.down();
  await page.evaluate(()=>{counts.draws=counts.bitmaps=0});
  await page.mouse.move(rect.x+190,rect.y+210);await idle();
  assert(await page.evaluate(()=>counts.draws>0&&!counts.bitmaps&&pan.x!==0),'Constrained pan missed direct drawing');
  await page.mouse.up();await page.keyboard.up('x');await idle();
 }
 assert.deepEqual(errors,[]);await page.close();return hashes;
}
(async()=>{
 const browser=await firefox.launch(process.env.WEBGL?{
  headless:false,firefoxUserPrefs:{'webgl.force-enabled':true,'gfx.webrender.all':true}
 }:{});
 try{
  const files=[...process.argv.slice(2).map(file=>path.resolve(file)),current];
  let reference;
  for(let i=0;i<Number(process.env.TRIALS||1);i++){
   for(const file of files){
    const hashes=await measure(browser,file);
    if(reference)assert.deepEqual(hashes,reference,'changed Firefox pixels');
    reference=hashes;
   }
   files.reverse();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
