// Run with Playwright and Chromium. Set CHROMIUM_PATH to use a system binary.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const grid=process.env.VG_CLOUD_GRID;
if(grid)assert(['128','256'].includes(grid));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1050,height:560}});
  if(grid)page.setDefaultTimeout(120000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{if(msg.text().includes('CPU depth fallback'))errors.push(msg.text())});
  const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8')
   .replace('packVolumeDepth(depth,geo,strokes);',`if(renderModes.depth==='gpu')throw Error('Unexpected CPU depth');
    packVolumeDepth(depth,geo,strokes);`);
  await page.route('http://localhost:4321/',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('http://localhost:4321/');
  await page.waitForFunction(()=>!drawPending);
  if(grid)await page.evaluate(n=>cloudQuality=n,grid);
  const renderers=grid?['gpu','gpu-depth']:['gpu','gpu-depth','cpu','canvas'];
  for(const surface of ['y=2sin(x)','z=(x^2-y^2)/9','x^2+y^2+z^2=16']){
   await page.evaluate(text=>{
    constants=[];pan={x:-1,y:1,z:0};scale=1;span=6;yaw=.55;pitch=.27;mode='3d';
    expressions=[{text:'F(x,y)=<-y,x>',color:'#0000ff',show:true,id:1},
     {text,color:'#00ff00',show:true,id:2},
     {text:'f(x,y,z)=sin(x)cos(y)exp(-z^2/9)',positiveColor:'#ff0000',negativeColor:'#ff0000',show:true,id:3}];
    rebuildDefinitions();draw();
   },surface);
   await page.waitForFunction(()=>!implicitJobs.current&&!drawPending);
   for(const renderer of renderers)for(const pass of ['worker','drag','settled']){
    const moving=pass!=='settled';
    await page.evaluate(({renderer,moving})=>{
     renderModes.volume=renderer.startsWith('gpu')?'gpu':'cpu';
     renderModes.depth=renderer==='gpu-depth'?'gpu':'cpu';
     renderModes.vectors=renderModes.surfaces=renderer==='canvas'?'cpu':'gpu';
     drag=moving?{button:2}:null;
     pan.x=-1;
     draw();
     if(moving){pan.x=-.6;draw();}
    },{renderer,moving});
    await page.waitForFunction(()=>!implicitJobs.current&&!drawPending);
    for(const visible of [false,true]){
     await page.evaluate(({visible,pass})=>{
      expressions[0].show=visible;
      if(pass==='worker')schedule();else draw();
     },{visible,pass});
     if(pass==='worker')await page.waitForFunction(()=>vgNavigation.failed||(!drawPending&&!vgNavigation.busy&&vgNavigation.frames.has(vgNavigation.key)));
     await page.evaluate(visible=>{
      if(previousGraphErrors.size||gpuGeometry.failed||vgNavigation.failed)throw Error('Failed to render test scene');
      window[visible?'withArrows':'withoutArrows']=ctx.getImageData(0,0,canvas.width,canvas.height).data;
     },visible);
    }
    const result=await page.evaluate(pass=>{
     // A blue arrow can only reduce the green surface's contribution.
     const base=window.withoutArrows,arrows=window.withArrows;
     let halo=0,blue=0,overlap=0,green=0;
     for(let i=0;i<base.length;i+=4){
      if(arrows[i+2]>base[i+2]+30)blue++;
      if(base[i+1]<=base[i]+10||base[i+1]<=base[i+2]+10)continue;
      green++;
      if(arrows[i+1]>base[i+1]+10)halo++;
      if(arrows[i+2]>base[i+2]+30)overlap++;
     }
     return {halo,blue,overlap,green,status:pass==='worker'?vgNavigation.status:gpuStatus};
    },pass);
    console.log(surface,renderer,pass,JSON.stringify(result));
    assert.match(result.status,renderer.startsWith('gpu')?/WebGL 2 volume/:/CPU volume/);
    if(grid)assert.equal(result.status,'WebGL 2 volume · '+grid+'³ grid');
    assert.equal(result.halo,0,'Adding arrows exposed green surface pixels through the fog');
    assert(result.blue>200&&result.overlap>10&&result.green>500);
   }
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
