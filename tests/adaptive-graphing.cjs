// Run: node tests/adaptive-graphing.cjs
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
for(const script of scripts)new Function(script);
const core=scripts.find(s=>s.includes('function vgAdaptiveGraphSegments('));
const take=(a,b)=>core.slice(core.indexOf(a),core.indexOf(b,core.indexOf(a)+1));
// Include the IIFE prefix's strict mode and globals, like the other tests.
const prefix=core.slice(0,core.indexOf('function addExpr('));
const curve=take('function curveDomain(', '// Render the intersection of a spatial parametric curve');
const graph=take('function vgAdaptiveGraphSegments(', '// Integer powers and quotients');
const validation=take('function validateProject(', "$('saveProject').onclick=");
const tests=String.raw`
let count=0;
const check=(name,ok)=>{if(!ok)throw Error(name);count++;};
let domainBounds=[-10,10];
const plotBounds=()=>domainBounds;
const project2=(x,y)=>[CW/2+x*40,CH/2-y*40],project3=(x,y,z)=>[CW/2+x*40,CH/2-y*40,z];
function scopeSample(fn,valid=()=>true){return sx=>{const y=fn(sx);return {sx,sy:y,y,x:sx,valid:Number.isFinite(y)&&valid(sx)}}}
const peak=vgAdaptiveGraphSegments(scopeSample(x=>300-200*Math.exp(-Math.pow((x-101)/.8,2))),200,600);
check('narrow peak is resolved',peak.some(s=>s.some(p=>p.sy<110)));
const pole=101.37;
const hyper=vgAdaptiveGraphSegments(scopeSample(x=>300+80/(x-pole)),200,600);
check('pole never bridged',!hyper.some(([a,b])=>a.sx<pole&&b.sx>pole));
const jump=vgAdaptiveGraphSegments(scopeSample(x=>x<101.37?100:300),200,600);
check('jump never bridged',!jump.some(([a,b])=>a.sy!==b.sy));
let calls=0;
const line=vgAdaptiveGraphSegments(scopeSample(x=>{calls++;return 100+2*x}),200,600);
check('straight function continuous',line.length===50&&line[0][0].sx===0&&line.at(-1)[1].sx===200);
check('bounded straight samples',calls<=205);
const restricted=vgAdaptiveGraphSegments(scopeSample(x=>100,x=>x>101.37),200,600);
check('domain transition retained',restricted.some(([a,b])=>!a.valid&&b.valid));
const island=vgAdaptiveGraphSegments(scopeSample(x=>100,x=>x>100.5&&x<101.5),200,600);
check('narrow valid island retained',island.some(([a,b])=>a.valid&&b.valid));
const clipped=vgClipGraphSegment([0,-1000],[100,1000],600);
check('viewport clipping',clipped&&clipped[0][1]===-24&&clipped[1][1]===624);
check('offscreen clipping',vgClipGraphSegment([0,-100],[100,-50],600)===null);
CW=800;CH=600;
const tuple=text=>({text});
const affine=tuple('r(t)=<t,0,0>');expressions=[{...affine,id:1}];rebuildDefinitions();
check('affine certified',compiledCurveEvaluator(affine).vgAffine===true);
const straight=curveSegments(affine,true);
check('long affine line drawn',straight.length===1&&Math.abs(straight[0][1][0]-straight[0][0][0])>700);
const cubic=tuple('r(t)=<t,t*t*t,0>');expressions=[{...cubic,id:1}];rebuildDefinitions();
check('cubic not affine',!compiledCurveEvaluator(cubic).vgAffine);
const nonlinear=curveSegments(cubic,true);
check('cubic drawn with multiple segments',nonlinear.length>1&&nonlinear.some(([a,b])=>Math.abs((b[0]-a[0])-(a[1]-b[1]))>1));
const reciprocal=tuple('r(t)=<t,1/t,0>');expressions=[{...reciprocal,id:1}];rebuildDefinitions();
check('singular center does not poison curve bounds',curveDomain(reciprocal,true).every(Number.isFinite));
check('singular curve has visible segments',curveSegments(reciprocal,true).length>0);
check('singular curve does not bridge zero',!curveSegments(reciprocal,true).some(([a,b])=>a[0]<CW/2&&b[0]>CW/2));
check('small nonzero slopes clip',clipParametricSegment([0,0,0],[1e-13,0,0],true)!==null);
const plane=tuple('r(t)=<t,t*t,0>');expressions=[{...plane,id:1}];rebuildDefinitions();
check('planar curve certified',compiledCurveEvaluator(plane).vgZeroZ===true);
const notPlane=tuple('r(t)=<t,0,t*(t-1)*(t+1)*(t-2.371)>');expressions=[{...notPlane,id:1}];rebuildDefinitions();
check('four coincident zeros do not prove planar',!compiledCurveEvaluator(notPlane).vgZeroZ);
const doc={format:'VectorGraph project',version:1,workspace:{expressions:[{id:1,text:'y=x',color:'#123456',show:true}],constants:[],mode:'2d',view:{pan:{x:0,y:0,z:0},scale:1},numberSettings:{exact:true,decimal:false},renderModes:{lines:'gpu'},settingBindings:{quality:'42'}}};
check('valid workspace unchanged',validateProject(doc)===doc.workspace);
for(const bad of [{view:{pan:{x:'Infinity'}}},{quality:'bad'},{renderModes:{lines:'invalid'}},{settingBindings:{quality:{}}},{view:[]}]){
 let rejected=false;try{validateProject({...doc,workspace:{...doc.workspace,...bad}})}catch{rejected=true;}check('invalid workspace rejected '+JSON.stringify(bad),rejected);
}
return count;
`;
const n=new Function('document',prefix+'\n'+curve+'\n'+graph+'\n'+validation+'\n'+tests)({getElementById:()=>({getContext:()=>({})})});
console.log(n+' adaptive graphing, curve geometry and project validation checks passed.');
