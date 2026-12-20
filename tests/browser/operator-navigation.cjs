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
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
