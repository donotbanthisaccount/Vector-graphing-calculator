// Optional argument: a prior standalone HTML build to use as the reference.
// A cold render at the exact target view must match the settled image after
// navigation. Hash raw RGBA bytes, including every antialiased edge.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const current=path.join(__dirname,'../../index.html');
const field='F(x,y)=<-y,x>',helix='r(t)=<3cos(t),3sin(t),t/2>';
const fog='f(x,y,z)=sin(x)cos(y)exp(-z^2/9)';
const {vectors,original,corrected}=require('./fixtures/component.cjs');
const integral=String.raw`y=2\int_{0}^{x}\sin^{2}(t)dt`;
const scenes=[
 ['component2d',[...vectors,original]],['component3d',[...vectors,original]],
 ['component2d-x',[...vectors,corrected]],['component3d-x',[...vectors,corrected]],
 ['projection',['A(t)=<sin(t)+cos(2t)+sin(3t)/4,cos(t)+sin(2t)+cos(3t)/3,sin(t/2)+cos(t/3)>',
  'B(t)=<cos(t)+sin(2t)/2,sin(t)+cos(2t)/3,2+cos(t/2)+sin(3t)/4>','P(t)=proj(B(t),A(t))']],
 ['projected field',[field,'G(x,y)=<x+y,x-y>','H(x,y)=proj(F(x,y),G(x,y))']],
 ['integral',[integral]],['integral2d',[integral]],
 ['helix',[helix]],['saddle',['z=(x^2-y^2)/9']],['sphere',['x^2+y^2+z^2=16']],
 ['parametric',['R(u,v)=<v cos u,v sin u,.2u>']],
 ['world',[field]],['box',[field]],['heatmap',['f(x,y)=sin(x)cos(y)']],
 ['contour',['x^2+y^2=9']],['mixed',[field,'y=2sin(x)',helix,fog]],
 ['cpu',[field,'y=2sin(x)',helix,fog]]
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const pages=[];
  for(const file of [process.argv[2]||current,current]){
   const page=await browser.newPage({viewport:{width:1050,height:560}});
   const body=fs.readFileSync(file,'utf8');
   await page.route('http://localhost:4321/',route=>route.fulfill({contentType:'text/html',body}));
   await page.goto('http://localhost:4321/');
   await page.waitForFunction(()=>!drawPending&&!implicitJobs.current);
   pages.push(page);
  }
  for(const [name,texts] of scenes){
   const hashes=[];
   for(const [i,page] of pages.entries()){
    await page.evaluate(({name,texts,moving})=>{
     drag=null;zoomMotion=null;constants=[];mode=['heatmap','contour','integral2d','component2d','component2d-x'].includes(name)?'2d':'3d';
     fieldGridMode=name==='world'?'world':'box';renderModes.volume=name==='cpu'?'cpu':'gpu';
     expressions=texts.map((text,id)=>({text,id:id+1,show:true,color:['#66cbff','#72d8bb','#fa83a9','#ff8888'][id]}));
     rebuildDefinitions();
     window.targetView=()=>{yaw=1.14;pitch=.37;scale=1.7;pan={x:1,y:-.3,z:.6}};
     if(moving){yaw=.2;pitch=.1;scale=1;pan={x:0,y:0,z:0}}else targetView();
     draw(true);
    },{name,texts,moving:!!i});
    const settled=()=>page.waitForFunction(()=>!drawPending&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing&&!vgContourTiles.pending.size);
    await settled();
    if(i){
     await page.evaluate(()=>{drag={button:2};targetView();schedule()});
     await page.waitForFunction(()=>!drawPending&&!vgNavigation.busy&&(!vgNavigation.active||vgNavigation.frames.has(vgNavigation.key)));
     await page.evaluate(()=>{if(vgNavigation.failed)throw Error('Worker failed');drag=null;schedule()});
     await settled();
    }
    hashes.push(await page.evaluate(async()=>{
     if(previousGraphErrors.size||gpuGeometry.failed)throw Error('Scene failed to render');
     const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
     return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
    }));
   }
   assert.deepEqual(hashes[1],hashes[0],name+' changed after navigation');
   console.log(name,'identical RGBA');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
