// Numerical and depth invariants for the camera-independent cloud caches.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const core=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('function vgCloudPass(')||s.includes('function* vgCloudPass('));
const math=core.slice(0,core.indexOf('function addExpr('));
const cache=core.slice(core.indexOf('function vgIntegralTile('),core.indexOf('function* vgCloudPass('));
const run=String.raw`
const integral=expr=>({k:'integral',variable:'t',low:v('x'),high:v('y'),expr:parse(expr)});
const ast=integral('e^(t^2)'),prepared=vgCloudExpression(ast,true);
assert.equal(vgCloudExpression(ast,true),prepared);
assert(!ast.primitive,'Canonical AST mutated');
structuredClone(ast);
const close=(x,y)=>assert(Math.abs(x-y)<2e-12*Math.max(1,Math.abs(y)),x+' vs '+y);
for(const [x,y,z] of [[0,1,1.4626517459071816],[-3,5,7354155192.382254],[3.6,6.75,4593174392010604269],[0,8,3.928156310623507e26],[15,16,4.732491063579011e109]]){
 close(prepared.primitive(x,y),z);
 close(prepared.primitive(y,x),-z);
 close(evaluate(prepared,{x,y}),z);
}
assert.equal(prepared.primitive(5,5),0);
assert.equal(prepared.primitive(5,5+1e-13),null);
assert.equal(prepared.primitive(-17,2),null);
for(const expr of ['sin(t^2)','cos(t*t+2*t)','exp(-t*t)+t^3/2','exp(sin(t))*cos(t)']){
 const original=integral(expr),fast=vgCloudExpression(original,true);
 for(const [x,y] of [[-1.2,1.8],[.6,-.3],[3.1,4.1]]){
  assert.notEqual(fast.primitive(x,y),null,expr);
  close(evaluate(fast,{x,y}),evaluate(original,{x,y}));
 }
}
const varying=integral('t*z');
assert.equal(vgCloudExpression(varying,true),varying);
for(const z of [1,2])close(evaluate(vgCloudExpression(varying),{x:0,y:2,z}),2*z);
assert.equal(vgCloudExpression(integral('abs(t)'),true).primitive(-1,1),null);
assert.equal(vgCloudExpression(integral('1/t'),true).primitive(-1,1),null);
assert.equal(vgCloudExpression(call('sin',ast),true).args[0],ast);
const regular=vgQuadrature;
let evaluations=0;
vgQuadrature=(...args)=>{evaluations++;return regular(...args)};
const grid=vgCloudExpression(integral('sqrt(1+t*t)'));
for(const z of [0,1,2])evaluate(grid,{x:-1,y:2,z});
assert.equal(evaluations,1);
evaluate(grid,{x:-2,y:2});evaluate(grid,{x:-1,y:3});
assert.equal(evaluations,3);
frameTime++;
assert.notEqual(vgCloudExpression(ast,true),prepared);
const canvasStub={getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})})};
const buf=(key,depth=[1,2,3],cutoff=[4,5,6])=>vgRayBuffer(canvasStub,3,1,depth,cutoff,key);
const first=buf('view');
first.ready.fill(1);first.done=3;
for(const a of [first.image.data,first.frontImage.data,first.between])a.fill(1);
const next=buf('view',[1,1,3],[4,5,5]);
assert.equal(first,next);
assert.equal(next.done,1);
assert.deepEqual([...next.ready],[1,0,0]);
for(const a of [next.image.data,next.frontImage.data,next.between])assert.deepEqual([...a],[1,1,1,1,0,0,0,0,0,0,0,0]);
for(let i=0;i<10;i++)assert.equal(buf(String(i)).done,0);
assert.equal(vgRayViews.size,1);
assert.notEqual(buf('view'),first);
`;
new Function('document','assert',math+'\n'+cache+'\n'+run)({getElementById:()=>({getContext:()=>({})})},assert);
console.log('Cloud primitives, general integral fallback, exact memoization and per-ray depth invalidation passed.');
