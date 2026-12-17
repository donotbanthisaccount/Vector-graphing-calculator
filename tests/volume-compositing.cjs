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
