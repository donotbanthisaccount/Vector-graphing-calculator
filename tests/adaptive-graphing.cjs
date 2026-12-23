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
const parameterBounds=take('function vgSpatialLimitAxis(', 'function vgFieldSampleEnvelope(');
const branches=take('const vgExplicitBreakCache=', 'function extruded2DPolygons(');
const graph=take('function vgAdaptiveGraphSegments(', 'function vgSyncStyleLabel(');
const planeClip=take('function clipSurfacePolygon(', 'function vgClipPolygon(')+
 take('function clippedSurfacePlane(', 'function implicitSurfaceShade(');
const renderer=take('const renderDefaults=','function setupRenderControls(');
const validation=take('function validateProject(', "$('saveProject').onclick=");
const reorder=take('function vgReorderExpressions(','function vgConnectRowHandle(');
const legend=take('function vgSampleLegendRange(','function vgVisibleLegendRange(');
const tests=String.raw`
let count=0;
const check=(name,ok)=>{if(!ok)throw Error(name);count++;};
let domainBounds=[-10,10];
const plotBounds=()=>domainBounds;
const bounds=()=>domainBounds;
let pixelsPerUnit=40;
const screenX=()=>pixelsPerUnit,screenY=()=>pixelsPerUnit;
const project2=(x,y)=>[CW/2+(x-pan.x)*screenX(),CH/2-y*40],project3=(x,y,z)=>[CW/2+x*40,CH/2-y*40,z];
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
const reciprocalProfile=vgExplicitBranches(compiled('y=1/x'));
check('reciprocal continuity is certified on separate sides',reciprocalProfile.continuous&&reciprocalProfile.roots.has(0));
check('unknown tangent poles retain conservative sampling',!vgExplicitBranches(compiled('y=tan(x)')).continuous);
check('jump functions retain conservative sampling',!vgExplicitBranches(compiled('y=floor(x)')).continuous);
const steep=vgAdaptiveGraphSegments(sx=>{
 const x=sx-100.131,sy=300-10/x;
 return {sx,sy,valid:x!==0,breakpoint:x===0};
},200,600,[100.131],{continuous:true});
check('a steep branch reaches both viewport edges',steep.flat().some(p=>p.sy<0)&&steep.flat().some(p=>p.sy>600));
check('geometric sampling does not join across a certified pole',steep.every(([a,b])=>(a.sx-100.131)*(b.sx-100.131)>0));
const overshoot=vgAdaptiveGraphSegments(scopeSample(x=>200*x+8000*x*(.5-x)),.5,600,[],{continuous:true});
check('near-vertical chords retain overshoots beyond their endpoints',overshoot.flat().some(p=>p.sy>500));
for(const [text,zero,shape] of [
 ['\\sqrt[3]{x}',0,'crossing'],['y=\\sqrt[5]{x-.125}',.125,'crossing'],
 ['y=sin(\\sqrt[3]{2*x-.25})',.125,'crossing'],['y=\\sqrt[3]{(x-.125)^2}',.125,'cusp'],
 ['y=\\sqrt{x-.125}',.125,'endpoint'],['y=(x-.125)^(1/3)',.125,'endpoint']
]){
 pixelsPerUnit=1e7;pan.x=zero+.00000371;
 const sx=CW/2+(zero-pan.x)*screenX(),sy=CH/2;
 const {segments,ends}=vgFunctionGraph(tuple(text),false);
 const atZero=([x,y])=>x===sx&&y===sy;
 check(text+' reaches the top of the view from zero',segments.some(([a])=>atZero(a))&&segments.at(-1)[1][1]<=0);
 check(text+' keeps its left side in the real domain',shape==='endpoint'?atZero(segments[0][0]):
  segments.some(([,b])=>atZero(b))&&(shape==='cusp'?segments[0][0][1]<=0:segments[0][0][1]>=CH));
 check(text+' draws a connected path',segments.slice(1).every(([a],i)=>Math.hypot(a[0]-segments[i][1][0],a[1]-segments[i][1][1])<1e-8));
 check(text+' does not classify the zero as a hole',!ends.length);
}
pan.x=0;pixelsPerUnit=40;

for(const [text,kind,valid] of [
 ['x=2','implicit2',([sx])=>Math.abs(sx-(CW/2+80))<1e-9],
 ['x=ln(2)^2','implicit2',([sx])=>Math.abs(sx-(CW/2+Math.log(2)**2*40))<1e-9],
 ['x+2y=1','implicit2',([sx,sy])=>Math.abs((sx-CW/2)/40+2*(CH/2-sy)/40-1)<1e-9],
 ['y=2','func2',([,sy])=>sy===CH/2-80],
 ['y=3t+2','func2',([sx,sy])=>Math.abs((CH/2-sy)/40-3*(sx-CW/2)/40-2)<1e-9]
]){
 const e=tuple(text),segments=kind==='implicit2'?vgImplicitSegments(e,kind,false):vgFunctionGraph(e,false).segments;
 check(text+' draws one clipped segment',segments.length===1&&segments[0].every(valid));
}
check('3D slices retain their existing contour path',vgImplicitSegments(tuple('x=2'),'implicit2',true).length>1);
check('offscreen vertical line skipped',vgImplicitSegments(tuple('x=100'),'implicit2',false).length===0);
check('nonlinear implicit curves still use contour sampling',vgImplicitSegments(tuple('x^2+y^2=4'),'implicit2',false).length>10);
const boundedLine=vgImplicitSegments(tuple('x=2 \\forall y>0'),'implicit2',false);
check('restricted vertical lines retain their domains',boundedLine.length>1&&boundedLine.flat().every(p=>p[1]<CH/2));

const reciprocalEquation=tuple('xy=1');
const implicitHyperbola=vgImplicitSegments(reciprocalEquation,'implicit2',false);
check('implicit reciprocal has two disconnected branches',implicitHyperbola.length>10&&implicitHyperbola.every(([a,b])=>(a[0]-CW/2)*(b[0]-CW/2)>0));
const sampledCircle=tuple('x^2+y^2=9'),circleContour=vgContourSampler(compiled(sampledCircle.text,'implicit2'),([x,y])=>vgCoords(x,y));
const tileView=[[.7,4.7],[.7,4.7]],shiftedTileView=[[.72,4.72],[.72,4.72]];
const sampleBeforePan=vgTiledContours(sampledCircle,'implicit2',circleContour,null,tileView,64,64,false);
const cachedCells=new Map(vgContourTiles.entries);
const sampleAfterPan=vgTiledContours(sampledCircle,'implicit2',circleContour,null,shiftedTileView,64,64,false);
check('small pans reuse the same implicit tiles',vgContourTiles.entries.size===cachedCells.size&&[...vgContourTiles.entries].every(([key,value])=>cachedCells.get(key)===value));
check('cached curved geometry still follows its equation',[...sampleBeforePan,...sampleAfterPan].length>10&&sampleAfterPan.flat().every(([x,y])=>Math.abs(((x-CW/2)/40)**2+((y-CH/2)/40)**2-9)<1e-5));
drag={button:0};
const exposedView=[[2.2,6.2],[.7,4.7]];
vgTiledContours(sampledCircle,'implicit2',circleContour,null,exposedView,64,64,true);
check('a held pan defers the two new contour tiles',vgContourTiles.pending.size===2&&vgContourTiles.entries.size===cachedCells.size);
while(vgContourTiles.pending.size)vgRefineContourTiles();
vgTiledContours(sampledCircle,'implicit2',circleContour,null,exposedView,64,64,true);
check('the worker-free contour queue reuses completed strips before release',!vgContourTiles.pending.size&&vgContourTiles.entries.size===cachedCells.size+2);
drag=null;
const adjustableCircle=tuple('x^2+y^2=b');
expressions=[{id:1,text:'b=1'}];rebuildDefinitions();
const circleOne=vgImplicitSegments(adjustableCircle,'implicit2',false);
expressions[0].text='b=4';rebuildDefinitions();
const circleTwo=vgImplicitSegments(adjustableCircle,'implicit2',false,true);
check('editing a bound constant invalidates contour tiles',circleOne.length>10&&circleTwo.length>10&&circleTwo.flat().every(([x,y])=>Math.abs(((x-CW/2)/40)**2+((y-CH/2)/40)**2-4)<1e-5));
check('a cold implicit plot queues refinement',vgContourTiles.pending.size>2);
while(vgContourTiles.pending.size)vgRefineContourTiles();
const fullCircle=vgImplicitSegments(adjustableCircle,'implicit2',false,true);
check('incremental refinement restores full detail',vgContourTiles.pending.size===0&&fullCircle.length>circleTwo.length);
const planarSine=vgFunctionGraph(tuple('y=sinx'),true);
check('sine renders as a curve on z=0',planarSine.segments.length>0&&planarSine.segments.every(segment=>segment.every(p=>p[2]===0)));
const planarPole=vgFunctionGraph(tuple('y=1/x'),true);
check('planar curve does not cross the pole',!planarPole.segments.some(([a,b])=>a[0]<CW/2&&b[0]>CW/2));
for(const panX of [0,.03425]){
 pan.x=panX;
 const holeX=CW/2-panX*screenX(),graph=vgFunctionGraph(tuple('y=x^0'),false);
 check('zero-power graph has one open hole',graph.ends.length===1&&graph.ends[0].strict&&Math.abs(graph.ends[0].q[0]-holeX)<1e-9&&graph.ends[0].q[1]===260);
 check('zero-power graph has segments on both sides',graph.segments.some(([a,b])=>b[0]<holeX)&&graph.segments.some(([a,b])=>a[0]>holeX));
 check('zero-power graph does not bridge hole',!graph.segments.some(([a,b])=>a[0]<holeX&&b[0]>holeX));
}
pan.x=0;
const planarHole=vgFunctionGraph(tuple('y=x^0'),true);
check('zero-power graph has open hole in 3D',planarHole.ends.length===1&&planarHole.ends[0].strict&&planarHole.ends[0].q[0]===CW/2);
domainBounds=[1,10];
check('plane outside the plot box is clipped',vgFunctionGraph(tuple('y=sinx'),true).segments.length===0);
domainBounds=[-10,10];
const beforeRenderer=Object.fromEntries(Object.keys(renderDefaults).map(key=>[key,'gpu']));
delete beforeRenderer.depth; // Legacy projects predate separate volume depth controls.
renderModes=vgLoadRenderModes(beforeRenderer);
check('CPU depth is retained unless explicitly changed',renderModes.depth==='cpu');
check('explicit GPU depth survives restore',vgLoadRenderModes({...beforeRenderer,depth:'gpu'}).depth==='gpu');
check('legacy default geometry uses Canvas in 2D',!vgPrefersGPU('axes','2d')&&!vgPrefersGPU('lines','2d'));
check('auto geometry still uses WebGL in 3D',vgPrefersGPU('axes','3d')&&vgPrefersGPU('lines','3d'));
check('heatmaps retain the GPU backend',vgPrefersGPU('heatmap','2d'));
renderModes=vgLoadRenderModes({axes:'cpu',lines:'gpu'});
check('explicit renderer choices override auto',!vgPrefersGPU('axes','3d')&&vgPrefersGPU('lines','2d'));
check('autosave preserves overrides without storing defaults',JSON.stringify(vgRenderOverrides(renderModes))==='{"lines":"gpu","axes":"cpu"}');
expressions=[{id:1,text:'a=1'}];rebuildDefinitions();
check('hole cache starts with the current constant',vgZeroPowerRoots(compiled('y=(x-a)^0')).has(1));
expressions[0].text='a=2';rebuildDefinitions();
check('hole cache updates when a definition changes',vgZeroPowerRoots(compiled('y=(x-a)^0')).has(2));
const lineIntegral='\\int_{\\vec{r}} zds';
const curveRow={id:1,text:'\\vec{r}=\\hat{i}+t\\hat{j}\\forall t\\in(0,1)'};
const surfaceRow={id:2,text:'z=xy'};
expressions=[curveRow,surfaceRow];rebuildDefinitions();
check('bounded vector assignment plots as a curve',inferKind(curveRow.text)==='curve3');
check('surface height along the supplied planar curve',Math.abs(evaluate(compiled(lineIntegral),{})-.5)<1e-9);
check('explicit scalar integrand still works',Math.abs(evaluate(compiled('\\int_{\\vec{r}} xy ds'),{})-.5)<1e-9);
curveRow.text=curveRow.text.replace('(0,1)','(0,2)');rebuildDefinitions();
check('editing the curve domain updates the integral',Math.abs(evaluate(compiled(lineIntegral),{})-2)<1e-9);
surfaceRow.text='z=2xy';rebuildDefinitions();
check('editing the surface updates the integral',Math.abs(evaluate(compiled(lineIntegral),{})-4)<1e-9);
curveRow.text='r(t)=<1,t,1> \\forall t\\in (0,1)';rebuildDefinitions();
check('space curves keep their actual z coordinate',Math.abs(evaluate(compiled(lineIntegral),{})-1)<1e-9);
const custom= {id:3,text:'A(u)=<u,u^2,0> \\forall u\\in[-1,-.5]\\cup [.5,1]'};
expressions=[custom];rebuildDefinitions();
const customSegments=curveSegments(custom,true);
check('a named parameter samples both intervals without joining them',
 customSegments.some(([a])=>a[0]<CW/2)&&customSegments.some(([a])=>a[0]>CW/2)&&
 customSegments.every(([a,b])=>(a[0]-CW/2)*(b[0]-CW/2)>0));
check('a named curve can override its bounds for a coordinate line integral',
 Math.abs(evaluate(compiled('\\int_{A} 1 dx \\forall u\\in[0,2]'),{})-2)<1e-9);
const doc={format:'VectorGraph project',version:1,workspace:{expressions:[{id:1,text:'y=x',color:'#123456',show:true}],constants:[],mode:'2d',view:{pan:{x:0,y:0,z:0},scale:1},numberSettings:{exact:true,decimal:false},renderModes:{lines:'gpu'},settingBindings:{quality:'42'}}};
check('valid workspace unchanged',validateProject(doc)===doc.workspace);
for(const bad of [{view:{pan:{x:'Infinity'}}},{quality:'bad'},{renderModes:{lines:'invalid'}},{settingBindings:{quality:{}}},{view:[]}]){
 let rejected=false;try{validateProject({...doc,workspace:{...doc.workspace,...bad}})}catch{rejected=true;}check('invalid workspace rejected '+JSON.stringify(bad),rejected);
}
const rows=[1,2,3,4,5].map(id=>({id}));
const reordered=(ids,target,after)=>vgReorderExpressions(rows,new Set(ids),target,after).map(e=>e.id).join(',');
check('group drop preserves original row order',reordered([4,2],5,true)==='1,3,5,2,4');
check('group can move upward',reordered([4,5],1,false)==='4,5,1,2,3');
check('drop inside contiguous group is a no-op',reordered([2,3],2,true)==='1,2,3,4,5');
const shiftedRange=vgSampleLegendRange(([x,y,z])=>5+3*x-2*y+z,3);
check('legend uses signed bounds, not a symmetric magnitude',shiftedRange[0]===3&&shiftedRange[1]===9);
const interiorRange=vgSampleLegendRange(([x,y])=>3+(x-.271)**2+(y-.419)**2,2);
check('legend refines an off-grid minimum',Math.abs(interiorRange[0]-3)<1e-10);
const restrictedRange=vgSampleLegendRange(([x,y])=>x>.32?x+y:NaN,2);
check('legend skips points excluded by the domain',Math.abs(restrictedRange[0]-.32)<1e-7&&restrictedRange[1]===2);
check('legend gives zero-width ranges for constant fields',vgSampleLegendRange(()=>5,3).join(',')==='5,5');
// Sampling a composed vector must not re-enter the notation interpreter.
{
 const sources=['A(u)=<sin(u)+cos(2u)+sin(3u)/4,cos(u)+sin(2u),u/3>',
  'B(t)=<cos(t),sin(t),2+cos(t/2)>','P(t)=proj(B(t),A(t))',
  'F(x,y)=<-y,x>','G(x,y)=<x+y,x-y>'];
 expressions=sources.map((text,id)=>({text,id}));rebuildDefinitions();
 const interpreter=evalVector;
 for(const text of [sources[2],'Q(t)=\\operatorname{proj}_{B(t)}A(2t)',
   'Q(t)=-proj(A(t),P(t))','Q(t)=A(2t)+B(t)','H(x,y)=proj(F(y,x),G(x,y))']){
  const fn=compiledCurveEvaluator({text});
  for(const t of [-1,.5,2]){
   const p={x:t,y:3,z:0,t},expected=interpreter(text,p);
   evalVector=()=>{throw Error('Interpreted during sampling '+text)};
   try{check(text+' matches interpreter',fn(p).every((v,i)=>v===expected[i]))}
   finally{evalVector=interpreter}
  }
 }
 const before=compiledCurveEvaluator(expressions[2]);
 expressions[1].text='B(t)=<t,0,0>';rebuildDefinitions();
 const after=compiledCurveEvaluator(expressions[2]);
 check('projection invalidated after editing reference',before!==after&&after({t:1})[1]===0);
 let message='';
 try{after({t:0})}catch(e){message=e.message}
 check('zero reference stays undefined',/nonzero/.test(message));
 expressions=[{id:1,text:'A(t)=proj(<1,2>,A(t))'}];rebuildDefinitions();
 try{compiledCurveEvaluator(expressions[0])({t:1})}catch(e){message=e.message}
 check('recursive projection retains diagnostic',/Circular/.test(message));
}
return count;
`;
const n=new Function('document',prefix+'\n'+curve+'\n'+parameterBounds+'\n'+branches+'\n'+planeClip+'\n'+graph+'\n'+renderer+'\n'+validation+'\n'+reorder+'\n'+legend+'\n'+tests)({getElementById:()=>({getContext:()=>({})})});
console.log(n+' adaptive graphing, curve geometry and project validation checks passed.');
