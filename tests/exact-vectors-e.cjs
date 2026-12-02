
// Run: node tests/exact-vectors-e.cjs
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
let count=0;
const check=(name,ok)=>{if(!ok)throw Error(name);count++};
const parity=(a,b)=>Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(a),Math.abs(b));
const scalar=(raw,want)=>{const a=compiled(raw),out=vgExactScalar(a);check(raw+' actual '+JSON.stringify(out),out?.latex===want);check(raw+' numeric parity',parity(out.approx,evaluate(a,{})));check(raw+' KaTeX',!!window.katex.renderToString(out.latex,{throwOnError:true}));};
for(const [raw,want] of [
 ['e+2e','3e'],['e-e','0'],['e*e','e^{2}'],['e/e','1'],['1/e','e^{-1}'],
 ['e/3','\\frac{e}{3}'],['e*pi','\\pi e'],['sqrt(2)*e','\\sqrt{2}e'],
 ['sqrt(e^2)','e'],['exp(2)','e^{2}'],['ln(e)','1'],['ln(e^3)','3'],
 ['exp(-2)*e^2','1'],['abs(-e)','e'],['(e+e*sqrt(2))/(e+e*sqrt(2))','1'],
 ['sin(pi/5)*e/e','\\frac{\\sqrt{10-2\\sqrt{5}}}{4}'],
 ['1E-4+e','\\frac{1+10000e}{10000}']
])scalar(raw,want);
scalar('2e+2pi','2\\pi+2e');
scalar('e^2+2e+1','1+2e+e^{2}');
scalar('2e-2pi','-2\\pi+2e');
scalar('2E+2pi','200\\pi');
scalar('2e3+e','2000+e');
for(const [source,want] of [
 ['.5e+2',.5*Math.E+2],['-.5e-2',-.5*Math.E-2],['2e + 2\\pi',2*Math.E+2*Math.PI],
 ['2E-2+e',.02+Math.E],['1.25E+3',1250],
 ['\\sum_{n=1}^{2}2e+5',4*Math.E+5],['\\sum_{n=1}^{2}2E-2+5',5.04]
]){
 const ast=compiled(source),exact=vgExactScalar(ast);
 check(source+' numeric',parity(evaluate(ast,{}),want));
 if(exact)check(source+' exact numeric',parity(exact.approx,want));
}
for(const a of [1,2,5])for(const b of [1,3,7])for(const sign of ['+','-']){
 const raw=a+'e'+sign+b+'pi',want=a*Math.E+(sign==='+'?1:-1)*b*Math.PI;
 const exact=vgExactScalar(compiled(raw));
 check(raw+' numeric parity',parity(evaluate(compiled(raw),{}),want));
 check(raw+' exact answer round trip',parity(evaluate(compiled(exact.latex),{}),want));
}
check('fractional Euler power fallback',vgExactCanonical(compiled('sqrt(e)'))===null);
check('sin(e) fallback',vgExactCanonical(compiled('sin(e)'))===null);
check('undefined with e',vgExactScalar(compiled('e/0'))?.undefined);
expressions=[{id:1,text:'A=<1/3,sqrt(2),e>'},{id:2,text:'B=<2/3,-sqrt(2),2e>'},{id:3,text:'r(t)=<t/3,t^2,e*t>'},{id:4,text:'C=<1,1,0>'},{id:5,text:'D=<0,1,0>'}];rebuildDefinitions();
const angle=parts=>'\\left\\langle '+parts.join(',\\;')+'\\right\\rangle';
const vector=(raw,want)=>{const out=vgExactScalar({k:'exactvector',text:raw});check(raw+' actual '+JSON.stringify(out),out?.latex===angle(want));const num=evalVector(raw,{x:0,y:0,z:0,t:0});check(raw+' parity',num.every((n,i)=>parity(out.approx[i],n)));check(raw+' KaTeX',!!window.katex.renderToString(out.latex,{throwOnError:true}));};
vector('<1/3,sqrt(2),e>',['\\frac{1}{3}','\\sqrt{2}','e']);
vector('<1/2,2/3>',['\\frac{1}{2}','\\frac{2}{3}','0']);
vector('A+B',['1','0','3e']);
vector('2*A',['\\frac{2}{3}','2\\sqrt{2}','2e']);
vector('e*\\hat{i}+2e*\\hat{j}',['e','2e','0']);
vector('2e\\hat{i}+2\\hat{j}',['2e','2','0']);
vector('2E-2\\hat{i}+2\\hat{j}',['\\frac{1}{50}','2','0']);
check('generated scientific notation parses as a numeric literal',evaluate(compiled(vgNumberText(2e-12)),{})===2e-12);

vector('cross(C,D)',['0','0','1']);
vector('C CROSS D',['0','0','1']);
vector('\\hat{C}',['\\frac{\\sqrt{2}}{2}','\\frac{\\sqrt{2}}{2}','0']);
vector('r(3/2)',['\\frac{1}{2}','\\frac{9}{4}','\\frac{3e}{2}']);
scalar('dot(A,B)','\\frac{-16+18e^{2}}{9}');
scalar('dot(C,D)','1');scalar('norm(C)','\\sqrt{2}');scalar('|C|','\\sqrt{2}');
scalar('C DOT D','1');
const raw='A',value=evalVector(raw,{}),both=vgVectorResultLines(raw,value,{exact:true,decimal:true});
check('both vector formats',both.length===2&&both[0].latex==='='+angle(['\\frac{1}{3}','\\sqrt{2}','e'])&&both[1].text.startsWith('≈ ⟨'));
check('exact vector only',vgVectorResultLines(raw,value,{exact:true,decimal:false}).length===1&&!!vgVectorResultLines(raw,value,{exact:true,decimal:false})[0].latex);
check('decimal vector only',vgVectorResultLines(raw,value,{exact:false,decimal:true})[0].text.startsWith('≈ ⟨'));
check('both vector toggles off',vgVectorResultLines(raw,value,{exact:false,decimal:false}).length===0);
vector('<sin(1),ln(2),sqrt(e)>',['\\sin\\left(1\\right)','\\ln\\left(2\\right)','\\sqrt{e}']);
const fallback='<sum(n,n,1,3),0,0>';
check('unsupported vector safe fallback',vgExactScalar({k:'exactvector',text:fallback})===null&&vgVectorResultLines(fallback,evalVector(fallback,{}),{exact:true,decimal:false})[0].text.startsWith('≈ ⟨'));
check('zero vector normalization undefined',vgExactScalar({k:'exactvector',text:'\\hat{<0,0,0>}'})?.undefined);
check('variable vector not guessed',vgExactScalar({k:'exactvector',text:'<x,0,0>'})===null);
expressions[0].text='A=<2/3,0,e>';rebuildDefinitions();
check('vector cache invalidates',vgVectorResultLines('A',evalVector('A',{}),{exact:true,decimal:false})[0].latex==='='+angle(['\\frac{2}{3}','0','e']));
return count;
`;
const n=new Function('document','window',math+'\n'+exact+'\n'+formatting+'\n'+tests)({getElementById:()=>({getContext:()=>({})})},w);
console.log(n+' Euler constant, exact vector and display checks passed.');
