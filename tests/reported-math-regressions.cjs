// Run with: node tests/reported-math-regressions.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const core=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
 .map(match=>match[1]).find(script=>script.includes('function vgSeries('));
const section=(start,end)=>core.slice(core.indexOf(start),core.indexOf(end));
const math=section('','function addExpr(');
const exact=section('// Exact scalar arithmetic','function refreshValueRows(');
const formatting=section('const numberSettings=','function niceIncrement(');
const tests=String.raw`
const value=(source,scope={})=>evaluate(checkVariables(compiled(source)),scope);
const answerSettings={exact:true,decimal:true};

assert.throws(()=>vgEvaluateScalarAnswer(compiled('sum((-1)^n,n,0,infinity)')), /^Error: Divergent$/);
assert.throws(()=>value('sum(cos(n*pi/2),n,0,infinity)'), /^Error: Divergent$/);
assert.throws(()=>value('sum(10^(-10)*(-1)^n,n,0,infinity)'), /^Error: Divergent$/);
assert.equal(value('sum((-1)^n,n,0,4)'),1);
assert.equal(value('sum((1/2)^n,n,0,infinity)'),2);
assert.ok(Math.abs(value('sum(1/n^2,n,1,infinity)')-Math.PI**2/6)<1e-8);

assert.throws(()=>vgEvaluateScalarAnswer(compiled('product(-1,n,1,infinity)')), /^Error: Divergent$/);
assert.equal(value('product(-1,n,1,5)'),-1);
assert.equal(value('product(1,n,1,infinity)'),1);
assert.ok(Math.abs(value('product(1-1/n^2,n,2,infinity)')-0.5)<1e-8);
assert.ok(Math.abs(value('product(1/2,n,1,infinity)'))<1e-9);

assert.equal(format(compiled('diff(x^(1+1),x)')),format(compiled('diff(x^2,x)')));
for(const x of [-3,0,3]){
 assert.equal(value('diff(x^(1+1),x)',{x}),2*x);
}
expressions=[{id:1,text:'f(x)=tan(x)'}];rebuildDefinitions();
for(const source of ['f(pi/2)','tan(-3*pi/2)','sec(pi/2)','csc(pi)','cot(pi)','cot(0)']){
 const ast=compiled(source),n=vgEvaluateScalarAnswer(ast);
 assert.ok(Number.isNaN(n),source);
 assert.deepEqual(vgScalarResultLines(ast,n,answerSettings),[{text:'Undefined'}]);
}
for(const [fn,pole] of [['tan',Math.PI/2],['sec',Math.PI/2],['csc',Math.PI],['cot',Math.PI]]){
 assert.ok(Number.isFinite(value(fn+'(x)',{x:pole+Number.EPSILON*pole})),fn+' near pole');
}
assert.equal(value('f(0)'),0);

expressions=[{id:1,text:'f(x)=abs(x)'}];rebuildDefinitions();
const cusp=compiled("f'(0)"),slope=vgEvaluateScalarAnswer(cusp);
assert.ok(Number.isNaN(slope));
assert.deepEqual(vgScalarResultLines(cusp,slope,answerSettings),[{text:'Undefined'}]);
assert.equal(value("f'(-2)"),-1);
assert.equal(value("f'(2)"),1);
assert.equal(value('diff(abs(x^2),x)',{x:0}),0);
assert.equal(value('diff(abs(0),x)',{x:0}),0);
assert.equal(value('sign(0)'),0);

const unit='\\hat{u}=\\langle 10^{-13},0\\rangle';
assert.deepEqual(evalVector(unit,{}),[1,0,0]);
assert.deepEqual(vgExactScalar({k:'exactvector',text:unit})?.approx,[1,0,0]);
assert.deepEqual(vecNorm([Number.MIN_VALUE,Number.MIN_VALUE]),vecNorm([1,1]));
assert.deepEqual(vecNorm([Number.MAX_VALUE,Number.MAX_VALUE]),vecNorm([1,1]));
assert.throws(()=>vecNorm([0,0]), /Cannot normalize a zero vector/);
assert.throws(()=>vecNorm([0,Infinity]), /Cannot normalize/);

for(const source of ['0^0','pow(0,0)','x^0','x^(1-1)','0*(x^0)','diff(x^0,x)']){
 assert.ok(Number.isNaN(value(source,{x:0})),source);
 assert.ok(Number.isNaN(evaluate(simplify(compiled(source)),{x:0})),source+' after simplification');
}
assert.equal(value('diff(x^0,x)',{x:Number.MIN_VALUE}),0);
for(const x of [-3,3]){
 assert.equal(value('x^0',{x}),1);
 assert.equal(value('pow(x,0)',{x}),1);
 assert.equal(value('diff(x^0,x)',{x}),0);
}
assert.equal(vgExactScalar(compiled('0^0'))?.undefined,true);

`;
new Function('document','assert',math+'\n'+exact+'\n'+formatting+'\n'+tests)(
 {getElementById:()=>({getContext:()=>({})})},assert
);
console.log('Reported math regression checks passed.');
