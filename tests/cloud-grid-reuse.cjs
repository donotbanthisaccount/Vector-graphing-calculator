// Exercise the real worker sampling loop with a deterministic interruption clock.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const core=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('function* vgGridPass('));
const math=core.slice(0,core.indexOf('function addExpr(')).replace('const vgOffscreen=','let vgOffscreen=');
const cache=core.slice(core.indexOf('function vgIntegralTile('),core.indexOf('function* vgCloudPass('));
const grids=core.slice(core.indexOf('const vgCloudGrids='),core.indexOf('function installGPUProgram('))
 .replace('return bounded(field,p,Infinity);','evaluations++;return bounded(field,p,Infinity);')
 .replace('item.values[id]=bounded(item.a,p,Infinity);','integrals++;item.values[id]=bounded(item.a,p,Infinity);');
const run=String.raw`
const axisZoom={x:1,y:1,z:1},n=32;
let evaluations=0,integrals=0,uploads=0,tick=0;
const performance={now:()=>tick+=10};
const gl=new Proxy({NO_ERROR:0,getError:()=>0,createTexture:()=>({}),texSubImage3D:()=>uploads++},
 {get:(o,key)=>o[key]??(()=>{})});
vgGridLimits.set(gl,2048);
const integral={k:'integral',variable:'t',low:v('x'),high:v('y'),expr:parse('e^(t^2)')};
const field={k:'o',s:'*',a:v('z'),b:integral};
const box=()=>[...'xyz'].map(a=>[pan[a]-span/(scale*axisZoom[a]),pan[a]+span/(scale*axisZoom[a])]);
const pass=(ast=field)=>vgGridPass({gl,locations:{}},[{gridSize:n,ast}],box(),()=>{});
const render=(ast=field)=>{
 evaluations=integrals=0;
 const it=pass(ast);
 while(!it.next().done){}
 const grid=vgCloudGrids.get(ast);
 assert(!grid.pending&&!grid.cpu.ready&&!grid.cpu.sample);
 assert.equal(grid.cpu.done,grid.cpu.values.length);
 return grid.cpu;
};
function check(ast=field){
 const warm=render(ast),calls=evaluations,ints=integrals;
 const saved=vgCloudGrids.get(ast);
 vgCloudGrids.delete(ast);
 const cold=render(ast);
 assert.equal(evaluations,cold.values.length);
 assert.deepEqual(warm.values,cold.values);
 assert.deepEqual(warm.axes,cold.axes);
 vgCloudGrids.set(ast,saved);
 return {calls,ints,total:cold.values.length};
}
span=3;
const home=render();
assert.equal(evaluations,n**3);assert.equal(integrals,n*n);
assert.equal(render(),home);assert.equal(evaluations,0);assert.equal(uploads,1);
pan.x=.037;
let move=check();
assert.equal(move.calls,n*n);assert.equal(move.ints,n);
pan.x=.05;
assert.equal(check().calls,0,'same world lattice');
pan.z=-.21;
move=check();
assert(move.calls>0&&move.calls<move.total/8);assert.equal(move.ints,0);
pan.y=.57;pan.x=-.19;pan.z=.1;
move=check();assert(move.calls>0&&move.calls<move.total/3);
axisZoom.y=2;
move=check();assert(move.calls>0&&move.calls<move.total*.55);
axisZoom.y=1;
move=check();assert.equal(move.calls,0,'return to earlier CPU grid');assert.equal(move.ints,0);
for(const zoom of [2,1,1.25,1,.8,1]){
 scale=zoom;
 move=check();
 if(zoom===1)assert.equal(move.calls,0,'warm return');
 else assert(move.calls>0&&move.calls<move.total,'missed zoom overlap '+zoom);
}
// Start sampling a disjoint view, then retarget while only a few rows exist.
pan.x=8;vgOffscreen=true;
const it=pass();assert.equal(it.next().value.done,0);
const partial=it.next().value;
assert(partial.done>0&&partial.done<partial.total);
const next=pass();assert.equal(next.next().value.done,partial.done,'orbit during build');
pan.x+=.03;
const progress=pass().next().value;
assert(progress.done>0&&progress.done<=partial.done);
move=check();assert.equal(move.calls,move.total-progress.done);
vgOffscreen=false;
frameTime++;render();assert.equal(evaluations,move.total);assert.equal(vgGridHistory.size,0);
vgDefinitionSignature='edited';render();assert.equal(evaluations,move.total);
// Two partially overlapping views together cover the middle view.
pan={x:0,y:0,z:0};render();
pan.x=1.6;render();pan.x=.8;
assert.equal(check().calls,0,'combine both sides of the pan');
for(let i=1;i<=24;i++){
 pan.x=i*8;render();
 assert(vgGridHistory.size<=5);
}
assert.equal(vgGridHistory.size,5);
pan.x=8*20;render();assert.equal(evaluations,0);
pan.x=8;const evicted=render();assert.equal(evaluations,evicted.total,'evicted disjoint view');
vgPruneCloudGrids();assert.equal(vgCloudGrids.size,0);assert.equal(vgGridHistory.size,0);
// The byte limit is global, including lower-dimensional integral tables.
const one={},two={};
for(const owner of [one,two])for(let i=0;i<2;i++)vgCommitGrid(owner,{bytes:64*1024*1024});
assert.equal(vgGridHistory.size,1);assert.equal([...vgGridHistory.values()][0],two);
vgDropGrid(two);assert.equal(vgGridHistory.size,0);
for(const ast of [parse('sqrt(x)*cos(y*z)'),{...integral,expr:parse('t*z+x')} ]){
 render(ast);pan.y-=.44;
 move=check(ast);assert(move.calls>0&&move.calls<move.total);
 vgPruneCloudGrids();
}
for(const count of [128,256])for(const zoom of [1e-7,.003,.44,.93,1,1.1,1.21,1.75,8,73,1e6]){
 scale=zoom;const target=box(),layout=vgGridLayout(count,target,2048);
 for(const [axis,[lo,hi]] of target.entries()){
  const xs=layout.axes[axis],tol=Math.max(1,Math.abs(lo),Math.abs(hi))*1e-13;
  assert(xs[0]<=lo+tol&&xs.at(-1)>=hi-tol);
  assert(xs.length>=count&&xs.length<=Math.ceil((count-1)*33/32)+2);
  for(let i=1;i<xs.length;i++)assert(xs[i]-xs[i-1]<=(hi-lo)/(count-1)+tol);
 }
 assert.deepEqual(vgGridLayout(count,target,count).size,[count,count,count]);
}
`;
new Function('document','assert',math+'\n'+cache+'\n'+grids+'\n'+run)({getElementById:()=>({getContext:()=>({})})},assert);
console.log('Cloud CPU overlap, quadrature reuse, interruptions, fresh-grid equivalence and sample spacing passed.');
