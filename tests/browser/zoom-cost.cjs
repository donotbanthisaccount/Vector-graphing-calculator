// Compare clipping a settled mesh with sampling a new one. Timings are
// informational and intentionally exclude the cost of rasterizing the faces.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1050,height:560}});
  const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
  await page.route('http://localhost:4321/',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('http://localhost:4321/');
  await page.waitForFunction(()=>!drawPending);
  console.table(await page.evaluate(()=>{
   const median=values=>Math.round(values.sort((a,b)=>a-b)[Math.floor(values.length/2)]*100)/100;
   const results=[];
   const costly='z='+Array.from({length:60},(_,i)=>'sin(x*'+(i+1)+'/60+y)/20').join('+');
   for(const [name,text] of [['paraboloid','z=x^2+y^2'],['wave','z=sin(x)+cos(y)'],['60 terms',costly],['plane','z=x+y']]){
    const entry={text,color:'#66cbff',id:1,show:true};
    expressions=[entry];constants=[];mode='3d';quality=64;scale=1;span=6;
    pan={x:0,y:0,z:0};drag=null;zoomMotion=null;
    rebuildDefinitions();surfaceMeshCache.clear();surfaceMesh(entry,'surface',true,true);
    if(name!=='plane'&&!vgNavigationTiles.has(entry))throw Error('No navigation cache');
    for(const factor of [1.25,2,8]){
     scale=factor;zoomMotion={};
     const measurements=[[],[]],faces=[];
     // Alternate trial order and discard two warm-up pairs. Clear exact
     // view hits each time while retaining the original 1× world mesh.
     for(let j=0;j<13;j++)for(const trial of [j%2,1-j%2]){
      surfaceMeshCache.clear();
      const start=performance.now();
      const mesh=surfaceMesh(entry,'surface',true,trial===0);
      if(j>1)measurements[trial].push(performance.now()-start);
      faces[trial]=mesh.polygons.length;
     }
     results.push({name,factor,reuseMs:median(measurements[0]),rebuildMs:median(measurements[1]),
      reusedFaces:faces[0],rebuiltFaces:faces[1]});
    }
   }
   return results;
  }));
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
