
// Run: node tests/exact-trig-radicals.cjs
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
const parity=(a,b,tol=1e-9)=>Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b));
const radical=out=>out&&!out.undefined&&!/\\(?:sin|cos|tan|sec|csc|cot|pi)\b/.test(out.latex);
const r=vgExactScalar(compiled('sin(pi/20)'));
check('requested nested radical '+JSON.stringify(r),r?.latex==='\\sqrt{\\frac{4-\\sqrt{10+2\\sqrt{5}}}{8}}');
for(const d of [15,20,24,30,40,48,60,80,96,120,160,240,384,480,960,1920,3840]){
 for(const k of [-d-1,-1,0,1,d%2===0?d/2:2,d-1,d,d+1,2*d+1]){
  for(const fn of ['sin','cos','tan','sec','csc','cot']){
   const raw=fn+'('+k+'*pi/'+d+')',a=compiled(raw),out=vgExactScalar(a);
   const singular=(['tan','sec'].includes(fn)&&(2*k-d)%(2*d)===0)||(['csc','cot'].includes(fn)&&k%d===0);
   if(singular){check('undefined '+raw,out?.undefined);continue;}
   check('radicals '+raw+' '+JSON.stringify(out),radical(out));
   check('numeric parity '+raw,parity(out.approx,evaluate(a,{})));
   check('KaTeX '+raw,!!window.katex.renderToString(out.latex,{throwOnError:true}));
   check('actual radical value '+raw+' '+out.latex,parity(evaluate(compiled(out.latex),{}),out.approx,2e-7));
  }
 }
}
for(const raw of ['sin(pi/7)','cos(pi/9)','sin(pi/7680)','sin(1)']){
 const out=vgExactScalar(compiled(raw));check('bounded symbolic fallback '+raw,!!out&&/\\(?:sin|cos)\b/.test(out.latex));
}
check('angle not guessed from decimal',vgExactScalar(compiled('sin(0.15707963267948966)'))?.latex.startsWith('\\sin'));
check('reduced equivalent angles',vgExactScalar(compiled('sin(2*pi/40)'))?.latex===r.latex);
check('negative quadrant',vgExactScalar(compiled('sin(-pi/20)'))?.latex==='-'+r.latex);
check('periodic angle',vgExactScalar(compiled('sin(41*pi/20)'))?.latex===r.latex);
check('pi is scalar',resolvedKind({text:'pi/20'})==='value');
check('pi is not basis product',!looksVector('pi')&&!looksVector('pi/20'));
check('basis products preserved',looksVector('x\\hat{i}')&&looksVector('e*\\hat{i}'));
expressions=[{id:1,text:'a=pi/20'}];rebuildDefinitions();
check('defined exact angle '+JSON.stringify(vgExactScalar(compiled('sin(a)'))),vgExactScalar(compiled('sin(a)'))?.latex===r.latex);
const a=compiled('sin(pi/20)'),n=evaluate(a,{});
check('exact and decimal controls',vgScalarResultLines(a,n,{exact:true,decimal:true})[0].latex==='='+r.latex&&vgScalarResultLines(a,n,{exact:true,decimal:true})[1].text==='≈ 0.1564');
check('exact integral endpoint',radical(vgExactScalar(compiled('integral(cos(x),x,0,pi/20)'))));
return count;
`;
const n=new Function('document','window',math+'\n'+exact+'\n'+formatting+'\n'+tests)({getElementById:()=>({getContext:()=>({})})},w);
console.log(n+' recursive trigonometric radical checks passed.');
