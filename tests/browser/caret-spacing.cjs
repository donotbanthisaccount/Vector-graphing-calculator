const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1130,height:680}});
  await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',path:path.resolve(__dirname,'../../index.html')}));
  await page.goto('http://localhost:4321/');
  await page.evaluate(()=>document.fonts.ready);
  for(const [open,close] of [['\\left\\langle ','\\right\\rangle'],['\\langle ','\\rangle'],['⟨','⟩'],['(',')'],['[',']']])for(const sign of ['-','+']){
   const prefix='F(x,y)='+open,source=prefix+sign+'y,x'+close;
   await page.evaluate(source=>{
    expressions=[{id:1,text:source,show:false,color:'#3388ff'}];constants=[];rebuildDefinitions();renderRows(1);
   },source);
   await page.keyboard.press('End');
   const measure=()=>page.evaluate(()=>{
    const live=document.activeElement,math=live.querySelector('.katex-html'),rect=math.getBoundingClientRect();
    const glyphs=[...math.querySelectorAll('span')].filter(el=>!el.children.length&&el.textContent.trim());
    return {at:live.closest('.expr').querySelector('.latex-input').selectionStart,width:rect.width,positions:glyphs.slice(-5).map(el=>el.getBoundingClientRect().left-rect.left),
     caret:!!math.querySelector('.math-easy-caret'),raw:expressions[0].text};
   });
   await page.keyboard.press('ArrowLeft');
   await page.evaluate(()=>document.fonts.ready);
   const before=await measure();
   const steps=await page.evaluate(([source,pos])=>easyCursorPositions(source).filter(i=>i>pos).length,[source,prefix.length]);
   for(let i=0;i<steps-1;i++)await page.keyboard.press('ArrowLeft');
   const after=await measure();
   console.log(open,sign,before.width,after.width);
   assert.equal(after.at,prefix.length);
   assert(after.caret&&after.raw===source);
   assert(Math.abs(before.width-after.width)<.1);
   assert.deepEqual(after.positions,before.positions);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
