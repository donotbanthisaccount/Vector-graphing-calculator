// Compare time to the first visible navigation frame and to a settled zoom.
// Pass the previous standalone HTML as an optional baseline.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {vectors,original}=require('./fixtures/component.cjs');
const current=path.join(__dirname,'../../index.html');
async function trial(browser,file){
 const page=await browser.newPage({viewport:{width:1270,height:640}});
 try{
  const body=fs.readFileSync(file,'utf8');
  await page.route('http://localhost:4321/',route=>route.fulfill({contentType:'text/html',body}));
  await page.goto('http://localhost:4321/');
  const idle=()=>page.waitForFunction(()=>!drawPending&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing&&!zoomMotion);
  const results={};
  await idle();
  for(const dimension of ['2d','3d']){
   const [x,y]=await page.evaluate(([dimension,texts])=>{
    mode=dimension;constants=[];span=6;quality=42;pan={x:3,y:0,z:0};scale=1;
    expressions=texts.map((text,i)=>({text,id:i+1,show:true,color:'#66cbff',extend3d:false}));
    rebuildDefinitions();draw(true);
    if(!vgNavigation.worker){
     vgStartNavigation();
     vgNavigation.worker.addEventListener('message',({data})=>{
      if(data.frame)window.firstFrame??=performance.now()-window.started;
     });
    }
    const r=canvas.getBoundingClientRect();
    return [r.left+r.width*.55,r.top+r.height*.61];
   },[dimension,[...vectors,original]]);
   await idle();
   await page.mouse.move(x,y);
   await page.keyboard.down('x');await page.mouse.down();
   const start=()=>page.evaluate(()=>{window.firstFrame=null;window.started=performance.now()});
   await start();
   for(let i=1;i<=12;i++)await page.mouse.move(x+i*5,y);
   await page.waitForFunction(()=>vgNavigation.failed||(!drawPending&&!vgNavigation.busy&&vgNavigation.frames.has(vgNavigation.key)));
   const panMs=await page.evaluate(()=>window.firstFrame);
   await page.mouse.up();await page.keyboard.up('x');await idle();
   await start();await page.mouse.wheel(0,140);
   await page.waitForFunction(()=>scale<1);
   await idle();
   const zoomMs=await page.evaluate(()=>performance.now()-window.started);
   assert(panMs>0&&await page.evaluate(()=>!vgNavigation.failed&&!previousGraphErrors.size));
   results[dimension+' first pan (ms)']=panMs;
   results[dimension+' settled zoom (ms)']=zoomMs;
  }
  return results;
 }finally{await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const files=process.argv[2]?[process.argv[2],current]:[current];
  const runs=files.map(()=>[]);
  for(let i=0;i<3;i++){
   const order=Array.from(files.keys());
   for(const j of i%2?order.reverse():order)runs[j].push(await trial(browser,files[j]));
  }
  console.log('Median of three runs in Chromium',browser.version());
  console.table(runs.map((rows,i)=>Object.fromEntries([['file',path.basename(files[i])],
   ...Object.keys(rows[0]).map(key=>[key,Math.round(rows.map(r=>r[key]).sort((a,b)=>a-b)[1])])])));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
