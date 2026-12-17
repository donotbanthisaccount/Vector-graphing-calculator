// Run with Playwright and Chromium. Set CHROMIUM_PATH to use a system binary.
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
  await page.waitForFunction(()=>!drawPending);
  for(const surface of ['y=2sin(x)','z=(x^2-y^2)/9','x^2+y^2+z^2=16']){
   await page.evaluate(text=>{
    constants=[];pan={x:-1,y:1,z:0};scale=1;span=6;yaw=.55;pitch=.27;mode='3d';
    expressions=[{text:'F(x,y)=<-y,x>',color:'#0000ff',show:true,id:1},
     {text,color:'#00ff00',show:true,id:2},
     {text:'f(x,y,z)=sin(x)cos(y)exp(-z^2/9)',positiveColor:'#ff0000',negativeColor:'#ff0000',show:true,id:3}];
    rebuildDefinitions();draw();
   },surface);
   await page.waitForFunction(()=>!implicitJobs.current&&!drawPending);
   for(const renderer of ['gpu','cpu','canvas'])for(const moving of [true,false]){
    await page.evaluate(({renderer,moving})=>{
     renderModes.volume=renderer==='gpu'?'gpu':'cpu';
     renderModes.vectors=renderModes.surfaces=renderer==='canvas'?'cpu':'gpu';
     drag=moving?{button:2}:null;
     pan.x=-1;
     draw();
     if(moving){pan.x=-.6;draw();}
    },{renderer,moving});
    await page.waitForFunction(()=>!implicitJobs.current&&!drawPending);
    const result=await page.evaluate(()=>{
     const capture=visible=>{
      expressions[0].show=visible;draw();
      if(previousGraphErrors.size||gpuGeometry.failed)throw Error('Failed to render test scene');
      return ctx.getImageData(0,0,canvas.width,canvas.height).data;
     };
     // A blue arrow can only reduce the green surface's contribution.
     const base=capture(false),arrows=capture(true);
     let halo=0,blue=0,overlap=0,green=0;
     for(let i=0;i<base.length;i+=4){
      if(arrows[i+2]>base[i+2]+30)blue++;
      if(base[i+1]<=base[i]+10||base[i+1]<=base[i+2]+10)continue;
      green++;
      if(arrows[i+1]>base[i+1]+10)halo++;
      if(arrows[i+2]>base[i+2]+30)overlap++;
     }
     return {halo,blue,overlap,green,status:gpuStatus};
    });
    console.log(surface,renderer,moving?'drag':'settled',JSON.stringify(result));
    assert.match(result.status,renderer==='gpu'?/WebGL 2 volume/:/CPU volume/);
    assert.equal(result.halo,0,'Adding arrows exposed green surface pixels through the fog');
    assert(result.blue>200&&result.overlap>10&&result.green>500);
   }
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
