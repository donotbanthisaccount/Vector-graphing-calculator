
// Run: node tests/strict-basis.cjs
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const core=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('function vgExactScalar('));
const math=core.slice(0,core.indexOf('function addExpr('));
const exact=core.slice(core.indexOf('// Exact scalar arithmetic'),core.indexOf('function refreshValueRows('));
const curve=core.slice(core.indexOf('function compiledCurveEvaluator('),core.indexOf('function curveSegments('));
const tests=String.raw`
let count=0;const check=(n,b)=>{if(!b)throw Error(n);count++;};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const coord={x:2,y:3,z:4,t:5};
const curveEvaluatorCache=new Map();
expressions=[{id:1,text:'i=2'},{id:2,text:'j=3'},{id:3,text:'k=4'}];rebuildDefinitions();
for(const [a,n] of [['i',2],['j',3],['k',4],['2i+3j+4k',29],['i*j+k',10],['|i|',2],['x*i',4],['\\imath',2],['\\jmath',3]]){
 check(a+' not vector',!looksVector(a));
 check(a+' numeric scalar',evaluate(compiled(a),coord)===n);
 if(a!=='x*i')check(a+' exact scalar',vgExactScalar(compiled(a))?.latex===String(n));
}
for(const [raw,want] of [['\\hat{i}',[1,0,0]],['\\hat{\\imath}',[1,0,0]],['\\widehat{j}',[0,1,0]],['\\vec{k}',[0,0,1]],['\\overrightarrow{i}',[1,0,0]],['î',[1,0,0]],['ĵ',[0,1,0]],['k⃗',[0,0,1]],['i\\hat{i}+j\\vec{j}+k\\hat{k}',[2,3,4]],['2\\hat{i}-3\\hat{j}',[2,-3,0]]]){
 check(raw+' vector',looksVector(raw));check(raw+' numeric',eq(evalVector(raw,coord),want));check(raw+' exact',eq(vgExactScalar({k:'exactvector',text:raw})?.approx,want));
}
check('bare letters do not evaluate as basis vectors', ['i','j','k'].every(raw=>{try{evalVector(raw,coord);return false}catch{return true}}));
check('basis field axes',vectorVariableNames('x\\hat{i}+y\\vec{j}').has('x')&&vectorVariableNames('x\\hat{i}+y\\vec{j}').has('y'));
check('curve evaluator basis',eq(compiledCurveEvaluator({text:'t\\hat{i}+2\\vec{j}'})(coord),[5,2,0]));
for(const [raw,want] of [['\\hat{i}2',[2,0,0]],['\\hat{i}\\sin(t)',[Math.sin(5),0,0]],['\\vec{j}(2+t)',[0,7,0]],['\\hat{i}(2+3)+4\\vec{k}',[5,0,4]]]){
 check(raw+' vector classification',looksVector(raw));
 check(raw+' allows a right-hand scalar',eq(evalVector(raw,coord),want));
}
check('right-hand basis product exact',eq(vgExactScalar({k:'exactvector',text:'\\hat{j}3'})?.approx,[0,3,0]));
const leading=compiledCurveEvaluator({text:'r(t)=\\hat{i}\\sin(t)'});
check('right-hand basis product is planar',leading.vgZeroZ&&eq(leading(coord),[Math.sin(5),0,0]));
check('dot product',evaluate(compiled('\\hat{i}\\cdot\\vec{i}'),coord)===1);
check('cross product',eq(evalVector('\\hat{i}\\times\\hat{j}',coord),[0,0,1]));
check('magnitude remains vector',evaluate(compiled('|3\\hat{i}+4\\hat{j}|'),coord)===5);
check('named vector still works',(()=>{expressions.push({id:4,text:'A=<1,2,3>'});rebuildDefinitions();return eq(evalVector('A',coord),[1,2,3])})());
const helicoid='\\vec{r}(u,v)=u\\hat{\\imath}\\cos{v}+u\\hat{\\jmath}\\sin{v}+v\\hat{k}';
for(const [u,v] of [[2,1],[-3,0],[0,2]]){
 const scope={...coord,u,v},expected=[u*Math.cos(v),u*Math.sin(v),v];
 check('helicoid with middle basis factors',eq(compiledCurveEvaluator({text:helicoid})(scope),expected));
}
return count;
`;
const checks=new Function('document',math+'\n'+exact+'\n'+curve+'\n'+tests)({getElementById:()=>({getContext:()=>({})})});
console.log(checks+' strict vector basis notation checks passed.');
