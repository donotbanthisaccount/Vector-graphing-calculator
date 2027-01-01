
// Run: node tests/vector-geometry.cjs
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
for(const script of scripts)new Function(script);
const w={};new Function("window",scripts[0])(w);
const core=scripts.find(x=>x.includes("function vgOperatorExitPosition("));
const math=core.slice(0,core.indexOf("function addExpr(")),editor=core.slice(core.indexOf("const easyMathCommands="),core.indexOf("function enterExpressionEdit(")),clip=core.slice(core.indexOf("function clipParametricSegment("),core.indexOf("// Parse a vector once per edit")),arrows=core.slice(core.indexOf("const curveEvaluatorCache="),core.indexOf("function vgParameterDomain("))+core.slice(core.indexOf("function vectorArrows("),core.indexOf("function drawVec("));
const tests="\nconst viewHalf=()=>10,plotBounds=()=>[-10,10],fieldSamplePositions=()=>[{x:0,y:0,z:0,t:0}],fieldEntryDensity=()=>6;\nlet count=0;const check=(n,ok)=>{if(!ok)throw Error(n);count++};\nconst same=(a,b)=>a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<1e-9);\nfunction type(keys){\n const input={value:'',selectionStart:0,selectionEnd:0,selectionDirection:'none',closest:()=>null,setSelectionRange(a,b,d='none'){this.selectionStart=a;this.selectionEnd=b;this.selectionDirection=d},dispatchEvent(e){if(e.type==='input'&&!this._easyPaste)mathEditorAutocommands(this)}};\n for(const key of keys)vgEditTransaction(input,()=>{const a=input.selectionStart,b=input.selectionEnd;if(easyFillAccent(input,key)||mathEditorUpgradeCommand(input,key)||easyMathStructuralKey(input,key)||mathEditorShortcut(input,{key,preventDefault(){}}))return;if(key.length===1){const [lo,hi]=easySelectionRange(input.value,a,b);mathEditorReplace(input,lo,hi,key,1);}});\n return input.value;\n}\nconst vectors=[\n ['\\\\hat{\\\\imath}',[1,0,0]],['\\\\hat{\\\\jmath}',[0,1,0]],['\\\\hat{k}',[0,0,1]],['2\\\\hat{\\\\imath}+3\\\\hat{\\\\jmath}+4\\\\hat{k}',[2,3,4]],['-3\\\\hat{\\\\imath}+4\\\\hat{\\\\jmath}',[-3,4,0]],['2\\\\hat{\\\\imath}+3\\\\hat{\\\\jmath}-\\\\hat{k}',[2,3,-1]],['\\\\left\\\\langle 2,3,4\\\\right\\\\rangle',[2,3,4]],['<2,3,4>',[2,3,4]],['⟨2,3⟩',[2,3,0]],['\\\\langle2,3\\\\rangle',[2,3,0]],['u=\\\\langle2,3,4\\\\rangle',[2,3,4]],['\\\\vec{v}=2\\\\hat{\\\\imath}+3\\\\hat{\\\\jmath}',[2,3,0]],['\\\\hat{u}=3\\\\hat{\\\\imath}+4\\\\hat{\\\\jmath}',[.6,.8,0]]\n];\nfor(const [raw,want] of vectors){\n expressions=[{text:raw,id:1}];rebuildDefinitions();check(raw+' kind '+inferKind(raw),inferKind(raw)==='vector3');check(raw+' eval',same(evalVector(raw,{x:0,y:0,z:0,t:0}),want));\n for(const scaleFactor of [.1,1,4]){\n  vectorLengthScale=scaleFactor;\n  const a=vectorArrows({text:raw},true,false);\n  check(raw+' actual length scale '+scaleFactor,a.length===1&&same(a[0][0],[0,0,0])&&same(a[0][1],want));\n }\n}\nfor(const [keys,want] of [['2hati+3hatj+4hatk',[2,3,4]],['<>2,3,4>',[2,3,4]],['<2,3,4>',[2,3,4]],['<>2,3>',[2,3,0]],['vecv=<>2,3,4>',[2,3,4]]]){\n const raw=type(keys);expressions=[{text:raw,id:1}];rebuildDefinitions();check(keys+' valid TeX '+raw,!rawLatexSyntaxError(raw));check(keys+' vector kind '+raw,inferKind(raw)==='vector3');check(keys+' value',same(evalVector(raw,{x:0,y:0,z:0,t:0}),want));\n}\nfor(const [raw,want] of [['(2,3,4)',[2,3,4]],['P=(2,3,4)',[2,3,4]],['(2,3)',[2,3,0]],['O',[0,0,0]]]){\n expressions=[{text:raw,id:1}];rebuildDefinitions();check(raw+' point kind',inferKind(raw)==='point');check(raw+' point coordinates',same(pointFromExpression({text:raw}).coord,want));\n}\nexpressions=[{text:'u=\\\\langle2,3,4\\\\rangle',id:1}];rebuildDefinitions();check('vector definition stored',vectorDefs.has('u')&&!pointDefs.has('u'));check('reference to named vector',same(evalVector('u',{x:0,y:0,z:0,t:0}),[2,3,4]));\ncheck('curve remains curve',inferKind('\\\\vec{v}(t)=\\\\langle\\\\sin(t),\\\\cos(t),t\\\\rangle')==='curve3');\ncheck('inequality remains inequality',inferKind('x<3')==='inequality2');\ncheck('translated vector endpoint',same(vectorArrows({text:'2\\\\hat{\\\\imath}+3\\\\hat{\\\\jmath}',origin:{x:1,y:2,z:3}},true,false)[0][1],[3,5,3]));\nfor(const factor of [.1,1,2]){vectorLengthScale=factor;fieldLengthMode='actual';check('field retains scale '+factor,same(vectorArrows({text:'2\\\\hat{\\\\imath}'},true,true)[0][1],[2*factor,0,0]));}\nreturn count;\n";
const tails=String.raw`
{
 const near=(a,b)=>a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<1e-9);
 expressions=['A=(-2,1,3)','\\vec{u}=\\langle2,1,-3\\rangle','\\vec{r}(t)=\\langle t,t^2,t^3\\rangle'].map((text,i)=>({text,id:i+1}));
 rebuildDefinitions();
 const v={text:'\\langle1,-2,3\\rangle'};
 assert.equal(vgAutomaticTail(v,null),'O');
 for(const [tailText,from] of [['O',[0,0,0]],['A',[-2,1,3]],['(1,2)',[1,2,0]],['<3,2,1>',[3,2,1]],
   ['\\vec{u}',[2,1,-3]],['r(2)',[2,4,8]],['\\hat{i}-2\\hat{j}',[1,-2,0]]]){
  const arrow=vgStandaloneVector({...v,tailText});
  assert.deepEqual([arrow.from,arrow.to],[from,from.map((x,i)=>x+[1,-2,3][i])],tailText);
 }
 for(const tailText of ['42','(x,2,3)','r(t)','(1/0,2,3)','missing']){
  assert.throws(()=>vgStandaloneVector({...v,tailText}),/Tail:/,tailText);
 }
 for(const text of ['\\hat{T}(1)','\\hat{N}_{r}(1)','\\hat{B}(1)','\\hat{B}\\left(1\\right)','\\vec{T}_{\\vec{r}}(1)']){
  const entry={text},fr=vgFrameForVector(entry);
  assert.equal(vgAutomaticTail(entry,fr),'r(1)',text);
  const {from,vec,to}=vgStandaloneVector(entry);
  assert.deepEqual(from,[1,1,1]);
  assert.ok(Math.abs(Math.hypot(...vec)-1)<1e-9);
  assert.ok(near(to,vec.map(x=>1+x)));
  assert.deepEqual(vgStandaloneVector({...entry,anchorOnCurve:false}).from,[0,0,0]);
  assert.deepEqual(vgStandaloneVector({...entry,tailText:'A'}).from,[-2,1,3]);
  assert.deepEqual(vgStandaloneVector({text:text.replace('1','2')}).from,[2,4,8]);
 }
 expressions[2].text='\\vec{r}(t)=\\langle 4t,t^2,t^3\\rangle';rebuildDefinitions();
 assert.deepEqual(vgStandaloneVector({text:'\\hat{B}(1)'}).from,[4,1,1]);
}
`;
const count=new Function("assert","document","window","Event",math+"\n"+editor+"\n"+clip+"\n"+arrows+"\n"+tails+tests)(require("node:assert/strict"),{getElementById:()=>({getContext:()=>({})})},w,class Event{constructor(type){this.type=type}});
console.log(count+" vector notation and world-space geometry checks plus tail checks passed.");
