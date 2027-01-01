// Pass an earlier index.html to time the same surface before and after the change.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const current=path.resolve(__dirname,'../../index.html');
const surface=String.raw`\vec{r}(u,v)=u\hat{i}\cos v+v\hat{j}\sin u+\sqrt{v}\hat{k}`;

async function open(browser,file,track=false){
 const page=await browser.newPage({viewport:{width:1030,height:550}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 let html=fs.readFileSync(file,'utf8');
 const work=[];
 if(track){
  page.on('console',m=>{if(m.text().startsWith('Grid work:'))work.push(m.text())});
  html=html.replace('const values=vgSurfaceGrid(', "console.log('Grid work: sample');const values=vgSurfaceGrid(")
   .replace('this.surfaceBuffers.set(mesh,buffer);',"console.log('Grid work: upload');this.surfaceBuffers.set(mesh,buffer);");
 }
 await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',body:html}));
 await page.addInitScript(()=>{
  if(!localStorage.getItem('vectorgraph-v1'))localStorage.setItem('vectorgraph-v1',JSON.stringify({mode:'3d',expressions:[],constants:[]}));
 });
 await page.goto('http://localhost:4321/');
 await idle(page);
 await page.evaluate(()=>document.fonts.ready);
 assert.deepEqual(errors,[]);
 return {page,errors,work};
}
const idle=page=>page.waitForFunction(()=>!drawPending&&!vgNavigation.busy&&!vgNavigation.finishing&&!implicitJobs.current);

async function check(browser){
 const {page,errors,work}=await open(browser,current,true);
 await page.evaluate(text=>{
  expressions=[text,'1+2','(1,2,3)','r(t)=<t,t,t>','F(x,y)=<-y,x>','V(u,v,w)=<u,v,w>'].map((text,i)=>({text,id:i+1,color:'#e7d17a',show:i===0}));
  span=2;yaw=0;pitch=.087;rebuildDefinitions();renderRows();schedule();
 },surface);
 await idle(page);
 const row=page.locator('#expressions .expr').first();
 const buttons=row.locator('.vg-surface-grid button');
 assert.equal(await page.locator('.vg-surface-grid').count(),1);
 assert.equal(await buttons.count(),2);
 const wavy=buttons.first(),cartesian=buttons.last();
 assert.match(await wavy.getAttribute('aria-label'),/^Parametric grid/);
 assert.match(await cartesian.getAttribute('aria-label'),/^Cartesian grid/);
 const directions=await cartesian.locator('path').evaluate(path=>{
  // Measure inside each stroke to skip the jumps between subpaths.
  const point=t=>path.getPointAtLength(t*path.getTotalLength()/4);
  return [0,1,2,3].map(i=>{
   const a=point(i+.2),b=point(i+.8);
   return Math.abs(a.x-b.x)<.001?'vertical':Math.abs(a.y-b.y)<.001?'horizontal':'slanted';
  });
 });
 assert.deepEqual(directions.sort(),['horizontal','horizontal','vertical','vertical']);
 const answers=page.locator('#expressions .expr').nth(1).locator('.row-actions .vg-answer-toggle:visible');
 assert.equal(await answers.count(),3);
 const pressed=()=>buttons.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-pressed')));
 assert.deepEqual(await pressed(),['true','false'],'New surfaces should start with parameter curves');
 const checkLayout=async()=>{
  const heights=await answers.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height));
  const [a,b]=await buttons.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
  const [math,del]=await row.evaluate(el=>['.math-area','.row-actions .iconbtn'].map(sel=>el.querySelector(sel).getBoundingClientRect().toJSON()));
  assert(a.bottom<=b.top&&a.left===b.left&&a.left>=math.right&&Math.max(a.right,b.right)<=del.left,
   'Grid buttons should stack between the formula and delete');
  assert(heights.every(h=>h>0&&h===a.height&&h===b.height),'Grid and answer buttons should have equal heights');
 };
 await checkLayout();
 await page.setViewportSize({width:375,height:820});
 await checkLayout();
 await page.setViewportSize({width:1030,height:550});
 await idle(page);
 const pixels=()=>page.evaluate(async()=>{
  if(previousGraphErrors.size||vgNavigation.failed||gpuGeometry.failed)throw Error('Render failed');
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
 });
 // Check the actual worker before inspecting buffers and label masks
 // directly in the foreground fallback.
 assert(await page.evaluate(()=>!!vgNavigation.settledView));
 assert(work.includes('Grid work: sample')&&work.includes('Grid work: upload'));
 const initial=await pixels();
 work.length=0;
 await cartesian.click();await idle(page);
 assert.notDeepEqual(await pixels(),initial);
 await wavy.click();await idle(page);
 assert.deepEqual(await pixels(),initial);
 assert.deepEqual(work,[],'Grid selection rebuilt worker geometry');
 await page.evaluate(()=>{vgReleaseViewWorker();window.Worker=undefined});
 for(const renderer of ['gpu','cpu']){
  await page.evaluate(renderer=>{
   renderModes.surfaces=renderer;draw();
   window.buffer=[...gpuGeometry.surfaceBuffers.values()][0];
   if(renderer==='gpu'&&!buffer)throw Error('Missing GPU surface');
  },renderer);
  const original=await pixels();work.length=0;
  await cartesian.click();await idle(page);
  assert.deepEqual(await pressed(),['false','true']);
  assert.notDeepEqual(await pixels(),original,renderer+' grid did not change');
  await wavy.click();await idle(page);
  assert.deepEqual(await pressed(),['true','false']);
  assert.deepEqual(await pixels(),original,renderer+' grid did not restore');
  assert.deepEqual(work,[],'Grid selection rebuilt foreground geometry');
  if(renderer==='gpu'){
   assert(await page.evaluate(()=>gpuGeometry.surfaceBuffers.size===1&&[...gpuGeometry.surfaceBuffers.values()][0]===buffer),'Reuploaded GPU buffer');
  }else{
   // Compare cached labels and the limited scan area with a fresh full depth mask.
   await page.evaluate(()=>{
    const paint=paintVolumeGeometry;
    let checked=false;
    paintVolumeGeometry=(entries,geo,...args)=>{
     if(geo.labelRows){checked=true;delete geo.labelRows;delete geo.labelCols;}
     return paint(entries,geo,...args);
    };
    try{vgLabelTiles.clear();draw(true);}finally{paintVolumeGeometry=paint;}
    if(!checked||!vgAxisLabelMasks.length)throw Error('Missing Canvas label comparison');
   });
   assert.deepEqual(await pixels(),original,'Canvas label visibility changed');
  }
 }
 await cartesian.click();await idle(page);
 const project=await page.evaluate(()=>JSON.parse(JSON.stringify({format:'VectorGraph project',version:1,workspace:projectSnapshot()})));
 assert.equal(await page.evaluate(doc=>validateProject(doc).expressions[0].surfaceGrid,project),'cartesian');
 project.workspace.expressions[0].surfaceGrid='other';
 await assert.rejects(page.evaluate(doc=>validateProject(doc),project),/Invalid surface grid/);
 await page.reload();await idle(page);
 assert.deepEqual(await pressed(),['false','true']);
 const edit=async text=>{
  await row.locator('.latex-input').evaluate((el,text)=>{el.value=text;el.dispatchEvent(new Event('input',{bubbles:true}))},text);
  await idle(page);
 };
 await edit('1+2');assert.equal(await buttons.count(),0);
 await edit('S(s,t)=<s+t,s-t,s*t>');assert.deepEqual(await pressed(),['false','true']);
 // Identical definitions share geometry. The choice belongs to the row.
 await page.evaluate(()=>{
  const [a,b]=expressions;
  b.text=a.text;b.show=true;renderModes.surfaces='gpu';rebuildDefinitions();renderRows();
  const queue=gpuGeometry.queueSurface;
  window.styles=[];
  gpuGeometry.queueSurface=function(...args){
   queue.apply(this,args);styles.push(this.surfaces.at(-1).gridStyle);
  };
  draw(true);
 });
 assert.deepEqual(await page.evaluate(()=>styles),[2,3]);
 assert.equal(await page.evaluate(()=>gpuGeometry.surfaceBuffers.size),1);
 await page.setViewportSize({width:375,height:820});
 const second=page.locator('#expressions .expr').nth(1);
 await second.locator('.vg-surface-grid button').last().click();await idle(page);
 assert.deepEqual(await pressed(),['false','true']);
 assert.deepEqual(await page.evaluate(()=>expressions.slice(0,2).map(e=>e.surfaceGrid)),['cartesian','cartesian']);
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('Surface grid selection, placement, persistence, editing and mesh reuse passed.');
}

async function benchmark(browser,previous){
 const before=await open(browser,previous),after=await open(browser,current),waves=await open(browser,current);
 const trials=Number(process.env.TRIALS||11);
 const cases=[[before,'previous'],[after,'cartesian'],[waves,'parametric']];
 for(const renderer of ['gpu','cpu']){
  const results=[];
  for(const [{page},grid] of cases){
   await page.evaluate(({text,grid,renderer})=>{
    expressions=[{text,id:1,color:'#e7d17a',show:true,surfaceGrid:grid}];
    for(const k of Object.keys(renderModes))renderModes[k]=renderer;
    span=2;quality=42;scale=1;pan={x:0,y:0,z:0};yaw=0;pitch=.087;rebuildDefinitions();
    window.frameTimeMs=()=>{
     const start=performance.now();
     draw(true);ctx.getImageData(0,0,canvas.width,canvas.height);
     if(previousGraphErrors.size||gpuGeometry.failed)throw Error('Benchmark render failed');
     return performance.now()-start;
    };
    for(let i=0;i<3;i++)frameTimeMs();
   },{text:surface,grid,renderer});
   results.push({renderer,grid,orbit:[],pan:[]});
  }
  for(let i=0;i<trials;i++){
   for(const j of (i%2?[2,1,0]:[0,1,2])){
    const [{page},grid]=cases[j];
    const [orbit,pan]=await page.evaluate(({grid,i})=>{
     expressions[0].surfaceGrid=grid;
     yaw=.04*i;pan.x=.01*i;
     // Warm both grid modes at the same starting camera.
     frameTimeMs();yaw+=.03;
     const orbit=frameTimeMs();
     pan.x+=.005;
     return [orbit,frameTimeMs()];
    },{grid,i});
    results[j].orbit.push(orbit);results[j].pan.push(pan);
   }
  }
  const median=values=>+values.sort((a,b)=>a-b)[Math.floor(values.length/2)].toFixed(2);
  console.table(results.map(({renderer,grid,orbit,pan})=>({renderer,grid,orbitMs:median(orbit),panMs:median(pan)})));
 }
 for(const {page,errors} of [before,after,waves]){assert.deepEqual(errors,[]);await page.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  await check(browser);
  if(process.argv[2])await benchmark(browser,path.resolve(process.argv[2]));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
