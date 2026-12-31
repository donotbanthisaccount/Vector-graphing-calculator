// Run with Playwright and Chromium. Set CHROMIUM_PATH for a system browser.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:950,height:450}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.text().includes('Background renderer unavailable'))errors.push(m.text())});
  let html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
  // Fail if the first worker orbit secretly samples the mathematical
  // definitions again instead of accepting the settled geometry.
  for(const name of ['vgCurveIntervals','vgSurfaceGrid','vectorArrows']){
   const at=html.indexOf('function '+name+'(');
   assert(at>0);
   const start=html.indexOf('{',at)+1;
   html=html.slice(0,start)+"if(vgOffscreen)throw Error('Rebuilt "+name+" during orbit');"+html.slice(start);
  }
  await page.route('http://localhost:4321/',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('http://localhost:4321/');
  const ready=()=>page.waitForFunction(()=>vgNavigation.failed||(!drawPending&&!vgNavigation.busy&&vgNavigation.frames.has(vgNavigation.key)));
  for(const [dimension,text,grid='box',surfaceGrid] of [
   ['2d','x^2+y^2=9'],['3d','R(u,v)=<v cos u,v sin u,.2u>'],
   ['3d','R(u,v)=<v cos u,v sin u,.2u>','box','parametric'],['3d','r(t)=<3cos(t),3sin(t),t/2>'],
   ['3d','F(x,y)=<-y,x>','world'],['3d','F(x,y)=<-y,x>'],['3d','f(x,y,z)=sin(x)cos(y)exp(-z^2/9)'],['2d','f(x,y)=sin(x)cos(y)']
  ]){
   await page.evaluate(([dimension,text,grid,surfaceGrid])=>{
    mode=dimension;drag=null;pan={x:0,y:0,z:0};scale=1;span=6;yaw=.4;pitch=.3;
    fieldGridMode=grid;constants=[];expressions=[{text,surfaceGrid,color:'#66cbff',id:1,show:true}];
    rebuildDefinitions();draw();
    drag={button:mode==='3d'?0:2};
    if(mode==='3d')yaw+=.1;
    else if(text==='x^2+y^2=9'){
     draw(true);pan.x+=.001;
     if(!vgWarmContours())throw Error('Missed warm contour fast path');
     vgContourTiles.entries.clear();vgContourTiles.bytes=0;
     if(vgWarmContours())throw Error('Cold contours need background sampling');
    }else pan.x+=.2;
    schedule();
   },[dimension,text,grid,surfaceGrid]);
   await ready();
   assert.deepEqual(errors,[]);
   const result=await page.evaluate(()=>{
    if(vgNavigation.failed)throw Error('Unexpected fallback');
    const pixels=()=>ctx.getImageData(0,0,canvas.width,canvas.height).data;
    const worker=pixels();
    const reused=vgQueueView()&&!vgNavigation.busy;
    draw(true);
    const reference=pixels();
    let difference=0,visible=0;
    for(let i=0;i<worker.length;i+=4){
     if(worker[i+2]>100)visible++;
     if(Math.abs(reference[i+2]-worker[i+2])>10)difference++;
    }
    return {reused,difference,visible,errors:previousGraphErrors.size};
   });
   console.log(text,surfaceGrid||grid,result);
   assert(result.reused&&result.visible>100&&!result.errors);
   assert(result.difference<result.visible*.03);
  }
  await page.evaluate(()=>{
   for(let i=1;i<=12;i++){pan.x=i/10;vgQueueView()}
  });
  await ready();
  assert(await page.evaluate(()=>JSON.parse(vgNavigation.key).pan.x===1.2&&vgNavigation.frames.size<=6));
  await page.evaluate(()=>{pan.x=2;vgQueueView();drag=null;pan.x=0;draw();window.settled=canvas.toDataURL()});
  await page.waitForFunction(()=>!vgNavigation.busy);
  assert(await page.evaluate(()=>canvas.toDataURL()===window.settled),'late frame replaced settled view');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
