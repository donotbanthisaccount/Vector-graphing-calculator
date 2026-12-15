
// Run: node tests/exact-symbolic.cjs
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
for(const script of scripts)new Function(script);
const w={};new Function('window',scripts[0])(w);
const core=scripts.find(x=>x.includes('function vgExactScalar('));
const math=core.slice(0,core.indexOf('function addExpr('));
const exact=core.slice(core.indexOf('// Exact scalar arithmetic'),core.indexOf('function refreshValueRows('));
const formatting=core.slice(core.indexOf('const numberSettings='),core.indexOf('function niceIncrement('));
const tests=String.raw`
let count=0;const check=(n,ok)=>{if(!ok)throw Error(n);count++};
const parity=(a,b)=>Math.abs(a-b)<=2e-7*Math.max(1,Math.abs(a),Math.abs(b));

expressions=[
 {id:1,text:'\\vec{C}=\\langle t,2t,3t\\rangle \\forall t \\in (0,1)'},
 {id:2,text:'\\vec{L}(u)=\\langle 1+u,2u,0\\rangle \\forall u \\in [0,2]'},
 {id:3,text:'\\vec{N}=\\langle t,t^2,0\\rangle \\forall t \\in [0,1]'},
];rebuildDefinitions();
const line=compiled('\\int_{\\vec{C}} xe^{yz} ds');
const lineExpected=Math.sqrt(14)*Math.expm1(6)/12;
for(const factor of [false,true]){
 const result=vgExactScalar(line,factor);
 check('the reported integral returns an exact radical and exponential',result?.latex.includes('\\sqrt{14}')&&result.latex.includes('e^{6}')&&parity(result.approx,lineExpected));
 check('Exact-only display uses the symbolic line integral',vgScalarResultLines(line,evaluate(line,{}),{exact:true,decimal:false,factor})[0]?.latex==='='+result.latex);
}
check('line integral pulls the denominator outside the sum',
 vgExactScalar(line,true)?.latex==='\\frac{\\sqrt{14}}{12}\\left(-1+e^{6}\\right)');
const trigProduct=compiled('\\sqrt{14}\\left(\\frac{1}{2}\\sin e+\\frac{1}{2}\\cos e\\right)');
const trigFactored=vgExactScalar(trigProduct,true);
check('a product pulls a shared fractional coefficient out of a nested sum',
 trigFactored?.latex==='\\frac{\\sqrt{14}}{2}\\left(\\sin\\left(e\\right)+\\cos\\left(e\\right)\\right)'&&
 parity(trigFactored.approx,evaluate(trigProduct,{})));
check('Factor off preserves the original placement',
 vgExactScalar(trigProduct,false)?.latex?.split("\\frac{1}{2}").length===3);
const mixed=compiled('sin(e)/2-cos(e)/3');
const mixedFactored=vgExactScalar(mixed,true);
check('different denominators use a common rational factor',
 mixedFactored?.latex==='\\frac{1}{6}\\left(3\\sin\\left(e\\right)-2\\cos\\left(e\\right)\\right)'&&
 parity(mixedFactored.approx,evaluate(mixed,{})));
for(const [axis,want] of [['x',1/2],['y',1],['z',3/2]]){
 const component=compiled('\\int_{\\vec{C}} x d'+axis);
 check('named line integral d'+axis,parity(evaluate(component,{}),want)&&parity(vgExactScalar(component)?.approx,want));
}
const reversed=compiled('\\int_{\\langle 1,2,3\\rangle}^{\\langle 0,0,0\\rangle} x dz');
check('reversing the endpoints reverses the sign',parity(evaluate(reversed,{}),-3/2)&&parity(vgExactScalar(reversed)?.approx,-3/2));
const curved=compiled('\\int_{\\vec{N}} x dy');
check('a curved path uses the local coordinate derivative',parity(evaluate(curved,{}),2/3));
const flat=compiled('\\int_{\\vec{N}} 1 dz');
check('a constant coordinate contributes zero',evaluate(flat,{})===0);
const affineLine=vgExactScalar(compiled('\\int_{\\vec{L}} x ds'));
check('affine named curve with an alternate parameter and bounds',parity(affineLine?.approx,4*Math.sqrt(5)));
const endpointLine=vgExactScalar(compiled('\\int_{\\langle 0,0,0\\rangle}^{\\langle 1,2,3\\rangle} x ds'));
check('line integral with explicit vector endpoints',parity(endpointLine?.approx,Math.sqrt(14)/2));
check('curved path retains the numerical fallback',vgExactScalar(compiled('\\int_{\\vec{N}} x ds'))===null);
check('quadratic exponential substitution also works in an ordinary integral',parity(vgExactScalar(compiled('integral(t*exp(6*t^2),t,0,1)'))?.approx,Math.expm1(6)/12));
check('nonproportional multiplier retains the numerical fallback',vgExactScalar(compiled('integral((t+1)*exp(t^2),t,0,1)'))===null);
expressions=[];rebuildDefinitions();
const helix={id:1,text:'\\vec{r}(t)=\\langle 3\\cos(t),3\\sin(t),t/2\\rangle\\forall t\\in(0,1)'};
expressions=[helix];rebuildDefinitions();
const ds='\\int_{\\vec{r}}^{}xyzds',expectedHelix=9*Math.sqrt(37)/32*(Math.sin(2)-2*Math.cos(2));
const graph=compiled(ds+'+y'),originalQuadrature=vgQuadrature;
let integrations=0;
try{
 vgQuadrature=(...args)=>{integrations++;return originalQuadrature(...args)};
 for(const y of [-1,0,2,5])check('free y stays outside the integral',parity(evaluate(graph,{y}),expectedHelix+y));
 check('surface samples reuse the definite integral',integrations===1);
}finally{vgQuadrature=originalQuadrature}
for(const factor of [false,true]){
 const answer=vgExactScalar(compiled(ds),factor);
 check('helix has an exact result',answer?.latex.includes('\\sqrt{37}')&&answer.latex.includes('\\sin')&&answer.latex.includes('\\cos')&&parity(answer.approx,expectedHelix));
}
const dx=ds.replace('ds','dx'),dy=ds.replace('xyzds','zdy');
const helixX=-27/8*(Math.sin(1)+Math.cos(1)-1-Math.sin(3)/3-(Math.cos(3)-1)/9);
const helixY=1.5*(Math.sin(1)+Math.cos(1)-1);
for(const [source,want] of [[dx,helixX],[dy,helixY],[ds.replace('xyzds','xdz'),1.5*Math.sin(1)]]){
 for(const factor of [false,true]){
  const result=vgExactScalar(compiled(source),factor);
  check('exact coordinate integral '+source,result?.latex.includes('\\sin')&&parity(result.approx,want));
 }
}
for(const [tail,want] of [['+zdy',helixX+helixY],['-zdy+xdz',helixX-helixY+1.5*Math.sin(1)],['+(z+1)dy',helixX+helixY+3*Math.sin(1)]]){
 const form=compiled(dx+tail);
 check('coordinate sum '+tail,parity(evaluate(form,{}),want));
 if(tail==='+zdy')check('exact sum of coordinate terms',parity(vgExactScalar(form,true)?.approx,want));
}
check('outside variable after differential sum',parity(evaluate(compiled(dx+'+zdy+y'),{y:7}),helixX+helixY+7));
helix.text=helix.text.replace('3\\cos','2\\cos');rebuildDefinitions();
check('elliptical path has variable speed',vgExactScalar(compiled(ds))===null&&!parity(evaluate(graph,{y:0}),expectedHelix));
expressions=[];rebuildDefinitions();
const examples=[
 ['\\int_{2}^{3}\\cos x dx','\\sin\\left(3\\right)-\\sin\\left(2\\right)'],
 ['integral(cos(x),x,2,3)','\\sin\\left(3\\right)-\\sin\\left(2\\right)'],
 ['integral(cos(x),x,3,2)','\\sin\\left(2\\right)-\\sin\\left(3\\right)'],
 ['integral(sin(x),x,0,1)','1-\\cos\\left(1\\right)'],
 ['integral(e^x,x,1,2)','-e+e^{2}'],
 ['integral(1/x,x,1,2)','\\ln\\left(2\\right)'],
 ['integral(2^x,x,0,1)','\\frac{1}{\\ln\\left(2\\right)}'],
 ['integral(sqrt(x),x,0,1)','\\frac{2}{3}'],
 ['integral(cos(2*x+1),x,0,1)','\\frac{\\sin\\left(3\\right)-\\sin\\left(1\\right)}{2}'],
 ['sin(3)','\\sin\\left(3\\right)'],['ln(2)','\\ln\\left(2\\right)'],
 ['sqrt(e)','\\sqrt{e}'],['sin(pi/7)','\\sin\\left(\\frac{\\pi}{7}\\right)'],
 ['cosh(2)','\\frac{e^{-2}+e^{2}}{2}'],['cosh2','\\frac{e^{-2}+e^{2}}{2}'],
 ['sinh(2)','\\frac{-e^{-2}+e^{2}}{2}'],
 ['tanh(2)','\\frac{-e^{-2}+e^{2}}{e^{-2}+e^{2}}'],
 ['cosh(0)','1'],['sinh(0)','0'],['cosh(2)^2-sinh(2)^2','1'],
 ['sin(pi/6)','\\frac{1}{2}']
];
for(const [raw,want] of examples){
 const a=compiled(raw),out=vgExactScalar(a);check(raw+' exact '+JSON.stringify(out),out?.latex===want);
 check(raw+' parity',parity(out.approx,evaluate(a,{})));
 check(raw+' KaTeX',!!window.katex.renderToString(out.latex,{throwOnError:true}));
}
for(const raw of ['integral(1/x,x,-1,1)','integral(1/x,x,0,1)','integral(x^(-2),x,-1,1)','integral(1/(2*x-1),x,0,1)']){
 const a=compiled(raw);check(raw+' rejects pole',vgExactScalar(a)?.undefined);
 check(raw+' row undefined',vgScalarResultLines(a,vgEvaluateScalarAnswer(a),{exact:true,decimal:true})[0]?.text==='Undefined');
}
for(const raw of ['integral(sin(x^2),x,0,1)','integral(1/(x^2+1),x,0,1)','x','integral(sqrt(x),x,-1,1)'])check('unsupported '+raw,vgExactScalar(compiled(raw))===null);
for(const raw of ['integral(1/x,x,-2,-1)','integral(3*cos(x)+2*sin(x),x,0,1)','integral(exp(3*x-1),x,0,1)','integral(x^(-1/2),x,0,1)','integral(sinh(x),x,0,1)','cosh(1/2)','sinh(pi/3)','tanh(-2)','e^(1/3)','2*sin(3)+ln(2)']){
 const a=compiled(raw),out=vgExactScalar(a);check(raw+' exact '+JSON.stringify(out),out&&!out.undefined);
 check(raw+' parity',parity(out.approx,evaluate(a,{})));check(raw+' KaTeX',!!window.katex.renderToString(out.latex,{throwOnError:true}));
}
const a=compiled('integral(cos(x),x,2,3)'),n=vgEvaluateScalarAnswer(a);
check('exact integral plus decimal',vgScalarResultLines(a,n,{exact:true,decimal:true})[0].latex==='=\\sin\\left(3\\right)-\\sin\\left(2\\right)'&&vgScalarResultLines(a,n,{exact:true,decimal:true})[1].text==='≈ -0.7682');
check('exact only',vgScalarResultLines(a,n,{exact:true,decimal:false}).length===1);
check('decimal only',vgScalarResultLines(a,n,{exact:false,decimal:true})[0].text==='≈ -0.7682');
check('both off',vgScalarResultLines(a,n,{exact:false,decimal:false}).length===0);
const unsupported=compiled('integral(sin(x^2),x,0,1)');check('unsupported stays approximation',vgScalarResultLines(unsupported,evaluate(unsupported,{}),{exact:true,decimal:false})[0].text.startsWith('≈ '));
expressions=[{id:1,text:'cosh2=7'}];rebuildDefinitions();check('defined identifier preserved',vgExactScalar(compiled('cosh2'))?.latex==='7');
return count;
`;
const n=new Function('document','window',math+'\n'+exact+'\n'+formatting+'\n'+tests)({getElementById:()=>({getContext:()=>({})})},w);
console.log(n+' symbolic integration and hyperbolic regression checks passed.');
