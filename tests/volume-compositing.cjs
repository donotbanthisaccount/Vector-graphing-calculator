// Run with node tests/volume-compositing.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const take=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
const cube=take('function drawCubeEdges(','function draw3Axes(');
const getEdges=new Function('eye','front',`
 const edges=[],CW=100,CH=100,ctx={save(){},restore(){}},darkGraph=true;
 const cameraRay=()=>({o:eye}),bounds=()=>[-1,1],graphLineColor=()=>'white';
 const project3=(...p)=>p,lineProjected=(a,b)=>edges.push([a,b]);
 ${cube}
 drawCubeEdges(front);
 return edges;
`);
for(const eye of [[4,4,4],[-4,4,-4],[0,0,4],[0,-4,4]]){
 const front=getEdges(eye,true),back=getEdges(eye,false);
 assert.equal(new Set([...front,...back].map(edge=>JSON.stringify(edge))).size,12);
 assert.equal(front.length,[0,4,7,9][eye.filter(Boolean).length]);
 for(const [a,b] of front)assert(a.some((v,i)=>v===b[i]&&v*eye[i]>=1));
}

// The feather of a blue line covers half of a green surface pixel.
// Reversing draw order must leave both depth cutoffs intact.
const sample=new Function('kind','lineDepth','reverse',`
 const CW=5,CH=5,mode='3d',bounds=()=>[-1,1],entryAlpha=()=>1;
 const surface={color:"#00ff00"},line={color:'#0000ff'},segment=[[0,1.5,lineDepth],[5,1.5,lineDepth]];
 const surfaceFrames=new Map([[surface,[{projected:[{p:[[0,0,4],[5,0,4],[5,5,4],[0,5,4]]}],mesh:{opacity:1}}]]]);
 const entries=[{entry:surface,kind:'surface'},{entry:line,kind}];
 if(reverse)entries.reverse();
 const curveSegments=()=>[segment],vgSceneArrows=()=>[segment],arrowSegments=()=>[segment];
 const project3=(...p)=>p,vgLineWeight=()=>2,vgPrefersGPU=()=>true,gpuGeometry={failed:false};
 ${take('function volumeGeometry(','// Scale each sign independently')}
 ${take('function packVolumeDepth(','function drawVolumeSceneGPU(')}
 const geo=volumeGeometry(5,5),strokes=volumeStrokes(entries,surfaceFrames,5,5);
 paintVolumeGeometry(entries,geo,surfaceFrames,false,strokes);
 const data=new Float32Array(100);
 packVolumeDepth(data,geo,strokes);
 return Array.from(data.slice(56,60));
`);
for(const kind of ['field2','field3','curve3','vector3']){
 for(const reverse of [false,true]){
  assert.deepEqual(sample(kind,2,reverse),[4,2,.5,255]);
  assert.deepEqual(sample(kind,5,reverse).slice(0,3),[4,0,0]);
 }
}

// Compare the scanline bounds with a full pixel search. Long, thin faces,
// horizontal and vertical edges and both windings occur during an orbit.
const makeMask=new Function('CW','CH','depthOnly',`
 const mode='3d';
 ${take('function volumeGeometry(','function volumeStrokes(')}
 return volumeGeometry(37,29,undefined,depthOnly);
`);
const faces=[
 [[.5,.5],[35.5,28.5],[35.5,28.51]],
 [[9.5,-4],[9.5,42],[9.5001,1]],
 [[-5,4.5],[45,4.5],[1,4.5001]],
 [[-2,1.5],[14.5,1.5],[14.5,25]],
 [[0,0],[18,12],[36,24]]
];
let seed=144;
function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2**32}
for(let i=0;i<100;i++)faces.push(Array.from({length:3},()=>[random()*54-9,random()*48-9]));
for(const ratio of [1,1.5])for(const face of faces)for(const vertices of [face,[...face].reverse()]){
 const geo=makeMask(37/ratio,29/ratio,false),bare=makeMask(37/ratio,29/ratio,true);
 const points=vertices.map(([x,y],i)=>[x/ratio,y/ratio,.72+i*.31]);
 geo.triangle(...points,.65);bare.triangle(...points,.65);
 const [a,b,c]=points.map(([x,y,t])=>[x*geo.sx,y*geo.sy,t]);
 const area=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
 const expected=new Float32Array(37*29).fill(Infinity);
 if(Math.abs(area)>=1e-9)for(let y=0;y<29;y++)for(let x=0;x<37;x++){
  const u=((b[1]-c[1])*(x+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/area;
  const v=((c[1]-a[1])*(x+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/area,w=1-u-v;
  if(Math.min(u,v,w)>=-1e-6)expected[y*37+x]=1/(u/a[2]+v/b[2]+w/c[2]);
 }
 assert.deepEqual(geo.depth,expected);
 assert.deepEqual(bare.depth,expected);
 assert.deepEqual(geo.coverage,expected.map(t=>Number.isFinite(t)?.65:0));
 assert.equal(bare.coverage,null);
}
