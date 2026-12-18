// Hold worker replies until after a second pan to reproduce slow expressions.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1050,height:560}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
  await page.route('http://localhost:4321/',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('http://localhost:4321/');
  await page.waitForFunction(()=>!drawPending&&!implicitJobs.current);
  const arrows=await page.evaluate(()=>{
   mode='3d';pan={x:0,y:0,z:0};scale=1;span=6;quality=42;constants=[];
   fieldGridMode='box';fieldOrbitMode='cached';
   const field={text:'F(x,y)=<-y,x>',id:1,show:true,color:'#0000ff'};
   expressions=[field];rebuildDefinitions();
   const get=()=>vgSceneArrows(field,true,true,true);
   const first=get();yaw+=.3;
   const orbit=get();pan.x=1;
   const moved=get(),fresh=vectorArrows(field,true,true,true);
   return [first.length,first===orbit,first!==moved,JSON.stringify(moved)===JSON.stringify(fresh),
    moved.every(([p])=>!first.some(([q])=>p.every((v,i)=>v===q[i])))];
  });
  assert(arrows[0]>10);assert.deepEqual(arrows.slice(1),[true,true,true,true]);
  console.log('Box-aligned field changed on pan and retained all',arrows[0],'arrows on orbit');
  for(const text of ['z=sin(x)+cos(y)','y=2sin(x)','x^2+y^2+z^2=49']){
   await page.evaluate(text=>{
    drag=null;pan.x=0;
    expressions=[{text,id:1,color:'#00ff00',show:true}];rebuildDefinitions();draw();
   },text);
   await page.waitForFunction(()=>!implicitJobs.current&&!drawPending);
   const before=await page.evaluate(()=>{
    if(!implicitJobs.worker)startImplicitWorker();
    const worker=implicitJobs.worker,receive=worker.onmessage;
    worker.onmessage=event=>{window.releaseTile=()=>{worker.onmessage=receive;receive(event);delete window.releaseTile;};};
    const e=expressions[0],mesh=()=>surfaceMesh(e,resolvedKind(e),true,true);
    const previous=mesh();
    window.extent=()=>Math.max(...mesh().polygons.map(({p})=>Math.max(...p.map(v=>v[0]))));
    const edge=bounds('x')[1];
    drag={button:2};pan.x=.3;draw();pan.x=.7;draw();
    const current=mesh();
    return [edge,extent(),current.polygons.length,previous.polygons.length,gpuGeometry.canvas.width,canvas.width];
   });
   await page.waitForFunction(()=>!!window.releaseTile,null,{timeout:5000});
   assert.equal(before[0],before[1]);assert(before[2]>0&&before[3]>0);assert.equal(before[4],before[5]);
   await page.evaluate(()=>releaseTile());
   await page.waitForFunction(()=>!implicitJobs.current&&!drawPending);
   const after=await page.evaluate(()=>[extent(),bounds('x')[1],!!drag,implicitJobs.failed,previousGraphErrors.size]);
   assert(Math.abs(after[0]-after[1])<1e-6);
   assert.deepEqual(after.slice(2),[true,false,0]);
   console.log(text,'visible x limit before and after worker',before[1],after[0]);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
