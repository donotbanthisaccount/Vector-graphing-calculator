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
