// Check the actual CPU fallback in the view worker. Hold one pan after a
// single row so that a second pan must combine partial and completed data.
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const {vectors}=require('./fixtures/component.cjs');
const field=String.raw`f(x,y)=\operatorname{comp}_{\vec{r}(x)}{\vec{r}(y)}`;
const body=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8')
 .replace('const vgHeatmaps=new Map()', 'let calls=0,operands=0;const vgHeatmaps=new Map()')
 .replace('const v=vgVectorOperand(vector,p);','operands++;const v=vgVectorOperand(vector,p);')
 .replace('val=sample(col,row);','calls++;val=sample(col,row);')
 .replace('if(vgOffscreen&&performance.now()>=deadline)break;', 'if(vgOffscreen&&(grid.x===1.5?i>=384:performance.now()>=deadline))break;')
 .replace('previewHud,progress:report?', 'previewHud,inProgress:{calls,operands},progress:report?')
 .replace('if(interrupted){needsPreview=true;',`if(pan.x===1.5)while(!interrupted)await new Promise(r=>setTimeout(r,5));
     if(interrupted){needsPreview=true;`)
 .replace('self.postMessage({frame,scene,key,generation,settled:finished',`self.postMessage({counts:{
    calls,operands,grids:vgHeatmaps.size,bytes:[...vgHeatmaps.values()].reduce((s,g)=>s+g.bytes,0),
    pending:vgHeatmapPending.size},frame,scene,key,generation,settled:finished`);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage(),errors=[];
  page.setDefaultTimeout(60000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://localhost:4321/',r=>r.fulfill({body,contentType:'text/html'}));
  await page.goto('http://localhost:4321/');
  const idle=()=>page.waitForFunction(()=>!drawPending&&!vgNavigation.busy&&!vgNavigation.finishing&&!implicitJobs.current);
  await idle();
  await page.evaluate(texts=>{
   mode='2d';constants=[];span=5;scale=1;pan={x:0,y:0,z:0};axesOn=axisNumbersOn=gridLinesOn=false;
   expressions=texts.map((text,i)=>({text,id:1+i,show:!!i,color:'#ffb968',extrema:false}));
   rebuildDefinitions();renderRows();vgReleaseViewWorker();
   CW=384;CH=320;dpr=1;canvas.width=CW;canvas.height=CH;
   window.pixels=()=>ctx.getImageData(0,0,CW,CH).data;
   window.cancelled=0;window.preview=null;
   vgStartNavigation();
   vgNavigation.worker.addEventListener('message',({data})=>{
    if(data.counts)window.counts=data.counts;
    if(data.cancelled)cancelled++;
    if(data.preview&&pan.x===1.5){
     const image=pixels();let same=0;
     for(let y=0;y<CH;y++)for(let x=0;x<CW-48;x++){
      const i=(y*CW+x)*4;
      if([0,1,2,3].every(k=>image[i+k]===home[i+48*4+k]))same++;
     }
     const strip=new Set();
     for(let y=0;y<CH;y++)for(let x=CW-46;x<CW;x++){
      const i=(y*CW+x)*4;strip.add(image.slice(i,i+4).join(','));
     }
     window.preview={same,strip:strip.size,done:data.progress.done,counts:data.inProgress};
    }
   });
   schedule();
  },[vectors[1],field]);
  let prior={calls:0,operands:0};
  const view=async(label,change)=>{
   if(change){await page.evaluate(change);await page.evaluate(()=>schedule());}
   await idle();
   const out=await page.evaluate(async()=>({counts,hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pixels()))),
    ok:!vgNavigation.failed&&!previousGraphErrors.size&&$('renderStatus').hidden}));
   const {calls,operands,grids,bytes,pending}=out.counts;
   assert(out.ok&&pending===0&&grids<=6&&bytes<=32*1024*1024,label);
   const result={calls:calls-prior.calls,operands:operands-prior.operands,hash:out.hash,grids};
   prior=out.counts;
   console.log(label,result.calls,'field calls',result.operands,'operand calls',grids,'grids');
   return result;
  };
  const size=384*320,home=await view('original');
  assert.equal(home.calls,size);assert.equal(home.operands,384+320);
  await page.evaluate(()=>{window.home=pixels();drag={button:2,moved:true};pan.x=1.5;schedule()});
  await page.waitForFunction(()=>window.preview);
  const shown=await page.evaluate(()=>preview);
  assert.deepEqual(shown,{same:(384-48)*320,strip:1,done:384,counts:{calls:size+48,operands:384+320+48}});
  prior=shown.counts;
  const interrupted=await view('retarget',()=>{drag=null;pan.x=2});
  assert.equal(interrupted.calls,64*320-48);assert.equal(interrupted.operands,16);
  assert(await page.evaluate(()=>cancelled>0));
  const mid=await view('overlap of previous views',()=>pan.x=1);
  assert.equal(mid.calls,0);
  const back=await view('return',()=>pan.x=0);
  assert.equal(back.calls,0);assert.deepEqual(back.hash,home.hash);
  const zoom=await view('zoom',()=>scale=3);
  assert(zoom.calls>0&&zoom.calls<size);
  const unzoom=await view('reverse zoom',()=>scale=1);
  assert.equal(unzoom.calls,0);assert.deepEqual(unzoom.hash,home.hash);
  const fractional=await view('fractional pan',()=>pan.x=1/128);
  assert.equal(fractional.calls,size);assert.equal(fractional.operands,384);
  const edited=await view('edit definition',()=>{expressions[0].text='r(t)=<t,2t,3>';rebuildDefinitions()});
  assert.equal(edited.calls,size);assert.equal(edited.grids,1);assert.notDeepEqual(edited.hash,fractional.hash);
  for(let i=1;i<=8;i++){
   await page.evaluate(i=>{pan.x=i*15;schedule()},i);
   await view('distant '+i);
  }
  const evicted=await view('evicted',()=>pan.x=1/128);
  assert.equal(evicted.calls,size);assert.deepEqual(evicted.hash,edited.hash);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
