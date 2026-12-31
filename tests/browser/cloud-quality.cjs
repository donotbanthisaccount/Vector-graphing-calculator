// Run with Playwright and Chromium. Observe real texture uploads in the view worker.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {vectors}=require('./fixtures/component.cjs');
const integral=String.raw`f(x,y,z)=z\int_{x}^{y}e^{t^{2}}dt`;
const plain='f(x,y,z)=sin(x+t)cos(y)exp(-z^2/9)';
const html=fs.readFileSync(path.resolve(__dirname,'../../index.html'),'utf8')
 .replace('const vgCloudGrids=new Map();','let gridCalls=0,gridIntegrals=0;const vgCloudGrids=new Map();')
 .replace('return bounded(field,p,Infinity);','gridCalls++;return bounded(field,p,Infinity);')
 .replace('item.values[id]=bounded(item.a,p,Infinity);','gridIntegrals++;item.values[id]=bounded(item.a,p,Infinity);')
 .replace('function vgUploadGrid(grid){','function vgUploadGrid(grid){self.uploads=(self.uploads||0)+1;')
 .replace('self.postMessage({frame,scene,key,generation,settled:finished',`self.postMessage({gridCounts:[gridCalls,gridIntegrals],gridInfo:{uploads:self.uploads||0,
 sizes:[...vgCloudGrids.values()].map(g=>g.n),pending:[...vgCloudGrids.values()].some(g=>!!g.pending)},frame,scene,key,generation,settled:finished`);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1080,height:720}}),errors=[];
  page.setDefaultTimeout(120000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://localhost:4321/',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('http://localhost:4321/');
  const idle=()=>page.waitForFunction(()=>!drawPending&&!zoomMotion&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing);
  await idle();
  await page.evaluate(texts=>{
   constants=[];mode='3d';pan={x:0,y:0,z:0};span=3;scale=1;yaw=-1;pitch=.22;
   expressions=texts.map((text,i)=>({text,id:i+1,show:true,extrema:false,color:i?'#ffb968':'#72d8bb'}));
   rebuildDefinitions();renderRows();vgReleaseViewWorker();
   const start=vgStartNavigation;
   window.progress=[];window.cancellations=0;
   vgStartNavigation=()=>{
    start();vgNavigation.worker.addEventListener('message',({data})=>{
     if(data.progress)progress.push(data.progress);
     if(data.cancelled)cancellations++;
     if(data.gridInfo){window.info=data.gridInfo;window.counts=data.gridCounts;}
    });
   };
   window.digest=async()=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',ctx.getImageData(0,0,CW,CH).data)));
   CW=128;CH=112;dpr=1;canvas.width=CW;canvas.height=CH;schedule();
  },[vectors[0],integral]);
  const result=async(label,n,uploads)=>{
   await idle();
   const out=await page.evaluate(async()=>({status:vgNavigation.status,hash:await digest(),info,counts,errors:[...previousGraphErrors],
     hidden:$('renderStatus').hidden,failed:vgNavigation.failed,setting:projectSnapshot().cloudQuality}));
   assert(!out.failed&&out.hidden);assert.deepEqual(out.errors,[]);
   assert.deepEqual(out.info,{uploads,sizes:n?[n]:[],pending:false},label);
   if(n)assert.equal(out.status,'WebGL 2 volume · '+n+'³ grid');
   console.log(label,out.status,'uploads',out.info.uploads);
   return out;
  };
  const change=async fn=>{await page.evaluate(fn);await page.evaluate(()=>schedule());};
  const auto=await result('integral in Auto',128,1);
  assert.equal(auto.setting,'auto');
  await change(()=>{yaw+=.51});
  const orbit=await result('rotation',128,1);assert.notDeepEqual(auto.hash,orbit.hash);
  assert.deepEqual(auto.counts,[128**3,128**2]);assert.deepEqual(orbit.counts,auto.counts);
  await change(()=>{pan.x+=.6});
  const panned=await result('pan',128,2);
  assert.deepEqual(panned.counts,[128**3+13*128**2,128**2+13*128]);
  await change(()=>{pan.z-=.2});
  const shifted=await result('z pan',128,3);
  assert.equal(shifted.counts[1],panned.counts[1],'Z motion repeated XY quadrature');
  await change(()=>{scale=1.24});
  const zoom=await result('zoom in',128,4);
  await change(()=>{scale=1});
  const back=await result('zoom out',128,5);
  assert.deepEqual(back.hash,shifted.hash);
  assert.deepEqual(back.counts,zoom.counts,'return repeated field calculations');
  await change(()=>{scale=1.24;vgReleaseViewWorker()});
  assert.deepEqual((await result('cold zoom',128,1)).hash,zoom.hash);
  await change(()=>{scale=1;pan.x=pan.z=0;yaw=-1});
  assert.deepEqual((await result('original box',128,2)).hash,auto.hash);
  await page.click('#graphSettings');
  const pick=async value=>{
   await page.selectOption('#cloudQuality',value);
   assert(await page.evaluate(v=>validateProject({format:'VectorGraph project',version:1,workspace:projectSnapshot()}).cloudQuality===v,value));
  };
  await pick('128');assert.deepEqual((await result('manual grid',128,1)).hash,auto.hash);
  await pick('256');
  await page.waitForFunction(()=>!$('renderStatus').hidden&&/16,777,216 samples/.test($('renderValue').textContent));
  await change(()=>{yaw+=.12});
  await result('retargeted 256³',256,1);
  assert(await page.evaluate(()=>cancellations>0&&progress.some(q=>q.total===256**3&&q.done>0)));
  await change(()=>{yaw=-1});
  assert.notDeepEqual((await result('warm 256³',256,1)).hash,auto.hash);
  await pick('direct');assert.equal((await result('manual direct',0,0)).status,'CPU volume fallback');
  await change(()=>{expressions[1].text='f(x,y,z)=sin(x+t)cos(y)exp(-z^2/9)';rebuildDefinitions()});
  const direct=await result('direct shader',0,0);
  await pick('auto');assert.deepEqual((await result('shader in Auto',0,0)).hash,direct.hash);
  await pick('128');const grid=await result('forced shader grid',128,1);
  assert.notDeepEqual(grid.hash,direct.hash);
  await change(()=>{frameTime=.85});
  assert.notDeepEqual((await result('time edit',128,2)).hash,grid.hash);
  await change(()=>{expressions[1].text='f(x,y,z)=sin(x+z)*cos(y)';rebuildDefinitions()});
  await result('formula edit',128,3);
  // Deletion releases the old frame synchronously. The background edit
  // renderer then caches a new frame for the remaining curve at the same view.
  assert(await page.evaluate(()=>{
   const old=vgNavigation.worker,frame=vgNavigation.frames.get(vgNavigation.key);
   vgDeleteRows(false,new Set([2]));
   return vgNavigation.worker!==old&&frame?.width===0&&!vgNavigation.frames.size&&!vgCloudGrids.size;
  }),'Deleting the cloud retained its worker, frame or samples');
  await idle();
  assert.deepEqual(await page.evaluate(()=>[
   vgNavigation.frames.size,vgCloudGrids.size,JSON.parse(vgNavigation.scene).expressions.map(e=>e.id)
  ]),[1,0,[1]],'Only the remaining curve should be cached');
  assert(await page.evaluate(()=>JSON.parse(localStorage.getItem('vectorgraph-v1')).cloudQuality==='128'));
  await page.reload();await idle();
  assert.equal(await page.inputValue('#cloudQuality'),'128');
  // Two independent grids keep their own CPU samples, with the ordinary
  // sampled-region, surface and stroke units left intact.
  await page.evaluate(({plain,integral})=>{
   CW=144;CH=126;canvas.width=CW;canvas.height=CH;dpr=1;
   expressions=[plain,integral.replace('f(','g('),'z=x+y','F(x,y)=<-y,x>'].map((text,i)=>({text,id:i+1,show:true,extrema:false,color:'#77bbee'}));
   rebuildDefinitions();renderModes.depth='gpu';draw(true);
  },{plain,integral});
  const multi=await page.evaluate(()=>[gpuStatus,vgCloudGrids.size,!!gpuGeometry.fog,previousGraphErrors.size]);
  assert.deepEqual(multi,['WebGL 2 volume · 128³ grid',2,true,0]);
  await page.evaluate(()=>{vgGridSupported=()=>false;expressions=expressions.slice(0,1);rebuildDefinitions();draw(true)});
  assert.deepEqual(await page.evaluate(()=>[gpuStatus,vgCloudGrids.size]),['WebGL 2 volume · Direct fallback',0]);
  assert.deepEqual(errors,[]);
  console.log('Project persistence, deletion, multiple clouds, GPU depth and unsupported grid fallback passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
