// Pass an earlier standalone HTML file to benchmark both builds with identical input.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{vectors}=require('./fixtures/component.cjs');
const field=String.raw`f(x,y)=\operatorname{comp}_{\vec{r}(x)}{\vec{r}(y)}`;
const current=path.resolve(__dirname,'../../index.html');
async function run(browser,file){
 const page=await browser.newPage({viewport:{width:1577,height:978}});
 page.setDefaultTimeout(120000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const body=fs.readFileSync(file,'utf8');
 await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',body}));
 await page.goto('http://localhost:4321/');
 const idle=()=>page.waitForFunction(()=>!drawPending&&!vgNavigation.busy&&!vgNavigation.finishing&&!implicitJobs.current&&!zoomMotion);
 await idle();await page.evaluate(()=>document.fonts.ready);
 const coords=await page.evaluate(texts=>{
  mode='2d';constants=[];span=6;scale=.103;pan={x:10,y:5,z:0};
  expressions=texts.map((text,i)=>({text,id:i+1,show:!!i,color:i?'#ffb968':'#72d8bb'}));
  rebuildDefinitions();renderRows();vgReleaseViewWorker();
  CW=1078;CH=978;dpr=1;canvas.width=CW;canvas.height=CH;
  window.main=0;window.responses=[];
  const drawOld=draw,show=vgPresentFrame;
  draw=(...args)=>{main++;return drawOld(...args)};
  vgPresentFrame=(...args)=>{show(...args);responses.push(Math.round(performance.now()-window.started))};
  window.started=performance.now();schedule();
  const r=canvas.getBoundingClientRect();return [r.left+560,r.top+350];
 },[vectors[1],field]);
 const check=async()=>{
  await idle();
  return page.evaluate(async()=>{
   const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
   return {hash,view:[pan.x,pan.y,scale],markers:vgExtremaHits.map(h=>h.point),legend:$('cloudlegend')?.textContent};
  });
 };
 const start=()=>page.evaluate(()=>{responses.length=0;window.started=performance.now()});
 const end=()=>page.evaluate(()=>({first:responses[0],complete:responses.at(-1),frames:responses.length}));
 const home=await check();
 assert(home.markers.length>0);
 const [x,y]=coords;await page.mouse.move(x,y);await page.keyboard.down('x');await page.mouse.down();
 await start();
 for(let i=1;i<=8;i++)await page.mouse.move(x+i*5,y);
 await page.waitForFunction(()=>responses.length&&!drawPending&&!vgNavigation.busy&&vgNavigation.frames.has(vgNavigation.key));
 const held=await end();
 await start();await page.mouse.up();await page.keyboard.up('x');
 const panned=await check(),release=await end();
 assert.notEqual(home.view[0],panned.view[0]);assert.equal(home.view[1],panned.view[1]);
 await start();await page.mouse.wheel(0,135);await page.waitForFunction(()=>scale<.103);
 const zoomed=await check(),zoom=await end();
 const info=await page.evaluate(()=>({main,status:vgNavigation.status,failed:vgNavigation.failed||implicitJobs.failed,errors:[...previousGraphErrors]}));
 assert.equal(info.main,0);assert(!info.failed);assert.deepEqual(info.errors,[]);assert.deepEqual(errors,[]);
 console.log(path.basename(file),info.status,JSON.stringify({held,release,zoom}));
 await page.close();
 return [home,panned,zoomed];
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  for(let i=0;i<Number(process.env.TRIALS||1);i++){
   const reference=process.argv[2]&&await run(browser,path.resolve(process.argv[2]));
   const updated=await run(browser,current);
   if(reference)assert.deepEqual(updated,reference,'view, pixels, extrema or legend changed');
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
