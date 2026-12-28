// Exercise the scheduled renderer with real axis keys, pointer and wheel events.
// Hold only the sampler replies, leaving the view worker free to show overlap.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {vectors,original,corrected}=require('./fixtures/component.cjs');
const vectorGraphs=[original,corrected,'y=dot(r(x),<1,0,0>)','y=|r(x)|'];
const integral=String.raw`y=2\int_{0}^{x}\sin^{2}(t)dt`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1050,height:560}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',m=>{if(m.type()==='warning'&&m.text().includes('Background renderer'))console.error(m.text())});
  const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8')
   .replace('function vgQuadrature(f,a,b){','function vgQuadrature(f,a,b){globalThis.integrals=(globalThis.integrals||0)+1;')
   .replace('const previewCanvas=vgCanvas();',`const previewCanvas=vgCanvas();
    self.addEventListener('message',event=>{
     if(event.data.release){
      event.stopImmediatePropagation();self.hold=false;self.resume?.();
     }
    });`)
   .replace('const current=implicitJobs.current;',`if(vgOffscreen&&implicitJobs.current?.sampling?.plans?.size&&["line2","line3","func2"].includes(implicitJobs.current.tile)){
     const point=mesh.find(Boolean);
     if(point){
      const [x,y]=point;
      if(y!==evaluate(implicitJobs.current.ast,vgCoords(x,0,0,x)))throw Error('Incorrect tile value');
      self.sampled=true;
     }
    }
    if(vgOffscreen&&self.hold){self.resume=()=>implicitJobs.worker.onmessage({data:mesh});return;}
    const current=implicitJobs.current;`)
   .replace('vgWorkerView=key;',`if(seeds){self.hold=true;self.resume=null;self.sampled=false;}self.integrals=0;self.count=0;vgWorkerView=key;`)
   .replace('return polygons;\n}\nconst implicitJobs',`if(vgOffscreen)self.count=polygons.length;
    return polygons;
   }
   const implicitJobs`)
   .replace('status:gpuStatus,partial:', 'status:self.count,integrals:self.integrals,sampled:self.sampled,partial:');
  await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',body:html}));
  await page.goto('http://localhost:4321/');
  const idle=()=>page.waitForFunction(()=>!drawPending&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing);
  await idle();
  await page.evaluate(()=>{
   vgStartNavigation();
   window.framesShown=[];
   vgNavigation.worker.addEventListener('message',({data})=>{
    if(data.frame)framesShown.push([data.partial,data.status,data.key,data.integrals,data.sampled]);
   });
  });
  for(const [dimension,text] of [
    ...vectorGraphs.flatMap(text=>[['2d',text],['3d',text]]),
    ['3d',integral],['2d',integral],['3d','y=2sin(x)'],['2d','y=2sin(x)'],
    ['3d',integral.replace('y=','z=y+')],['3d','z=sin(x)+cos(y)'],['3d','f(x,y)=sin(x)cos(y)'],['3d','x^2+y^2+z^2=49']]){
   for(const zoom of [false,true]){
    console.log(dimension,text,zoom?'wheel':'drag');
    const usesVectors=vectorGraphs.includes(text);
    await page.evaluate(([dimension,texts])=>{
     mode=dimension;span=6;pan={x:0,y:0,z:0};scale=1;yaw=.1;pitch=.3;quality=32;
     Object.assign(axisZoom,{x:1,y:.5,z:1});
     expressions=texts.map((text,i)=>({text,id:i+1,show:true,color:'#66cbff'}));constants=[];rebuildDefinitions();
     vgNavigation.sentSeed=null;vgForgetFrames();framesShown.length=0;draw(true);
    },[dimension,usesVectors?[...vectors,text]:[text]]);
    await idle();
    assert(await page.evaluate(()=>vgNavigationTiles.has(expressions.at(-1))));
    const [x,y]=await page.evaluate(()=>{const r=canvas.getBoundingClientRect();return [r.left+r.width*.55,r.top+r.height*.61]});
    await page.mouse.move(x,y);
    if(!zoom)await page.keyboard.down('x');
    if(zoom)await page.mouse.wheel(0,135);
    else{await page.mouse.down();await page.mouse.move(x+(usesVectors&&dimension==='2d'?-29:29),y)}
    await page.waitForFunction(()=>vgNavigation.failed||(!zoomMotion&&!drawPending&&!vgNavigation.busy&&framesShown.some(([partial,count,key])=>partial&&count>0&&key===vgNavigation.key)),null,{timeout:10000})
     .catch(async e=>{console.log(await page.evaluate(()=>[framesShown,pan,drag,vgNavigation.finishing,previousGraphErrors.size]));throw e});
    assert(await page.evaluate(()=>!vgNavigation.failed&&vgNavigation.active&&vgNavigation.status>0));
    await page.evaluate(()=>vgNavigation.worker.postMessage({release:true}));
    await page.waitForFunction(()=>framesShown.some(([partial,count,key])=>!partial&&count>0&&key===vgNavigation.key));
    if(usesVectors){
     // A pan to the right must get real points from the nested worker.
     // The view worker itself should have no need to resample the entire curve.
     const frames=await page.evaluate(()=>framesShown);
     assert(frames[0][3]<50,'Repeated quadrature on the first frame: '+frames[0][3]);
     assert(frames.some(f=>f[4]),'No valid samples in the revealed strip');
    }
    if(!zoom)await page.mouse.up();
    await page.keyboard.up('x');
    await idle();
    assert(await page.evaluate(()=>!previousGraphErrors.size&&!vgNavigation.failed&&!vgNavigation.active));
   }
   if(text===original||text===corrected){
    // Only Y changes. No new X strip will be requested, even when every
    // sample was outside the vertical bounds of the settled viewport.
    await page.evaluate(()=>{
     pan.y=30;vgNavigation.sentSeed=null;vgForgetFrames();framesShown.length=0;
     draw(true);drag={button:2};pan.y=.75;schedule();
    });
    await page.waitForFunction(()=>framesShown.length||vgNavigation.failed);
    assert(await page.evaluate(()=>!vgNavigation.failed&&framesShown[0][1]>10),'Missing curve after vertical pan');
    await page.evaluate(()=>{drag=null;schedule()});
    await idle();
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
