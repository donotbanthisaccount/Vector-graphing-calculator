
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
