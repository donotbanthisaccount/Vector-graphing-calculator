const {chromium}=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1130,height:680}});
  await page.route('http://localhost:4321/',r=>r.fulfill({contentType:'text/html',path:path.resolve(__dirname,'../../index.html')}));
  await page.goto('http://localhost:4321/');
  const press=key=>page.keyboard.press(key);
  const state=()=>page.evaluate(()=>{
   const live=document.activeElement,input=live.closest('.expr').querySelector('.latex-input');
   if(live.classList.contains('math-error'))throw Error('Broken template '+input.value);
   return [input.value,input.selectionStart];
  });
  for(const name of ['proj','comp']){
   await page.evaluate(()=>{
    expressions=[{id:1,text:'',show:false,color:'#3388ff'}];constants=[];rebuildDefinitions();renderRows(1);
   });
   for(const key of name)await press(key);
   const template='\\operatorname{'+name+'}_{}{}',first=template.indexOf('_')+2,last=template.length-1;
   assert.deepEqual(await state(),[template,first]);
   await press('ArrowLeft');
   assert.deepEqual(await state(),[template,0]);
   for(const pos of [first,last,template.length]){
    await press('ArrowRight');assert.deepEqual(await state(),[template,pos]);
   }
   for(const pos of [last,first,0]){
    await press('ArrowLeft');assert.deepEqual(await state(),[template,pos]);
   }
   for(const key of ['ArrowRight','v','ArrowRight','u'])await press(key);
   const filled=template.replace('_{}{}','_{v}{u}');
   assert.deepEqual(await state(),[filled,filled.length-1]);
   await press('Home');
   for(const pos of [first,first+1,last+1,last+2,filled.length]){
    await press('ArrowRight');assert.deepEqual(await state(),[filled,pos]);
   }
   console.log(name,'empty and filled template navigation passed');
  }
  for(const [base,tail] of [['x',''],['\\sin','{x}'],['\\cos','{y}']]){
   const raw=base+'^{2+x}'+tail;
   await page.evaluate(raw=>{
    expressions=[{id:1,text:raw,show:false,color:'#3388ff'}];constants=[];rebuildDefinitions();renderRows(1);
   },raw);
   await press('End');
   if(tail){await press('ArrowLeft');await press('ArrowLeft')}
   assert.deepEqual(await state(),[raw,raw.length-(tail?2:0)]);
   for(const exp of ['2+','2','']){
    await press('Backspace');
    const expected=base+(exp?'^{'+exp+'}':'')+tail;
    assert.deepEqual(await state(),[expected,expected.length-(tail?2:0)]);
   }
   for(let i=0;i<3;i++)await press('Control+z');
   assert.equal((await state())[0],raw);
   await press('Home');await press('ArrowRight');
   assert.equal((await state())[1],base.length);
   const before=base.length,after=raw.length-(tail?2:0);
   for(const [key,pos] of [['ArrowUp',before+2],['ArrowDown',before],
    ['ArrowUp',before+2],['ArrowRight',before+3],['ArrowDown',after],
    ['ArrowUp',before+5],['ArrowDown',after],['Home',0],['ArrowRight',before]]){
    await press(key);assert.deepEqual(await state(),[raw,pos]);
   }
   const baseline=await page.locator('.expr.editing .math-easy-caret').boundingBox();
   await press('ArrowRight');
   assert.equal((await state())[1],base.length+2);
   const raised=await page.locator('.expr.editing .math-easy-caret').boundingBox();
   assert(raised.y+raised.height<baseline.y+baseline.height);
   await page.mouse.click(baseline.x,baseline.y+baseline.height*.7);
   assert.equal((await state())[1],base.length);
   console.log(base,'exponent backspace, undo and baseline navigation passed');
  }
  const fraction='\\frac{x^{2}+y}{x}';
  const loadFraction=async (at,text=fraction)=>page.evaluate(({text,at})=>{
   expressions=[{id:1,text,show:false,color:'#3388ff'}];constants=[];rebuildDefinitions();renderRows(1);
   const input=document.activeElement.closest('.expr').querySelector('.latex-input');
   input.setSelectionRange(at,at);input.dispatchEvent(new Event('mathcursor'));
  },{text,at});
  await loadFraction(fraction.length);
  await press('Backspace');
  assert.deepEqual(await state(),['\\frac{x^{2}+y}{}',fraction.length-2]);
  await press('Backspace');
  assert.deepEqual(await state(),['x^{2}+y',7]);
  await press('Control+z');await press('Control+z');
  assert.deepEqual(await state(),[fraction,fraction.length]);
  await loadFraction(fraction.length-2);
  await press('Backspace');
  assert.deepEqual(await state(),[fraction,fraction.indexOf('}{x}')]);
  await press('Backspace');
  assert.equal((await state())[0],'\\frac{x^{2}+}{x}');
  await loadFraction(6);
  await press('Backspace');
  assert.deepEqual(await state(),[fraction,0]);
  // Exercise the edit history as well as the source. Returning to the
  // same expression and caret must restore the same Backspace behavior.
  for(const text of [fraction,fraction.replace('}{x}', '} {x}')]){
   const stops=await page.evaluate(text=>easyCursorPositions(text),text);
   for(const at of stops){
    await loadFraction(at,text);
    await press('Backspace');
    const direct=await state();
    assert(direct[0].startsWith('\\frac{'),'lost fraction at '+at);
    await loadFraction(at,text);
    await press('z');await press('Backspace');
    assert.deepEqual(await state(),[text,at]);
    await press('Backspace');
    assert.deepEqual(await state(),direct);
   }
  }
  await loadFraction(fraction.indexOf('2'));
  await press('z');await press('Backspace');await press('Backspace');
  assert.deepEqual(await state(),[fraction,fraction.indexOf('^')]);
  await loadFraction(fraction.indexOf('2')+1);
  await press('Backspace');await press('Backspace');
  assert.deepEqual(await state(),['\\frac{x+y}{x}',7]);
  console.log('fraction Backspace, navigation and undo passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
