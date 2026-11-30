// Run with node tests/extrema.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const core=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('function vgSpatialExtrema('));
const take=(a,b)=>core.slice(core.indexOf(a),core.indexOf(b,core.indexOf(a)+1));
const math=core.slice(0,core.indexOf('function addExpr('));
const project=take('let lastUnitKey=','function line(');
const extrema=take('const vgExtremaKinds=','let vgExtremaHits=');
const labelButton=take('function vgSyncStyleLabel(','function vgPointOutline(');
const labels=take('function vgExtremumLabelOverride(','function drawExtrema(');
const tests=String.raw`
const entry=(text,extra)=>({text,...extra});
const only=(points,type,coord)=>{
 assert.equal(points.length,1,JSON.stringify(points));
 assert.equal(points[0].type,type);
 assert(points[0].coord.every((v,i)=>Math.abs(v-coord[i])<1e-4),JSON.stringify(points));
};
mode='2d';
only(vgFunctionExtrema(entry('y=(x-1)^2'),'func2'),'Minimum',[1]);
only(vgFunctionExtrema(entry('y=-abs(x-.37)'),'func2'),'Maximum',[.37]);
for(const text of ['y=x','y=4','y=x^3','y=1/x','y=sign(x)']){
 assert.deepEqual(vgFunctionExtrema(entry(text),'func2'),[],text);
}
const wave=vgFunctionExtrema(entry('y=sin(x)'),'func2');
assert(wave.some(p=>p.type==='Maximum')&&wave.some(p=>p.type==='Minimum'));
assert.deepEqual(vgFunctionExtrema(entry('y=x^2',{_vgDomain:vgPredicate('x>1')}),'func2'),[]);
assert.deepEqual(vgFunctionExtrema(entry('y=x^2',{extrema:false}),'func2'),[]);
only(vgFunctionExtrema(entry('x^2-y^2'),'scalar2'),'Saddle',[0,0]);
mode='3d';
const surface=entry('z=(x-1)^2+(y+2)^2');
const minimum=vgFunctionExtrema(surface,'surface');
only(minimum,'Minimum',[1,-2]);
yaw=1.2;pitch=.9;
assert.equal(vgFunctionExtrema(surface,'surface'),minimum,'orbit reuses search results');
only(vgFunctionExtrema(entry('z=-(x+y)^2-2*(x-y)^2'),'surface'),'Maximum',[0,0]);
only(vgFunctionExtrema(entry('z=x*y'),'surface'),'Saddle',[0,0]);
assert.deepEqual(vgFunctionExtrema(entry('z=(x+y)^2'),'surface'),[],'flat ridge has no isolated point');
const ripple=entry('z=2sin(sqrt(x^2+y^2))');
for(const width of [4,6,10,20]){
 span=width;
 only(vgFunctionExtrema(ripple,'surface'),'Minimum',[0,0]);
}
span=10;pan={x:2.2,y:-1.4,z:0};
only(vgFunctionExtrema(ripple,'surface'),'Minimum',[0,0]);
axisZoom.x=1.8;axisZoom.y=.7;
only(vgFunctionExtrema(ripple,'surface'),'Minimum',[0,0]);
axisZoom.x=axisZoom.y=1;
pan={x:0,y:0,z:0};span=6;
only(vgFunctionExtrema(entry('z=-2sin(sqrt(x^2+y^2))'),'surface'),'Maximum',[0,0]);
assert.deepEqual(vgFunctionExtrema(entry('z=(x^2+2y^2-9)^2'),'surface').map(p=>p.type),['Maximum'],'skip the elliptical trough but retain the isolated center');
only(vgFunctionExtrema(entry('z=x^2-.000001*y^2'),'surface'),'Saddle',[0,0]);
const volume=entry('x^2+y^2-z^2');
assert.deepEqual(vgFunctionExtrema(volume,'cloud3'),[]);
only(vgFunctionExtrema({...volume,extrema:true},'cloud3'),'Saddle',[0,0,0]);
only(vgFunctionExtrema(entry('x^2+y^2+(z-2)^2',{extrema:true}),'cloud3'),'Minimum',[0,0,2]);
only(vgFunctionExtrema(entry('-x^2-y^2-z^2',{extrema:true}),'cloud3'),'Maximum',[0,0,0]);
const param=entry('z=(x-a)^2+y^2');
expressions=[entry('a=1'),param];rebuildDefinitions();
only(vgFunctionExtrema(param,'surface'),'Minimum',[1,0]);
expressions[0].text='a=2';rebuildDefinitions();
only(vgFunctionExtrema(param,'surface'),'Minimum',[2,0]);
function save(){}function schedule(){}
const row={},max={type:'Maximum',coord:[-1]},min={type:'Minimum',coord:[1]};
vgToggleExtremumLabel({entry:row,point:max});
vgToggleExtremumLabel({entry:row,point:min});
assert(vgExtremumLabelVisible(row,max)&&vgExtremumLabelVisible(row,min));
assert(vgExtremumLabelVisible(row,{type:'Minimum',coord:[1+1e-8]}),'label survives numerical refinement');
vgToggleExtremumLabel({entry:row,point:max});
assert(!vgExtremumLabelVisible(row,max)&&vgExtremumLabelVisible(row,min));
row.labelVisible=true;delete row.extremaLabelOverrides;
assert(vgExtremumLabelVisible(row,max)&&vgExtremumLabelVisible(row,min));
vgToggleExtremumLabel({entry:row,point:min});
assert(vgExtremumLabelVisible(row,max)&&!vgExtremumLabelVisible(row,min));

`;
new Function('document','assert',[math,project,take('function entryAlpha(','function entryRGBA('),extrema,labelButton,labels,tests].join('\n'))({getElementById:()=>({getContext:()=>({})})},assert);
console.log('Extrema detection, classification, defaults and cache checks passed.');
