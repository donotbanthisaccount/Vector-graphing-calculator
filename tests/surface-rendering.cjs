// Run with node tests/surface-rendering.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const core=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).find(s=>s.includes('function surfaceMesh('));
const take=(a,b)=>core.slice(core.indexOf(a),core.indexOf(b,core.indexOf(a)+1));
const math=core.slice(0,core.indexOf('function addExpr('));
const projection=take('let lastUnitKey=','function line(');
const surfaces=take('function vgClampSize(','function drawPolygon(')+take('function clipParametricSegment(','// Parse a vector once');
const parametric=take('const curveEvaluatorCache=', 'function curveSegments(');
const roots=take('function zeroSetAST(','function vgImplicitGrid(');
const explicitSampling=take('function vgAdaptiveGraphSegments(','function vgFunctionGraph(');
const implicit=take('const implicitMeshCache=','function vgSpatialLimitAxis(');
const inequality=take('function vgRegionMargin(','// Adaptive screen-space');
const fieldBounds=take('function vgSpatialLimitAxis(','function constantFieldValue(')+
 take('function constantFieldValue(','// GPU 2D rasterization:')+
 take('function vgVolumeTransfer(','function drawVolumeSceneCPU(')+
 take('function gpuNumber(','function shaderCreate(');
// Exercise the expressions used by the world-space shader with the same
// camera inputs as project3(). Both paths must agree for depth occlusion.
const vertex=take('if(uWorld){','  vColor=vec4(uMaterial.rgb*aEdge');
const expressions=[...vertex.matchAll(/float (\w+)=([^;]+);/g)].map(([,name,expr])=>
 `const ${name}=${expr.replace('max(', 'Math.max(')};`);
const focal=core.match(/gl\.uniform2f\(U\.uCamera,([^,]+),cameraDistance\)/)[1];
const clipScale=vertex.match(/gl_Position=vec4\(([^*]+\*uCamera.x)\*vec2\(side,up\)/)[1];
const shaderProjection=`
function shaderProjection(p){
 const [x,y,zWorld]=p.map((v,i)=>(v-pan['xyz'[i]])/viewHalf('xyz'[i]));
 const aPosition={x,y},aDepth=zWorld;
 const [cy,sy,cp,sp]=[Math.cos(yaw),Math.sin(yaw),Math.cos(pitch),Math.sin(pitch)];
 const uRotation={x:cy,y:sy,z:cp,w:sp},uCamera={x:${focal},y:cameraDistance};
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 ${expressions.join('\n ')}
 const screenScale=(${clipScale})/(2*ray);
 return [CW/2+side*screenScale,CH/2-up*screenScale,z];
}
`;
const tests=String.raw`
const entry=text=>({text});
const near=(a,b,tolerance=1e-8)=>Math.abs(a-b)<tolerance;
const inside=p=>p.every((v,i)=>v>=bounds('xyz'[i])[0]-1e-8&&v<=bounds('xyz'[i])[1]+1e-8);
const points=mesh=>mesh.polygons.flatMap(({p})=>p);
for(const [text,kind,check] of [
 ['z=x+y','surface',([x,y,z])=>near(z,x+y)],
 ['2x+y+z=1','implicit3',([x,y,z])=>near(2*x+y+z,1)],
 ['z=0','surface',([x,y,z])=>near(z,0)],
 ['y=x','func2',([x,y])=>near(x,y)],
 ['x=1','implicit2',([x])=>near(x,1)]
]){
 const e=entry(text),mesh=surfaceMesh(e,kind,true);
 assert(mesh.plane && mesh.polygons.length===1,text+' has one planar face');
 assert(points(mesh).every(p=>inside(p)&&check(p)),text+' is clipped to the box');
 yaw=.15;pitch=.85;
 assert.equal(surfaceMesh(e,kind,true),mesh,text+' orbit reuses the mesh');
}
assert.equal(surfaceMesh(entry('z=100'),'surface',true).polygons.length,0);
assert.equal(surfaceMesh(entry('x+y+z=18'),'implicit3',true).polygons.length,0);
const curved=surfaceMesh(entry('z=x^2-y^2'),'surface',true);
assert(!curved.plane&&curved.polygons.length>1);
const stripEntry=entry('y=sin(x)-5');
const strip=surfaceMesh(stripEntry,'func2',true);
assert(!strip.plane&&strip.gridStyle===2&&strip.polygons.length>1,'Curved extrusions use the world-space surface path');
assert(points(strip).every(inside));
assert(strip.polygons.every(({p})=>p[0][2]===bounds('z')[0]&&p[3][2]===bounds('z')[1]),'Each strip spans the visible Z range');
assert.deepEqual(surfaceMesh(stripEntry,'func2',false).polygons,strip.polygons,'Canvas and WebGL share the extrusion mesh');
const visibleStrip=surfaceMesh({...stripEntry,_vgDomain:vgPredicate('x>0')},'func2',true);
assert(points(visibleStrip).length&&points(visibleStrip).every(p=>p[0]>0),'Extrusion preserves restrictions');

// A shifted view puts the pole between samples instead of directly on one.
pan.x=.123;
for(const [text,pole,signed] of [
 ['1/x',0,true],['y=1/x',0,true],['y=2/(x-.137)',.137,true],
 ['y=1/(x-.137)^2',.137,false],['y=(x-.137)/(x-.137)',.137,false],
 ['y=x^0',0,false],['y=tan(x)',Math.PI/2,false],
 ['y=\\sqrt[-3]{x}',0,true],['y=1/\\sqrt[3]{x}',0,true]
]){
 for(const gpu of [true,false]){
  const faces=surfaceMesh(entry(text),'func2',gpu).polygons;
  assert(faces.some(({p})=>p.every(([x])=>x<pole))&&faces.some(({p})=>p.every(([x])=>x>pole)),text+' preserves both sides');
  assert(faces.every(({p})=>p.every(([x])=>x<=pole)||p.every(([x])=>x>=pole)),text+' does not bridge its excluded point');
  if(signed)assert(faces.every(({p})=>p.every(([,y])=>y>0)||p.every(([,y])=>y<0)),text+' has no fake face through y=0');
 }
}
scale=1e5;
for(const [text,zero,shape] of [
 ['\\sqrt[3]{x}',0,'crossing'],['y=\\sqrt[5]{x-.125}',.125,'crossing'],
 ['y=\\sqrt[3]{(x-.125)^2}',.125,'cusp'],['y=\\sqrt{x-.125}',.125,'endpoint']
]){
 pan.x=zero+.0000071;
 const [lo,hi]=bounds('y'),atZero=([x,y])=>near(x,zero)&&y===0;
 for(const gpu of [true,false]){
  const faces=surfaceMesh(entry(text),'func2',gpu).polygons;
  assert(faces.some(({p:[a]})=>atZero(a))&&near(faces.at(-1).p[1][1],hi),text+' reaches the upper face from zero');
  assert(shape==='endpoint'?atZero(faces[0].p[0]):
   faces.some(({p:[,b]})=>atZero(b))&&near(faces[0].p[0][1],shape==='cusp'?hi:lo),text+' retains the real branches at high zoom');
  assert(faces.slice(1).every(({p:[a]},i)=>a.every((v,k)=>near(v,faces[i].p[1][k],1e-12))),text+' extrudes a connected mesh');
 }
}
scale=1;pan.x=.123;
const steps=surfaceMesh(entry('y=floor(x)'),'func2',true).polygons;
assert(steps.length>1&&steps.every(({p})=>p.every(([,y])=>y===p[0][1])),'Step jumps are not extruded as faces');
const implicitReciprocal=surfaceMesh(entry('xy=1'),'implicit2',true).polygons;
assert(implicitReciprocal.length>10&&implicitReciprocal.every(({p})=>p.every(([,y])=>y>0)||p.every(([,y])=>y<0)));
pan.x=0;
const canvasPlane=surfaceMesh(entry('z=x+y'),'surface',false);
assert(!canvasPlane.plane&&canvasPlane.polygons.length>1,'Canvas preserves painter ordering between individual cells');

const e=entry('xyz=1'),mesh=surfaceMesh(e,'implicit3',true);
assert(!mesh.plane&&mesh.polygons.length>100);
assert.equal(mesh.gridStyle,2,'Implicit surfaces have a world-space grid');
const gridMesh=surfaceMesh(entry('0=z'),'implicit3',true);
const gridFace=gridMesh.polygons[0].p,grid=surfaceGridLines(gridFace,gridMesh);
assert.equal(grid.length,2,'A horizontal implicit face gets two grid directions');
function segmentsOnPlane(p,group,i,j){
 const segments=[];
 const path={moveTo:(x,y)=>segments.push([[x,y]]),lineTo:(x,y)=>segments.at(-1).push([x,y])};
 vgTraceGrid(path,p.map(v=>[v[i],v[j],1]),group);
 return segments;
}
const xLines=segmentsOnPlane(gridFace,grid[0],0,1),yLines=segmentsOnPlane(gridFace,grid[1],0,1);
assert(xLines.length&&xLines.every(([[x],[otherX]])=>near(x,otherX)));
assert(yLines.length&&yLines.every(([[,y],[,otherY]])=>near(y,otherY)));
// Projecting a crossing directly must match tracing it on the projected
// edge, even when the two ends have very different camera depths.
const triangle=[[-2,-2,-1],[2,3,1],[-2,0,3]],crossings=[];
const capture=(x,y)=>crossings.push([x,y]);
vgTraceGrid({moveTo:capture,lineTo:capture},triangle.map(v=>project3(...v)),{axis:0,grid:triangle,first:0,last:0});
assert.equal(crossings.length,2);
for(const [i,point] of [[0,[0,.5,0]],[1,[0,1.5,2]]]){
 const screen=project3(...point);
 assert(crossings[i].every((v,k)=>near(v,screen[k])),'Perspective changed the grid crossing');
}
assert(points(mesh).every(([x,y,z])=>near(x*y*z,1,1e-6)),'Implicit vertices are roots');
const vertices=points(mesh);
assert(new Set(vertices).size<vertices.length/2,'Neighboring tetrahedra reuse root vertices');
const positive=surfaceMesh({...e,_vgDomain:vgPredicate('x>0')},'implicit3',true);
const negative=surfaceMesh({...e,_vgDomain:vgPredicate('x<0')},'implicit3',true);
assert(points(positive).length&&points(positive).every(p=>p[0]>0));
assert(points(negative).length&&points(negative).every(p=>p[0]<0));
assert(positive!==negative,'Restrictions have separate cache entries');
const pole=surfaceMesh(entry('1/(x+y+z)=0'),'implicit3',true);
assert.equal(pole.polygons.length,0,'A pole is not accepted as an isosurface');
const excluded=surfaceMesh(entry('x/z=0'),'implicit3',true);
assert(points(excluded).length&&points(excluded).every(p=>p[0]===0&&p[2]!==0),'Reduced zero sets preserve undefined points');


const box=[[-6,6],[-6,6],[-6,6]];
const fieldAst=compiled('f(x,y,z)=sin(x)cos(y)exp(-z^2/9)');
const domain=vgPredicate('x∈(0,1)');
const slabs=vgFieldSampleBoxes(domain,box);
assert.deepEqual(slabs,[[[0,1],[-6,6],[-6,6]]],'Cloud sampling includes the narrow slab');
assert(vgVolumeTransfer(fieldAst,{_vgDomain:domain},slabs).every(v=>v>0&&v<1),'Bounded transfer samples the field inside its interval');
assert.equal(domain.test(vgCoords(0,0)).included,false);
assert.equal(domain.test(vgCoords(.5,0)).included,true);
const unionDomain=vgPredicate('x∈(-2,-1)∪(1,2]∩y>=0');
assert.deepEqual(vgFieldSampleBoxes(unionDomain,box),[[[-2,-1],[-6,6],[-6,6]],[[1,2],[0,6],[-6,6]]]);
assert.deepEqual(vgFieldSampleBoxes(vgPredicate('x<y'),box),[box],'Coupled bounds keep conservative sampling');
const params=new Map();
assert.match(glslDomain(unionDomain,params),/\|\|.*&&.*>=0\.0/);
assert.match(glslDomain(vgPredicate('z∈(-infinity,0]'),params),/uintBitsToFloat/);
assert.throws(()=>glslDomain(vgPredicate('x<3!'),params),/not yet supported/);

const spatial=entry('x>1'),region=vgRegion(spatial.text);
const [inclusive,baseTiles,exclusiveTiles]=inequalityBoundaryMeshes(spatial,region);
assert.equal(inclusive.polygons.length,0);
assert.equal(baseTiles.polygons.length,50);
assert.equal(exclusiveTiles.polygons.length,50);
assert(exclusiveTiles.polygons.every(({p})=>p.length===4&&p.every(([x])=>near(x,1))));
assert.equal(inequalityBoundaryMeshes(spatial,region)[1],baseTiles,'Orbit can reuse the boundary buffers');
const solidRegion=vgRegion('x>=1');
assert.deepEqual(inequalityBoundaryMeshes(entry('x>=1'),solidRegion).map(m=>m.polygons.length),[1,0,0]);
assert(vgUniformRegionBox(vgRegion('x>1 ∩ y<2')));
assert(!vgUniformRegionBox(vgRegion('x>1 ∪ x<-1')));
assert(!vgUniformRegionBox(vgRegion('x^2+y^2+z^2<4')));
const fog=vgSceneVolumes([{entry:{...spatial,color:'#68d6b4',regionOpacity:.3,boundaryOpacity:0},kind:'inequality2',region}],box);
assert.equal(fog.length,1);
assert.equal(fog[0].alpha,.3);
assert.deepEqual(fog[0].scale,[1,1]);
assert.deepEqual(fog[0].colors,[[104,214,180],[104,214,180]]);
assert.equal(vgVolumeLegendRange(fog),0,'Uniform fog is not added to the scalar color legend');
for(const distance of [3.2,9,60]){
 cameraDistance=distance;
 for(const angle of [.2,1.7,3.4]){
  CW=890;CH=580;yaw=angle;pitch=.63;
  for(const p of [[-2,3,4],[5,-3,-2],[0,0,0]]){
   const [x,y,ray]=project3(...p),[sx,sy,depth]=shaderProjection(p);
   assert(near(x,sx)&&near(y,sy)&&near(depth,.5-.5/ray),'GPU surfaces align with Canvas and volume-projected geometry');
  }
 }
}

const customCurve=entry('C(u)=<cos u,sin u,u>');
const surface=entry('S(u,v)=<u,v,uv> \\forall u\\in[10,12]\\cap v\\in[-1,1]');
const cube=entry('V(u,v,w)=<u+v,v,w> \\forall u\\in[0,1]\\cap v\\in[0,1]\\cap w\\in[0,1]');
const collapsed=entry('W(u,v,w)=<u+v,w,sin(u+v)>');
expressions=[customCurve,surface,cube,collapsed];rebuildDefinitions();
assert.equal(inferKind(customCurve.text),'curve3');
assert.equal(inferKind('A(s)=<s,s^2>'),'curve2');
assert.deepEqual(compiledCurveEvaluator(customCurve)({u:0}),[1,0,0]);
assert.equal(inferKind('F(x,y)=<-y,x>'),'field2');
assert.equal(inferKind('F(x,y,z)=<-y,x,z>'),'field3');
assert.equal(inferKind(surface.text),'parametricSurface');
const sheet=vgParametricModel(surface,'parametricSurface');
assert(sheet.polygons.length>0&&sheet.polygons.every(({p})=>p.every(([x,y,z])=>x>=10&&x<=12&&near(x*y,z))));
const polar=entry('S(w,v)=<(v+w)cos(v),(v+w)sin(v)>');
const covered=(model,x,y)=>model.polygons.some(({p:[a,b,c]})=>{
 const edge=(a,b)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]);
 const signs=[edge(a,b),edge(b,c),edge(c,a)];
 return signs.every(n=>n>=0)||signs.every(n=>n<=0);
});
const wide=[[-15,15],[-15,15],[-4,4]];
const polarWide=vgParametricModel(polar,'parametricSurface',wide);
for(const x of [-14,14])for(const y of [-14,14])assert(covered(polarWide,x,y),'An unrestricted polar surface fills the visible plane');
const helicoid=entry('R(u,v)=<v cos u,v sin u,.2u> \\forall v\\in(0,1)');
const helixBox=[[-2.5,2.5],[-2.5,2.5],[-2.5,2.5]];
const helixMesh=vgParametricModel(helicoid,'parametricSurface',helixBox);
const rim=[...new Set(helixMesh.polygons.flatMap(({p})=>p
 .filter(([x,y,z])=>near(Math.hypot(x,y),1)&&Math.abs(z)<=2.5)
 .map(([, ,z])=>z/.2)))].sort((a,b)=>a-b);
assert(rim.length>100,'The outer rim receives enough samples for several smooth turns');
assert(rim.every((u,i)=>i===0||u-rim[i-1]<.24),'No large angular gaps remain on the rim');
assert(helixMesh.polygons.length<=2*quality**2,'Directional refinement stays within the original mesh budget');
assert(points(helixMesh).every(([x,y,z,u,v])=>near(v/quality,Math.hypot(x,y))),'Ruling refinement preserves radial parameter spacing');

const panned=[[61,81],[-37,-17],[-4,4]];
const polarPanned=vgParametricModel(polar,'parametricSurface',panned);
assert.notEqual(polarWide,polarPanned,'A new viewport refits an unbounded surface');
assert.equal(vgParametricModel(polar,'parametricSurface',panned),polarPanned);
for(const x of [62,80])for(const y of [-36,-18])assert(covered(polarPanned,x,y),'Panning does not cut off the polar plane');
const skinny=entry('A(u,v)=<u+v,.000001*v,0>');
const affine=vgParametricModel(skinny,'parametricSurface',panned);
assert(covered(affine,70,-27),'A nearly parallel affine map fits distant portions of the viewport');
const restricted=entry('D(u,v)=<u,v,0> \\forall u\\in[0,2]');
const restrictedSurface=vgParametricModel(restricted,'parametricSurface',wide);
assert(covered(restrictedSurface,1,14)&&!covered(restrictedSurface,3,14),'A finite endpoint still restricts a partially unbounded surface');
const boundedSheet=vgParametricModel(surface,'parametricSurface',panned);
assert.equal(boundedSheet,sheet,'Fully specified parameter domains still reuse the same geometry on pan');
// A tilted parameter grid on a vertical plane exposes missing Z slices,
// unwanted triangle diagonals and UVs lost at a clipping boundary.
const vertical=entry('P(s,t)=<0,s+t,s-t> \\forall s\\in[-5,5]\\cap t\\in[-5,5]');
const cartesianEntry={...vertical,surfaceGrid:'cartesian'};
const verticalModel=vgParametricModel(vertical,'parametricSurface');
const [{mesh:verticalMesh}]=vgParametricFrames(vertical,verticalModel);
assert.equal(vgParametricModel(cartesianEntry,'parametricSurface'),verticalModel,'Grid selection resampled the surface');
assert.equal(vgParametricFrames(cartesianEntry,verticalModel)[0].mesh,verticalMesh,'Grid selection reclipped the mesh');
assert.equal(vgSurfaceGridStyle(verticalMesh,vertical),3,'Use the parameter grid when no choice is saved');
assert.equal(vgSurfaceGridStyle(verticalMesh,cartesianEntry),2);
assert.equal(vgSurfaceGridStyle(mesh,{...vertical,surfaceGrid:'parametric'}),2,'Unrelated surfaces ignore a saved parameter grid');
assert(verticalMesh.polygons.some(({p})=>p.length>3),'Camera box should cut some triangles');
for(const p of points(verticalMesh)){
 const [x,y,z,s,t]=p;
 assert(inside([x,y,z]));
 assert(near(s,quality*((y+z)/2+5)/10)&&near(t,quality*((y-z)/2+5)/10),'Clipping must interpolate parameter coordinates');
}
for(const row of [vertical,cartesianEntry]){
 const style=vgSurfaceGridStyle(verticalMesh,row),seen=new Set();
 for(const {p} of verticalMesh.polygons)for(const group of surfaceGridLines(p,verticalMesh,style)){
  for(const [[y,z],[Y,Z]] of segmentsOnPlane(p,group,1,2)){
   if(near(y,Y)&&near(z,Z))continue;
   const a=style===3?[y+z,y-z]:[y,z],b=style===3?[Y+Z,Y-Z]:[Y,Z];
   const fixed=[0,1].filter(k=>near(a[k],b[k]));
   assert.equal(fixed.length,1,'Every grid segment follows exactly one coordinate');
   seen.add(fixed[0]);
  }
 }
 assert.equal(seen.size,2,'Both families must be visible');
}
assert.equal(inferKind(cube.text),'parametricSolid');
const solid=vgParametricModel(cube,'parametricSolid');
assert(solid.polygons.length>0);
assert(solid.region.test({x:1,y:.5,z:.5}).included);
assert(!solid.region.test({x:.2,y:.8,z:.5}).included,'The volume follows the mapped shape inside its bounding box');
const mappedFog=vgSceneVolumes([{entry:cube,kind:'parametricSolid',region:solid.region}],box);
assert.equal(mappedFog.length,1);
assert.equal(mappedFog[0].uniformBox,false);
assert.equal(vgVolumeLegendRange(mappedFog),0);
const folded=vgParametricModel(collapsed,'parametricSolid');
assert.equal(folded.region,null,'A rank-two map with three inputs has no fog');
assert(folded.polygons.length>0);

const param=entry('z=a+x+t');
expressions=[{id:1,text:'a=1'},param];rebuildDefinitions();
const before=surfaceMesh(param,'surface',true);
assert(points(before).every(([x,y,z])=>near(z,1+x)));
frameTime=2;
const timed=surfaceMesh(param,'surface',true);
assert(timed!==before&&points(timed).every(([x,y,z])=>near(z,3+x)));
expressions[0].text='a=2';rebuildDefinitions();
const changed=surfaceMesh(param,'surface',true);
assert(changed!==timed&&points(changed).every(([x,y,z])=>near(z,4+x)));
pan.x=5;
const moved=surfaceMesh(param,'surface',true);
assert(moved!==changed&&points(moved).every(inside));
quality=65;
assert.notEqual(surfaceMesh(param,'surface',true),moved);

// The worker queue must contain only the newly exposed strips, even if the
// pointer stays down while results arrive. Reversing the pan is a cache hit.
{
 var Worker=function(){},zoomMotion=null;
 implicitJobs.worker={};
 drag={button:2};
 for(const [text,kind] of [['z=sin(x)+cos(y)','surface'],['y=2sin(x)','func2'],['x^2+y^2+z^2=16','implicit3']]){
  pan.x=0;frameTime=0;drag=null;quality=42;
  const e=entry(text),preview=()=>surfaceMesh(e,kind,true,true);
  // Start with the same full mesh the user saw before the first drag.
  if(kind==='implicit3')implicitSurfaceTriangles(e);
  const first=preview(),state=vgNavigationTiles.get(e),original=new Map(state.tiles);
  assert.equal(original.size,1);
  drag={button:2};
  assert(first.polygons.length>0);
  pan.x=.5;
  const overlap=preview();
  assert(points(overlap).every(inside));
  assert.equal(implicitJobs.wanted.size,1);
  assert(points(overlap).length>0);
  assert(points(overlap).every(p=>p[0]<=bounds('x')[1]-.5+1e-8),'exposed strip stays empty before worker response');
  if(kind!=='func2')assert(overlap.polygons.some(face=>first.polygons.includes(face)),'reuse original faces');
  for(const [key,job] of implicitJobs.wanted){
   assert(near(job.box[0][0],bounds('x')[1]-.5));
   assert(job.N[0]<state.cells&&job.N.slice(1).every(n=>n===state.cells));
   job.cache.set(key,vgBuildTile(job.tile,job.ast,job.box,job.N));
  }
  implicitJobs.wanted.clear();
  const filled=preview();
  assert(points(filled).every(inside));
  if(kind!=='implicit3')assert(near(Math.max(...points(filled).map(p=>p[0])),bounds('x')[1]));
  pan.x=0;preview();
  assert.equal(implicitJobs.wanted.size,0);
  assert([...original].every(([key,value])=>state.tiles.get(key)===value));
  frameTime=1;preview();
  assert.notEqual(vgNavigationTiles.get(e),state);
  drag=null;
  const settled=preview();
  assert.equal(preview(),settled);
  drag={button:2};
 }
}
// A scalar heatmap should evaluate a separable operand once per row or
// column. Check every value against the point evaluator, including holes.
{
 const xs=[-13,-2,-0,0,.75,4,30],ys=[-22,-.25,0,7,14];
 expressions=['r(t)=<3cos(t),3sin(t),t/2>','v(t)=<t,2t>','w(t)=<sqrt(t),1/t>'].map(entry);
 constants=[];frameTime=.47;rebuildDefinitions();
 function raster(text,expected){
  const f=compiled(text),sampling=vgHeightSampling(f);
  assert(sampling?.plans?.size,text);
  const point=vgGridEvaluator(f,sampling.plans),before=JSON.stringify(f);
  const original=vgVectorOperand;
  let calls=0,grid=[];
  try{
   vgVectorOperand=(...args)=>{calls++;return original(...args)};
   const sample=vgHeatmapSampler(f,xs,ys);
   grid=ys.map((y,j)=>xs.map((x,i)=>sample(i,j)??NaN));
  }finally{vgVectorOperand=original;}
  if(expected!==undefined)assert.equal(calls,expected,text);
  for(const [j,y] of ys.entries())for(const [i,x] of xs.entries()){
   assert.equal(grid[j][i],point(x,y),text+' at '+x+','+y);
  }
  assert.equal(JSON.stringify(f),before,'canonical AST was mutated');
 }
 const both=xs.length+ys.length;
 raster('f(x,y)=comp(r(x),r(y))',both);
 raster('comp(r(y),r(x))',both);
 raster('dot(r(y),v(x))',both);
 raster('comp(r(x),r(xy))',xs.length+xs.length*ys.length);
 raster('comp(v(x),v(y))',both);
 raster('sin(comp(r(x),r(y)))+2',both);
 raster('comp(w(x),r(y))',both);
 raster('|v(x)|+y',xs.length);
 raster('comp(r(x),r(2))',xs.length+1);
 raster('comp(r(x),r(y+z))',both);
 expressions[0].text='r(t)=<t^2,t/2,t+1>';rebuildDefinitions();
 raster('comp(r(x),r(y))',both);
}
// A basis sum must produce the same portable sampling plan as a tuple.
// Compare the actual sampling worker data against the general vector parser.
{
 const formula='f(x,y)=\\operatorname{comp}_{\\vec{r}(x)}{\\vec{r}(y)}';
 const cases=[
  ['\\hat{i}\\cos{t}+\\hat{j}\\sin{t}+t\\hat{k}','<cos(t),sin(t),t>'],
  ['\\hat{\\imath}\\cos t+\\hat{\\imath}\\sin t+t\\hat{k}','<cos(t)+sin(t),0,t>'],
  ['-2t\\hat{i}+3\\hat{\\jmath}\\sin(t)-\\hat{k}','<-2t,3sin(t),-1>'],
  ['tî+(1-t)ĵ-tî','<t-t,1-t,0>'],
  ['(tî+ĵ)','<t,1,0>'],
  ['3*t*î*cos(t)+ĵ','<3*(t*cos(t)),1,0>'],
  ['\\sqrt{t}\\hat{i}+t\\vec{j}','<sqrt(t),t,0>'],
  ['1/tî-1/tî+ĵ','<1/t-1/t,1,0>'],
  ['\\hat{i}\\int_{0}^{t}e^{u^2}du+t\\hat{j}','<\\int_{0}^{t}e^{u^2}du,t,0>'],
  ['\\hat{i}*(t+1)-\\hat{j}*t','<t+1,-t,0>']
 ];
 for(const [basis,tuple] of cases){
  expressions=[entry('\\vec{r}(t)='+basis),entry('q(t)='+tuple),entry(formula)];
  constants=[];rebuildDefinitions();
  const vector=vgVectorPlan(compiled(formula).s)?.vectors[0];
  assert(vector,basis+' missing basis plan');
  for(const x of [-6.3,.23,1]){
   let original=null;
   try{original=evalVector('r(x)',{x})}catch{}
   assert.deepEqual(vgVectorOperand(vector,{x})?.map(n=>n+0)??null,original?.map(n=>n+0)??null,basis);
  }
  for(const text of [formula,'dot(r(y),r(x))','|r(x)|+y','comp(r(x),r(xy))']){
   const ast=compiled(text),sampling=vgHeightSampling(ast);
   assert.equal(sampling?.plans?.size,1,basis+' missing worker plan for '+text);
   const plans=structuredClone(sampling.plans),sample=vgGridEvaluator(ast,plans);
   const expected=compiled(text.replaceAll('r(', 'q(').replaceAll('\\vec{r}', '\\vec{q}'));
   for(const [x,y] of [[-2,.25],[.7,-1],[0,0],[1,3],[2.5,1.25]]){
    const p=vgCoords(x,y);
    assert.equal(sample(x,y),bounded(expected,p,1e20),basis+' '+text+' at '+x+','+y);
   }
  }
 }
 for(const unsupported of ['î×ĵ','tî+<1,2,3>','î*ĵ','t*i+j']){
  expressions=[entry('\\vec{r}(t)='+unsupported)];rebuildDefinitions();
  assert.equal(vgHeightSampling(compiled(formula)),null,unsupported);
 }
}
// The compiled integrand must see fresh coordinates on every invocation.
// Differential-test the entire kernel against ordinary AST evaluation.
{
 const coordinates=[{x:-1.2,y:2},{x:1,y:-.75},{x:1.3,y:0,e:2},{x:0,y:1}];
 for(const formula of ['e^(u^2)','sin(x*u)+y','cos(u/2)*x-y*u','1/(1+u^2)','max(x,u)']){
  const expr=compiled(formula),ast={k:'integral',expr,variable:'u',low:c(0),high:{k:'v',s:'x'}};
  const before=JSON.stringify(ast);
  for(const p of coordinates){
   const expected=vgQuadrature(u=>evaluate(expr,{...p,u}),0,p.x);
   assert.equal(evaluate(ast,p),expected,formula);
  }
  assert.equal(JSON.stringify(ast),before);
 }
 const calls=[];
 for(const b of [1,-2,3,1]){
  const trace=[];
  vgQuadrature(u=>{trace.push(u);return Math.sin(10*u)},0,b);
  calls.push(trace);
 }
 assert.deepEqual(calls[0],calls.at(-1),'subdivision nodes leaked between different limits');
 assert(vgQuadrature.nodes.length<=2048);
}
// Fast oscillations need extra detail between the user-selected grid points.
// Compare the piecewise linear height to the expression at triangle centroids,
// weighting the error by XY area so small triangles do not bias the result.
{
 const e=entry('f(x,y)=comp(v(x),r(xy))');
 expressions=[entry('v(t)=<\\int_{0}^{t}e^{x^2}dx,\\log_{t^3}{t},\\sqrt{t}>'),
  entry('r(t)=<3cos(t),3sin(t),t/2>'),e];
 constants=[];drag=null;rebuildDefinitions();
 const ast=compiled(e.text),sampling=vgHeightSampling(ast);
 assert.equal(sampling.plans.get(ast.s).vectors[0].cacheAxis,'x');
 const box=[[-8,8],[-8,8],[-8,8]];
 const coarse=heightSurfacePolygons(ast,box,null,42,42,sampling);
 const refined=heightSurfacePolygons(ast,box,null,42,42,{...sampling,zSpan:16});
 const vertices=new Set(refined.flatMap(({p})=>p.map(v=>JSON.stringify(v))));
 for(const {p} of coarse)for(const v of p)assert(vertices.has(JSON.stringify(v)),'missing original vertex');
 const error=faces=>{
  const sample=vgGridEvaluator(ast,sampling.plans);
  let total=0,area=0;
  for(const {p} of faces)for(let j=1;j<p.length-1;j++){
   const a=p[0],b=p[j],c=p[j+1];
   const w=Math.abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/2;
   const [x,y,z]=a.map((v,i)=>(v+b[i]+c[i])/3);
   const exact=sample(x,y);
   if(!Number.isFinite(exact))continue;
   total+=w*(z-exact)**2;area+=w;
  }
  return {area,rms:Math.sqrt(total/area)};
 };
 const base=error(coarse),detail=error(refined);
 console.log('Component surface height errors',base,detail);
 assert(detail.area>=base.area-1e-8&&detail.rms<base.rms/3);
 const wave=compiled('z=3cos(xy)');
 const grid=heightSurfacePolygons(wave,box,null,42,42,{zSpan:16});
 const edges=new Set();
 for(const {p} of grid)for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length];
  const id=JSON.stringify([a,b].sort());
  if(edges.has(id))edges.delete(id);else edges.add(id);
 }
 for(const id of edges){
  const [a,b]=JSON.parse(id);
  assert([0,1].some(i=>a[i]===b[i]&&near(Math.abs(a[i]),8)),'unmatched interior edge '+id);
 }
}
`;
new Function('document','assert',[math,projection,surfaces,parametric,roots,implicit,inequality,fieldBounds,explicitSampling,shaderProjection,tests].join('\n'))({getElementById:()=>({getContext:()=>({})})},assert);
console.log('Surface clipping, implicit roots, cloud bounds, inequalities, extrusions, and parametric maps passed.');
