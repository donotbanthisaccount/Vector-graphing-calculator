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
     caret:!!live.querySelector('.math-easy-caret'),raw:expressions[0].text};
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
  // Compare every rendered box, including delimiters, rules and script
  // baselines, with the same editor when no caret is drawn.
  const cases=['x^2','x^{2}','x_1^2','i+k','x+y-z','d','sin(x)',
   String.raw`\left\langle -y,x\right\rangle`,
   String.raw`x^{\frac{1}{2\pi }}`,String.raw`x_{\frac{a+b}{c+d}}`,
   String.raw`\left(\frac{x^2}{\sqrt{1+y}}\right)`,
   String.raw`\int_{0}^{x}\sin^{2}(t)dt`,String.raw`\vec{r}(t)=\left\langle t,t^2\right\rangle`];
  for(const source of cases){
   const count=await page.evaluate(async source=>{
    expressions=[{id:1,text:source,show:false,color:'#3388ff'}];constants=[];rebuildDefinitions();renderRows(1);
    const live=document.activeElement,input=live.closest('.expr').querySelector('.latex-input');
    await document.fonts.ready;
    const layout=()=>{
     const base=live.getBoundingClientRect(),math=live.querySelector('.katex-html');
     return JSON.stringify([math,...math.querySelectorAll('*')].map(el=>{
      const r=el.getBoundingClientRect();
      return [el.className.toString(),r.left-base.left+live.scrollLeft,r.top-base.top+live.scrollTop,r.width,r.height];
     }));
    };
    typeset(live,presentation(expressions[0]));
    const original=layout(),stops=easyCursorPositions(source);
    for(const pos of stops){
     input.setSelectionRange(pos,pos);input.dispatchEvent(new Event('mathcursor'));
     if(layout()!==original)throw Error('Layout moved at '+pos+' in '+source);
     const caret=live.querySelector('.math-easy-caret');
     if(!caret||!caret.getBoundingClientRect().height)throw Error('Missing caret at '+pos+' in '+source);
    }
    if(source.includes('\\frac')&&/^x[\^_]/.test(source)){
     const natural=document.createElement('div');
     window.katex.render(source,natural,{output:'html'});
     if(live.querySelector('.katex-html').innerHTML!==natural.querySelector('.katex-html').innerHTML)
      throw Error('Forced display size in '+source);
    }
    return stops.length;
   },source);
   console.log(source,count,'stable caret positions');
  }
  await page.evaluate(()=>{
   expressions=[{id:1,text:'x^{2}+uk',show:false,color:'#3388ff'}];constants=[];rebuildDefinitions();renderRows(1);
  });
  await page.keyboard.press('End');
  assert(await page.locator('.math-live .math-easy-hat-hint').count());
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>expressions[0].text),'x^{2}+u\\hat{k}');
  await page.keyboard.press('Shift+ArrowLeft');
  assert(await page.locator('.math-live .vg-selection').count());
  await page.keyboard.press('ArrowRight');
  assert(await page.locator('.math-live .math-easy-caret').count());
  // The empty slot reserves the same space whether or not the caret is in it.
  for(const source of ['\\sin{}+x','\\cos^{2}{}+x','\\log_{2}{}+x','\\frac{1}{}+x','\\sqrt{}+x','x^{}+x']){
   const inside=source.indexOf('{}')+1;
   await page.evaluate(({source,inside})=>{
    expressions=[{id:1,text:source,show:false,color:'#3388ff'}];constants=[];rebuildDefinitions();renderRows(1);
    const input=document.activeElement.closest('.expr').querySelector('.latex-input');
    input.setSelectionRange(inside,inside);input.dispatchEvent(new Event('mathcursor'));
   },{source,inside});
   const slot=()=>page.evaluate(()=>{
    const math=document.activeElement.querySelector('.katex-html');
    return {width:math.getBoundingClientRect().width,box:[...math.querySelectorAll('span')].some(el=>!el.children.length&&el.textContent==='□'&&getComputedStyle(el).color!=='rgba(0, 0, 0, 0)'),raw:expressions[0].text};
   });
   const empty=await slot();
   assert(!empty.box,source);
   await page.keyboard.press('End');
   const away=await slot();
   assert(away.box,source+' missing placeholder');
   assert.equal(away.raw,source);
   assert.equal(away.width,empty.width);
   await page.evaluate(inside=>{
    const input=document.activeElement.closest('.expr').querySelector('.latex-input');
    input.setSelectionRange(inside,inside);input.dispatchEvent(new Event('mathcursor'));
   },inside);
   assert(!(await slot()).box);
   await page.keyboard.press('y');
   const filled=await slot();
   assert(!filled.box&&filled.raw===source.replace('{}','{y}'),source);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
