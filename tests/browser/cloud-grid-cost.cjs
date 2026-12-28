// Usage: node tests/browser/cloud-grid-cost.cjs [previous-grid-build.html]
// Interleave builds and report the first camera response separately from completion.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{vectors}=require('./fixtures/component.cjs');
const texts=[vectors[0],String.raw`f(x,y,z)=z\int_{x}^{y}e^{t^{2}}dt`];
const n=Number(process.env.SIZE||128),trials=Number(process.env.TRIALS||3);
const current=path.resolve(__dirname,'../../index.html');
const builds=process.argv[2]?[['old',path.resolve(process.argv[2])],['new',current]]:[['new',current]];
const steps=[
 ['home',0,0,0,1,1,-76],['orbit',0,0,0,1,1,-41],['panX',1,0,0,1,1,-41],['panZ',1,0,-.66,1,1,-41],
 ['panXYZ',.35,.65,.4,1,1,-41],['zoomX',.35,.65,.4,1,2,-41],['outX',.35,.65,.4,1,1,-41],
 ['zoom2',.35,.65,.4,2,1,-41],['back',.35,.65,.4,1,1,-41],
 ['zoomWheel',.35,.65,.4,Math.exp(.12),1,-41],['zoomOut',.35,.65,.4,.8,1,-41],['return',0,0,0,1,1,-76]
];
const results=[];
async function run(browser,trial,tag,file){
 const page=await browser.newPage({viewport:{width:1130,height:620}}),errors=[];
 page.setDefaultTimeout(180000);
 page.on('pageerror',e=>errors.push(e.message));
 const html=fs.readFileSync(file,'utf8')
  .replace('const vgCloudGrids=new Map();','let calls=0,integrals=0;const vgCloudGrids=new Map();')
  .replace('return bounded(field,p,Infinity);','calls++;return bounded(field,p,Infinity);')
  .replace('item.values[id]=bounded(item.a,p,Infinity);','integrals++;item.values[id]=bounded(item.a,p,Infinity);')
  .replace('self.postMessage({frame,scene,key,generation,settled:finished',`self.postMessage({stats:{
   calls,integrals,total:[...vgCloudGrids.values()][0]?.cpu?.total||${n**3},
   older:typeof vgGridHistory==='undefined'?0:vgGridHistory.size,
   bytes:typeof vgGridHistory==='undefined'?0:[...vgGridHistory.keys()].reduce((sum,g)=>sum+g.bytes,0)
  },frame,scene,key,generation,settled:finished`);
 await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',body:html}));
 await page.goto('http://localhost:4321/');
 await page.evaluate(()=>document.fonts.ready);
 const idle=()=>page.waitForFunction(()=>!drawPending&&!implicitJobs.current&&!vgNavigation.busy&&!vgNavigation.finishing);
 await idle();
 await page.evaluate(({texts,n})=>{
  cloudQuality=String(n);mode='3d';constants=[];span=7;scale=1;pan={x:0,y:0,z:0};yaw=-76*Math.PI/180;pitch=5*Math.PI/180;
  expressions=texts.map((text,i)=>({text,id:i+1,show:true,color:i?'#ffb968':'#72d8bb'}));
  rebuildDefinitions();renderRows();vgReleaseViewWorker();
  CW=380;CH=350;dpr=1;canvas.width=CW;canvas.height=CH;renderModes.depth='cpu';vgStartNavigation();
  vgNavigation.worker.addEventListener('message',({data})=>{
   if(data.preview&&!window.first)window.first=performance.now()-window.start;
   if(data.frame){window.ms=performance.now()-window.start;window.stats=data.stats;}
  });
 },{texts,n});
 let previous={calls:0,integrals:0};
 for(const step of steps){
  await page.evaluate(([,x,y,z,s,a,ang])=>{
   yaw=ang*Math.PI/180;pan={x,y,z};scale=s;axisZoom.x=a;
   window.start=performance.now();window.first=window.stats=null;schedule();
  },step);
  await idle();
  const out=await page.evaluate(()=>({ms:Math.round(window.ms),first:Math.round(window.first||window.ms),
   stats:window.stats,status:vgNavigation.status,err:[...previousGraphErrors]}));
  assert.equal(out.status,'WebGL 2 volume · '+n+'³ grid');assert.deepEqual(out.err,[]);
  const {calls,integrals,total,older,bytes}=out.stats;
  const row={tag,step:step[0],first:out.first,ms:out.ms,calls:calls-previous.calls,integrals:integrals-previous.integrals,total,older,bytes};
  if(tag==='new'){
   assert(older<=5&&bytes<=80*1024*1024);
   if(['orbit','outX','back'].includes(row.step))assert.equal(row.calls,0,row.step);
   if(row.step==='panZ')assert.equal(row.integrals,0);
   if(row.step==='panX')assert(row.calls<total/10);
  }
  if(!trial&&process.env.SNAPSHOTS){
   const png=await page.evaluate(()=>canvas.toDataURL());
   fs.writeFileSync(path.join(process.env.SNAPSHOTS,tag+n+'-'+row.step+'.png'),Buffer.from(png.split(',')[1],'base64'));
  }
  results.push(row);previous=out.stats;
 }
 assert.deepEqual(errors,[]);await page.close();
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  for(let t=0;t<trials;t++)for(const [tag,file] of (t%2?builds.slice().reverse():builds))await run(browser,t,tag,file);
  console.log('build view first_ms complete_ms field_calls integral_calls grid_samples older_grids older_bytes');
  for(const [step] of steps)for(const [tag] of builds){
   const rows=results.filter(r=>r.step===step&&r.tag===tag);
   console.log(tag,step,...['first','ms','calls','integrals','total','older','bytes'].map(key=>
    rows.map(row=>row[key]).sort((a,b)=>a-b)[Math.floor(rows.length/2)]));
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
