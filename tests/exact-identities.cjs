
// Run: node tests/exact-identities.cjs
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
const parity=(a,b,tol=1e-8)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b));
const examples=[
 ['sqrt(3+2sqrt(2))','1+\\sqrt{2}'],
 ['sqrt(5-2sqrt(6))','-\\sqrt{2}+\\sqrt{3}'],
 ['sqrt(2+sqrt(3))','\\frac{\\sqrt{2}+\\sqrt{6}}{2}'],
 ['1/(sqrt(3)+sqrt(2))','-\\sqrt{2}+\\sqrt{3}'],
 ['root(16,3)','2\\sqrt[3]{2}'],
 ['ln(8)-ln(2)','\\ln\\left(4\\right)'],
 ['logb(32,2)','5'],['log_2(32)','5'],['logb(8,4)','\\frac{3}{2}'],
 ['ln(sqrt(e))','\\frac{1}{2}'],['e^ln(5)','5'],
 ['ln(2)+ln(3)','\\ln\\left(6\\right)'],
 ['ln(2^8)','\\ln\\left(256\\right)'],
 ['ln(2)-ln(3)','\\ln\\left(\\frac{2}{3}\\right)'],
 ['ln(8)/ln(2)','3'],
 ['ln(8)/(2ln(2))','\\frac{3}{2}'],
 ['ln(2)+ln(pi)','\\ln\\left(2\\pi\\right)'],
 ['ln((-2)*(-pi))','\\ln\\left(2\\pi\\right)'],
 ['logb(3,2)+logb(5,2)','\\log_{2}\\left(15\\right)'],
 ['ln(3/2)','\\ln\\left(\\frac{3}{2}\\right)'],
 ['ln(3)-ln(2)','\\ln\\left(\\frac{3}{2}\\right)'],
 ['\\int_2^3\\frac{dx}{x}','\\ln\\left(\\frac{3}{2}\\right)'],
 ['ln(12)','\\ln\\left(12\\right)'],
 ['ln(exp(3/2))','\\frac{3}{2}'],['exp(ln(5))','5'],['logb(1/8,2)','-3'],
 ['sin(3)^2+cos(3)^2','1'],['2sin(2)cos(2)','\\sin\\left(4\\right)'],
 ['sin(1)^2-cos(1)^2','-\\cos\\left(2\\right)'],
 ['cos(1)^2-sin(1)^2','\\cos\\left(2\\right)'],
 ['sin(1)*cos(2)+cos(1)*sin(2)','\\sin\\left(3\\right)'],
 ['cos(1)*cos(2)+sin(2)*sin(1)','\\cos\\left(-1\\right)'],
 ['sin(2)/cos(2)','\\tan\\left(2\\right)'],
 ['1-sin(2)^2','\\cos^{2}\\left(2\\right)'],
 ['1+tan(1)^2','\\sec^{2}\\left(1\\right)'],
 ['sin(2)*cos(2)*sin(2)*cos(2)','\\sin^{2}\\left(2\\right)\\cos^{2}\\left(2\\right)'],
 ['(1/ln(2))*(1/ln(2))','\\frac{1}{\\ln^{2}\\left(2\\right)}'],
 ['sin(2)^2*sin(2)^3/sin(2)','\\sin^{4}\\left(2\\right)'],
 ['sin(1)*sin(2)','\\sin\\left(1\\right)\\sin\\left(2\\right)'],
 ['sin(1)*sin(2)+cos(1)*cos(2)','\\cos\\left(-1\\right)'],
 ['(sin(2)^2)^2','\\sin^{4}\\left(2\\right)'],
 ['(ln(2)/cos(2))*(ln(2)/cos(2))','\\frac{\\ln^{2}\\left(2\\right)}{\\cos^{2}\\left(2\\right)}'],
 ['cosh(3/2)^2-sinh(3/2)^2','1'],
 ['asin(sin(2*pi/3))','\\frac{\\pi}{3}'],['asin(sin(7*pi/6))','-\\frac{\\pi}{6}'],
 ['acos(cos(7*pi/6))','\\frac{5\\pi}{6}'],['atan(tan(3*pi/4))','-\\frac{\\pi}{4}'],
 ['asin(sin(5*pi/7))','\\frac{2\\pi}{7}'],['acos(cos(9*pi/7))','\\frac{5\\pi}{7}'],
 ['atan(tan(5*pi/7))','-\\frac{2\\pi}{7}'],['sin(pi/20)^2+cos(pi/20)^2','1']
];
for(const [raw,want] of examples){const a=compiled(raw),r=vgExactScalar(a);check(raw+' exact '+JSON.stringify(r),r?.latex===want);check(raw+' parity',parity(r.approx,evaluate(a,{})));check(raw+' KaTeX',!!window.katex.renderToString(r.latex,{throwOnError:true}));}
for(const [raw,expected] of [
 ['ln(2^8)','8\\ln\\left(2\\right)'],
 ['ln(2)+ln(3)','\\ln\\left(6\\right)'],
 ['ln(4/9)','2\\ln\\left(\\frac{2}{3}\\right)'],
 ['ln(8)/ln(2)','3'],
 ['2ln(2)+2ln(3)','2\\ln\\left(6\\right)']
]){
 const ast=compiled(raw),result=vgExactScalar(ast,true);
 check(raw+' factored '+JSON.stringify(result),result?.latex===expected);
 check(raw+' factored parity',parity(evaluate(compiled(result.latex),{}),evaluate(ast,{})));
}
for(const raw of ['ln((-2)^130)','ln(2)/ln(3)','logb(3,2)+logb(5,3)']){
 const ast=compiled(raw),result=vgExactScalar(ast);
 check(raw+' safe fallback',result&&!result.undefined&&parity(result.approx,evaluate(ast,{})));
}
for(const raw of ['ln(-2)+ln(-3)','ln(2)/ln(1)','logb(2,1)+logb(3,1)']){
 check(raw+' invalid domain',vgExactScalar(compiled(raw))?.undefined);
}
for(const raw of ['1/(1+sqrt(2)+sqrt(3))','1/(sqrt(2)+sqrt(3)+sqrt(5))','ln(1/12)','ln(2*e^3)','ln(8)/ln(2)','ln(e^(2/3))','logb(3,2)','sqrt(7+4sqrt(3))','sqrt(7-4sqrt(3))']){
 const a=compiled(raw),r=vgExactScalar(a);check(raw+' exact',r&&!r.undefined);check(raw+' parity',parity(r.approx,evaluate(a,{})));check(raw+' render',!!window.katex.renderToString(r.latex,{throwOnError:true}));check(raw+' displayed value '+r.latex,parity(evaluate(compiled(r.latex),{}),r.approx));
}
for(const d of [17,34,68,136])for(const k of [-1,1,2,3,5,7,d-1,d+1])for(const fn of ['sin','cos','tan','sec','csc','cot']){
 const raw=fn+'('+k+'*pi/'+d+')',a=compiled(raw),r=vgExactScalar(a);
 check(raw+' constructible '+JSON.stringify(r),r&&!r.undefined&&!/\\(?:sin|cos|tan|sec|csc|cot|pi)\b/.test(r.latex));
 check(raw+' parity',parity(r.approx,evaluate(a,{})));
 check(raw+' display value',parity(evaluate(compiled(r.latex),{}),r.approx,2e-6));
 check(raw+' KaTeX',!!window.katex.renderToString(r.latex,{throwOnError:true}));
}
for(const raw of ['ln(-2)','ln(0)','sqrt(1-2sqrt(2))','atan(tan(pi/2))']){const a=compiled(raw),r=vgExactScalar(a);check(raw+' no finite exact',!r||r.undefined);}
const free='\\sin^{2}{\\theta }-\\cos^{2}{\\theta }';
check('free trig angle produces a symbolic result',inferKind(free)==='symbolic');
for(const raw of [free,'sin(x)^2-cos(x)^2','1-sin(x)^2','2sin(x)cos(x)','sin(x)cos(1)+cos(x)sin(1)','cos(x)cos(1)-sin(x)sin(1)','sin(x)^2+cos(x)^2','1+tan(x)^2','1+cot(x)^2']){
 const ast=compiled(raw),preview=vgTrigPreview(ast);
 check(raw+' offers a symbolic simplification',preview);
 for(const x of [-2,-.3,.1,1.2,6])check(raw+' equivalence at '+x,parity(evaluate(preview,{x,theta:x}),evaluate(ast,{x,theta:x})));
}
check('tangent ratio keeps its pole',Number.isNaN(evaluate(vgTrigPreview(compiled('sin(x)/cos(x)')),{x:Math.PI/2})));
check('graph variables keep their graph',inferKind('sin(x)^2-cos(x)^2')==='func2');
check('unrelated unknown variable remains an error',(()=>{try{inferKind('theta+1');return false;}catch{return true;}})());
check('preview retains holes in sums of squares with a singular argument',vgTrigPreview(compiled('sin(1/x)^2+cos(1/x)^2'))===null);
for(const raw of ['sin(pi)/sin(pi)','(1/ln(1))*(1/ln(1))','1+tan(pi/2)^2']){
 const result=vgExactScalar(compiled(raw));
 check(raw+' preserves undefined domain',!result||result.undefined);
}
for(const [raw] of examples){
 const ast=compiled(raw),result=vgExactScalar(ast);
 check(raw+' exact output round trip '+result.latex,parity(evaluate(compiled(result.latex),{}),evaluate(ast,{})));
}
check('unsupported angle remains symbolic',vgExactScalar(compiled('sin(pi/7)'))?.latex.startsWith('\\sin'));
check('different arguments not collapsed',vgExactScalar(compiled('sin(3)^2+cos(4)^2'))?.latex!=='1');
check('unsupported variable does not cancel',vgExactScalar(compiled('sin(x)^2+cos(x)^2'))===null);
return count;
`;
const n=new Function('document','window',math+'\n'+exact+'\n'+formatting+'\n'+tests)({getElementById:()=>({getContext:()=>({})})},w);
console.log(n+' radical, logarithm and trig identity checks passed.');
