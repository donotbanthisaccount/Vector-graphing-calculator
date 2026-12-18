// Exercise the scheduled renderer with real axis keys, pointer and wheel events.
// Hold only the sampler replies, leaving the view worker free to show overlap.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const integral=String.raw`y=2\int_{0}^{x}\sin^{2}(t)dt`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1050,height:560}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',m=>{if(m.type()==='warning'&&m.text().includes('Background renderer'))console.error(m.text())});
  const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8')
   .replace('let lastScene=null;',`let lastScene=null;
    self.addEventListener('message',event=>{
     if(event.data.release){
      event.stopImmediatePropagation();self.hold=false;self.resume?.();
     }
    });`)
   .replace('const current=implicitJobs.current;',`if(vgOffscreen&&self.hold){self.resume=()=>implicitJobs.worker.onmessage({data:mesh});return;}
    const current=implicitJobs.current;`)
   .replace('vgWorkerView=key;',`if(seeds){self.hold=true;self.resume=null;}vgWorkerView=key;`)
   .replace('return polygons;\n}\nconst implicitJobs',`if(vgOffscreen)self.count=polygons.length;
    return polygons;
   }
   const implicitJobs`)
   .replace('status:gpuStatus,partial:', 'status:self.count,partial:');
  await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',body:html}));
  await page.goto('http://localhost:4321/');
  const idle=()=>page.waitForFunction(()=>!drawPending&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing);
  await idle();
  await page.evaluate(()=>{
   vgStartNavigation();
   window.framesShown=[];
   vgNavigation.worker.addEventListener('message',({data})=>{
    if(data.frame)framesShown.push([data.partial,data.status,data.key]);
   });
  });
  for(const [dimension,text] of [['3d',integral],['2d',integral],['3d','y=2sin(x)'],['2d','y=2sin(x)'],
    ['3d',integral.replace('y=','z=y+')],['3d','z=sin(x)+cos(y)'],['3d','f(x,y)=sin(x)cos(y)'],['3d','x^2+y^2+z^2=49']]){
   for(const zoom of [false,true]){
    console.log(dimension,text,zoom?'wheel':'drag');
    await page.evaluate(([dimension,text])=>{
     mode=dimension;span=6;pan={x:0,y:0,z:0};scale=1;yaw=.1;pitch=.3;quality=32;
     Object.assign(axisZoom,{x:1,y:.5,z:1});
     expressions=[{text,id:1,show:true,color:'#66cbff'}];constants=[];rebuildDefinitions();
     vgNavigation.sentSeed=null;vgForgetFrames();framesShown.length=0;draw(true);
    },[dimension,text]);
    await idle();
    assert(await page.evaluate(()=>vgNavigationTiles.has(expressions[0])));
    const [x,y]=await page.evaluate(()=>{const r=canvas.getBoundingClientRect();return [r.left+r.width*.55,r.top+r.height*.61]});
    await page.mouse.move(x,y);
    if(!zoom)await page.keyboard.down('x');
    if(zoom)await page.mouse.wheel(0,135);
    else{await page.mouse.down();await page.mouse.move(x+29,y)}
    await page.waitForFunction(()=>vgNavigation.failed||(!zoomMotion&&!drawPending&&!vgNavigation.busy&&framesShown.some(([partial,count,key])=>partial&&count>0&&key===vgNavigation.key)),null,{timeout:10000})
     .catch(async e=>{console.log(await page.evaluate(()=>[framesShown,pan,drag,vgNavigation.finishing,previousGraphErrors.size]));throw e});
    assert(await page.evaluate(()=>!vgNavigation.failed&&vgNavigation.active&&vgNavigation.status>0));
    await page.evaluate(()=>vgNavigation.worker.postMessage({release:true}));
    await page.waitForFunction(()=>framesShown.some(([partial,count,key])=>!partial&&count>0&&key===vgNavigation.key));
    if(!zoom)await page.mouse.up();
    await page.keyboard.up('x');
    await idle();
    assert(await page.evaluate(()=>!previousGraphErrors.size&&!vgNavigation.failed&&!vgNavigation.active));
   }
  }
  // Contour cells run in the view worker itself. Move far enough to
  // cross a tile boundary and check both the partial and refined frames.
  for(const zoom of [false,true]){
   console.log('2d implicit',zoom?'wheel':'drag');
   await page.evaluate(()=>{
    mode='2d';axisZoom.x=axisZoom.y=1;scale=1;pan={x:0,y:0,z:0};
    expressions=[{text:'x^2+y^2=9',id:1,show:true,color:'#66cbff'}];
    vgContourTiles.entries.clear();vgContourTiles.bytes=0;vgContourTiles.levels.clear();
    vgNavigation.sentSeed=null;vgForgetFrames();framesShown.length=0;rebuildDefinitions();draw(true);
   });
   await idle();
   if(zoom)await page.mouse.wheel(0,410);
   else{await page.mouse.down();await page.mouse.move(610,290)}
   await page.waitForFunction(()=>framesShown.some(([partial])=>partial)&&framesShown.some(([partial])=>!partial)&&!zoomMotion,null,{timeout:10000});
   if(!zoom)await page.mouse.up();
   await idle();
   assert(await page.evaluate(()=>!previousGraphErrors.size&&!vgNavigation.failed&&!vgNavigation.active));
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
