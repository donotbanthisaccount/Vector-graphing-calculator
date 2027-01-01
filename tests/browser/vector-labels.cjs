// Run with Playwright Chromium. An optional previous index.html enables the timing comparison.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const current=path.resolve(__dirname,'../../index.html');
const idle=p=>p.waitForFunction(()=>!drawPending&&!vgNavigation.busy&&!vgNavigation.finishing&&!implicitJobs.current);
async function open(browser,file,texts){
 const page=await browser.newPage({viewport:{width:1200,height:740},offline:true});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(texts=>{
  if(localStorage.getItem('vectorgraph-v1'))return;
  const expressions=texts.map((text,i)=>({text,id:i+1,show:i===0,color:'#66cbff'}));
  localStorage.setItem('vectorgraph-v1',JSON.stringify({mode:'3d',constants:[],expressions,view:{yaw:.6,pitch:.4}}));
 },texts);
 await page.goto(pathToFileURL(file).href);
 await idle(page);
 await page.evaluate(()=>document.fonts.ready);
 assert.deepEqual(errors,[]);
 return {page,errors};
}

async function check(browser){
 const {page:p,errors}=await open(browser,current,[
  '\\vec{v}=\\langle 3,-2,1\\rangle','A=(-2,1,0)','\\vec{r}(t)=\\langle t,t^2,t^3\\rangle',
  '\\hat{B}\\left(1\\right)','F(x,y)=<-y,x>','\\vec{u}=\\langle 2,-1,2\\rangle'
 ]);
 const locate=part=>p.evaluate(part=>{
  const rect=canvas.getBoundingClientRect(),hit=drawnPointHits.find(h=>h.part===(part==='shaft'?'vector':part));
  const [a,b]=hit.segments?.[0]||[hit.screen,hit.screen];
  const [x,y]=part==='shaft'?[(a[0]+b[0])/2,(a[1]+b[1])/2]:hit.screen;
  return [x+rect.left,y+rect.top];
 },part);
 const labels=async()=>{
  await idle(p);
  return p.evaluate(()=>{
   const labels=[],paint=vgPaintPointLabel;
   vgPaintPointLabel=(text,...args)=>{labels.push(text);paint(text,...args)};
   try{draw(true)}finally{vgPaintPointLabel=paint}
   if(previousGraphErrors.size||vgNavigation.failed||gpuGeometry.failed)throw Error('Graph failed');
   return labels;
  });
 };
 const dot=i=>p.locator('#expressions .color-dot').nth(i);
 const close=()=>p.locator('.style-close:visible').click();
 const input=p.locator('.vg-tail-input:visible');
 const tail=()=>p.evaluate(()=>drawnPointHits.find(h=>h.part==='tail')?.point.coord);
 const click=async part=>{await idle(p);await p.mouse.click(...await locate(part));await idle(p)};
 assert.deepEqual(await tail(),[0,0,0]);
 await click('shaft');
 assert.deepEqual(await labels(),['v = ⟨3, -2, 1⟩']);
 await click('tail');
 assert.deepEqual(await labels(),['v = ⟨3, -2, 1⟩','O = (0, 0, 0)']);
 await click('vector');
 assert.deepEqual(await labels(),['O = (0, 0, 0)']);
 await dot(0).click();
 const head=p.locator('.expression-style:visible > .vg-visibility-row').getByText('Label',{exact:true});
 assert.equal(await input.inputValue(),'O');
 assert.equal(await head.getAttribute('aria-pressed'),'false');
 assert.ok(await head.evaluate(b=>b.offsetLeft<b.parentNode.querySelector('button[aria-pressed="true"]').offsetLeft));
 await head.click();
 await p.locator('.vg-tail-show:visible').click();
 assert.deepEqual(await labels(),['v = ⟨3, -2, 1⟩']);
 assert.equal(await tail(),undefined);
 await p.locator('.vg-tail-show:visible').click();
 for(const [text,coords] of [['(2,1,0)',[2,1,0]],['\\vec{u}',[2,-1,2]],['r(1)',[1,1,1]],['A',[-2,1,0]]]){
  await input.fill(text);await idle(p);
  assert.deepEqual(await tail(),coords,text);
 }
 await input.fill('42');await idle(p);
 assert.equal(await input.getAttribute('aria-invalid'),'true');
 await input.fill('');await input.press('Enter');await idle(p);
 assert.equal(await input.inputValue(),'O');
 assert.equal(await input.getAttribute('aria-invalid'),null);
 await input.fill('A');await close();await idle(p);
 await p.locator('#graphSettings').click();
 const basis=p.locator('#vectorBasis'),angles=p.locator('#vectorComponents');
 assert.equal(await angles.getAttribute('aria-pressed'),'true');
 await basis.click();
 assert.equal(await basis.getAttribute('aria-pressed'),'true');
 assert.equal(await angles.getAttribute('aria-pressed'),'false');
 assert.equal(await basis.locator('.katex').count(),1);
 assert.equal(await angles.locator('.katex').count(),1);
 const a=await basis.boundingBox(),b=await angles.boundingBox();
 assert.ok(a.y===b.y&&a.height===b.height&&Math.abs(a.width-b.width)<1);
 await p.locator('#closeGraphSettings').click();
 const expected=['v = 3î − 2ĵ + k̂','A = (-2, 1, 0)'];
 assert.deepEqual(await labels(),expected);
 const saved=await p.evaluate(()=>validateProject({format:'VectorGraph project',version:1,workspace:projectSnapshot()}));
 assert.equal(saved.vectorNotation,'basis');
 assert.equal(saved.expressions[0].tailText,'A');
 await p.reload();await idle(p);
 assert.deepEqual(await tail(),[-2,1,0]);
 const before=await p.evaluate(()=>yaw);
 const [x,y]=await locate('shaft');
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+30,y+4,{steps:3});await p.mouse.up();await idle(p);
 assert.notEqual(await p.evaluate(()=>yaw),before);
 assert.deepEqual(await labels(),expected);
 await dot(3).click();
 assert.equal(await input.inputValue(),'r(1)');
 await input.fill('O');await input.fill('');await input.press('Enter');
 assert.equal(await input.inputValue(),'r(1)');
 await close();
 for(const i of [1,2,4]){
  await dot(i).click();assert.equal(await input.count(),0);await close();
 }
 await p.evaluate(()=>{expressions[1].show=true;schedule()});await idle(p);
 await click('point');
 assert.equal(await p.evaluate(()=>expressions[1].labelVisible),true,'Point on tail remains selectable');
 const [px,py]=await locate('point');
 await p.mouse.move(px,py);await p.mouse.down();await p.mouse.move(px+20,py+4);await p.mouse.up();await idle(p);
 const moved=await p.evaluate(()=>drawnPointHits.find(h=>h.part==='point').point.coord);
 assert.notDeepEqual(moved,[-2,1,0]);
 assert.deepEqual(await tail(),moved,'Tail follows its named point');
 for(const renderer of ['cpu','gpu']){
  await p.evaluate(renderer=>{
   mode='2d';expressions=[{id:7,text:'<2,3>',show:true,color:'#66cbff',tailText:'(1,0)',tailLabelVisible:true}];
   vectorNotation='components';renderModes.vectors=renderer;rebuildDefinitions();schedule();
  },renderer);
  await click('shaft');
  assert.deepEqual(await labels(),['⟨2, 3⟩','(1, 0)']);
 }
 assert.deepEqual(errors,[]);
 await p.close();
 console.log('Passed 2D and 3D vector labels, tail controls, Frenet defaults, picking, rotation and project restore.');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  await check(browser);
  if(process.argv[2])await compare(browser,path.resolve(process.argv[2]));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

async function compare(browser,previous){
 const cases={
  vectors:['\\vec{v}=\\langle 3,-2,1\\rangle','\\hat{B}(1)','\\vec{r}(t)=\\langle 3\\cos t,3\\sin t,t/2\\rangle'],
  field:['F(x,y,z)=<-y,x,z>']
 };
 for(const [name,texts] of Object.entries(cases)){
  const pages=[],samples=[[],[]];
  for(const file of [previous,current]){
   const {page,errors}=await open(browser,file,texts);
   pages.push({page,errors});
   await page.evaluate(()=>{
    for(const key of Object.keys(renderModes))renderModes[key]='cpu';
    if(expressions.length>1)expressions[1].show=true;
    rebuildDefinitions();
   });
  }
  // Alternate order, warming both builds before measuring the same camera positions.
  for(let i=-2;i<11;i++)for(const which of i%2?[0,1]:[1,0]){
   const ms=await pages[which].page.evaluate(()=>{
    const start=performance.now();
    for(let n=0;n<12;n++){yaw=.6+n*.008;draw(true)}
    const elapsed=performance.now()-start;
    if(previousGraphErrors.size)throw Error('Benchmark scene failed');
    return elapsed/12;
   });
   if(i>=0)samples[which].push(ms);
  }
  for(const {page,errors} of pages){assert.deepEqual(errors,[]);await page.close()}
  const [before,after]=samples.map(values=>+values.sort((a,b)=>a-b)[5].toFixed(3));
  console.log(name,'median ms per Canvas draw',{before,after});
 }
}
