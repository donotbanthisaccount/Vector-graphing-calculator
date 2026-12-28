// Run with node tests/vector-operators.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const core=scripts.find(s=>s.includes('function vgRewriteVectorSubscripts('));
const math=core.slice(0,core.indexOf('function addExpr('));
const exact=core.slice(core.indexOf('// Exact scalar arithmetic'),core.indexOf('function refreshValueRows('));
const fmt=core.slice(core.indexOf('const numberSettings='),core.indexOf('function niceIncrement('));
const editor=core.slice(core.indexOf('const easyMathCommands='),core.indexOf('const vgSelectedRows='));
const w={};new Function('window',scripts[0])(w);
const tests=String.raw`
const E=(s,p={})=>evaluate(compiled(s),p);
const near=(a,b)=>Math.abs(a-b)<1e-10;
const same=(a,b)=>a.every((x,i)=>near(x,b[i]));
expressions=[
 {id:1,text:'u=<4,6>'},{id:2,text:'v=<3,4>'},
 {id:3,text:'f(x,y)=x^2+3y'},{id:4,text:'h(x,y)=D_{v} f(x,y)'},
 {id:5,text:'scalarcomp=comp(v,u)'}
];
rebuildDefinitions();
assert(near(E('comp(v,u)'),36/5));
assert(near(E('2+\\operatorname{comp}_{\\vec{v}}(\\vec{u})'),2+36/5));
assert(near(E('scalarcomp'),36/5));
assert.equal(inferKind('comp(<2,0>,<4,6>)'),'value');
assert.equal(E('comp(<-2,0>,<4,6>)'),-4);
for(const p of ['proj(v,u)','\\operatorname{proj}_{\\vec{v}}\\vec{u}','proj_{<3,4>}(u)']){
 assert.equal(inferKind(p),'vector3');
 assert(same(evalVector(p,{}),[108/25,144/25,0]),p);
 assert(same(vgExactScalar({k:'exactvector',text:p}).approx,[108/25,144/25,0]));
}
expressions.push({id:6,text:'\\vec{r}(t)=\\langle 3\\cos(t),3\\sin(t),t/2\\rangle'});
rebuildDefinitions();
const helixProjection='\\operatorname{proj}_{\\vec{r}(\\pi/2)}\\vec{r}(\\pi/3)';
const value=evalVector(helixProjection,{});
const exactProjection=vgExactScalar({k:'exactvector',text:helixProjection});
assert(exactProjection&&!exactProjection.undefined);
assert(same(exactProjection.approx,value));
assert.match(exactProjection.latex,/144\+\\pi\^\{2\}/);
assert(window.katex.renderToString(exactProjection.latex,{throwOnError:true}));
assert.equal(vgVectorResultLines(helixProjection,value,{exact:true,decimal:false})[0].latex,'='+exactProjection.latex);
const reduced=vgExactScalar({k:'exactvector',text:helixProjection},true);
assert.equal(reduced.latex,'\\frac{2}{3\\left(144+\\pi^{2}\\right)}\\left(108\\sqrt{3}+\\pi^{2}\\right)\\left\\langle 0,\\;3,\\;\\frac{\\pi}{4}\\right\\rangle');
assert(same(reduced.approx,value));
assert(window.katex.renderToString(reduced.latex,{throwOnError:true}));
const unitHelix='\\hat{r(1)}';
const expandedUnit=vgExactScalar({k:'exactvector',text:unitHelix});
assert.equal(expandedUnit.latex,'\\left\\langle \\frac{6\\cos\\left(1\\right)}{\\sqrt{37}},\\;\\frac{6\\sin\\left(1\\right)}{\\sqrt{37}},\\;\\frac{1}{\\sqrt{37}}\\right\\rangle');
assert(same(expandedUnit.approx,evalVector(unitHelix,{})));
assert(window.katex.renderToString(expandedUnit.latex,{throwOnError:true}));
const factoredUnit=vgExactScalar({k:'exactvector',text:unitHelix},true);
assert.equal(factoredUnit.latex,'\\frac{2}{\\sqrt{37}}\\left\\langle 3\\cos\\left(1\\right),\\;3\\sin\\left(1\\right),\\;\\frac{1}{2}\\right\\rangle');
assert(same(factoredUnit.approx,evalVector(unitHelix,{})));
assert(window.katex.renderToString(factoredUnit.latex,{throwOnError:true}));
for(const raw of ['(3*sin(1))^2+(3*cos(1))^2','9*cos(1)^2+9*sin(1)^2','(3*cos(1))*(3*cos(1))+(3*sin(1))*(3*sin(1))']){
 assert.equal(vgExactScalar(compiled(raw)).latex,'9',raw);
}
for(const raw of ['4*sin(1)^2+9*cos(1)^2','9*sin(1)^2+9*cos(2)^2']){
 const exact=vgExactScalar(compiled(raw));
 assert.notEqual(exact.latex,'9',raw);assert(near(exact.approx,E(raw)),raw);
}
expressions.at(-1).text='\\vec{r}(t)=\\langle 3\\cos(t),3\\sin(t),\\exp t\\rangle';
rebuildDefinitions();
for(const raw of [helixProjection,'2*proj(r(pi/2),r(pi/3))+<1,0,0>','proj(<0,1,0>,proj(r(pi/2),r(pi/3)))','proj(<ln(2),sqrt(e),1>,<1,2,3>)','cross(r(pi/2),r(pi/3))','\\hat{r(pi/2)}','<cos(pi/32),exp(pi/5),ln(2)>']){
 const numeric=evalVector(raw,{}),result=vgExactScalar({k:'exactvector',text:raw});
 assert(result&&!result.undefined,raw);
 assert(same(result.approx,numeric),raw);
 assert(window.katex.renderToString(result.latex,{throwOnError:true}),raw);
 assert.equal(vgVectorResultLines(raw,numeric,{exact:true,decimal:false})[0].latex,'='+result.latex,raw);
}
const factored=vgExactScalar({k:'exactvector',text:helixProjection},true);
assert(factored.latex.startsWith('\\frac{1}{9+e^{\\pi}}'),factored.latex);
assert(window.katex.renderToString(factored.latex,{throwOnError:true}));
const exponentialProjection=evalVector(helixProjection,{});
assert(same(factored.approx,exponentialProjection));
assert.equal(vgVectorResultLines(helixProjection,exponentialProjection,{exact:true,factor:true})[0].latex,'='+factored.latex);
assert(!vgVectorResultLines(helixProjection,exponentialProjection,{exact:true})[0].latex.startsWith('=\\frac{1}{'));
for(const raw of ['comp(r(pi/2),r(pi/3))','|r(pi/2)|','r(pi/2) DOT r(pi/3)','comp(<ln(2),sqrt(e),1>,<1,2,3>)']){
 const result=vgExactScalar(compiled(raw));
 assert(result&&!result.undefined&&near(result.approx,E(raw)),raw);
 assert(window.katex.renderToString(result.latex,{throwOnError:true}),raw);
}
expressions.push({id:7,text:'\\vec{q}(t)=\\langle \\sin t\\cos t,\\frac{1}{\\ln t},\\sqrt[3]{t^2+t}\\rangle'});
rebuildDefinitions();
const screenshot='\\hat{q(2)}',number=evalVector(screenshot,{});
const compact=vgExactScalar({k:'exactvector',text:screenshot},true);
assert.match(compact.latex,/\\sin\^\{2\}\\left\(2\\right\)\\cos\^\{2\}/);
assert.match(compact.latex,/\\frac\{1\}\{\\ln\^\{2\}/);
assert(!compact.latex.includes('\\cdot'),compact.latex);
assert(same(compact.approx,number));
assert(window.katex.renderToString(compact.latex,{throwOnError:true}));
const sharedPower=vgExactScalar({k:'exactvector',text:'<sin(2)^2/ln(2),sin(2)^3/ln(2),0>'},true);
assert.equal(sharedPower.latex,'\\frac{1}{\\ln\\left(2\\right)}\\sin^{2}\\left(2\\right)\\left\\langle 1,\\;\\sin\\left(2\\right),\\;0\\right\\rangle');
assert(same(sharedPower.approx,evalVector('<sin(2)^2/ln(2),sin(2)^3/ln(2),0>',{})));
assert(vgExactScalar({k:'exactvector',text:'proj(<0,0,0>,r(pi/3))'})?.undefined);
assert.equal(vgExactScalar({k:'exactvector',text:'proj(r(x),r(pi/3))'}),null);
assert(near(vgExactScalar(compiled('comp(v,u)')).approx,36/5));
assert(same(evalVector('proj(<2,0>,<4,6>)+proj(<0,1>,<4,6>)',{}),[4,6,0]));
assert(Number.isNaN(E('comp(<0,0>,<1,2>)')));
assert.throws(()=>evalVector('proj(<0,0>,<1,2>)',{}),/nonzero/);
assert(same(evalVector('proj(<1E-80,0>,<4,6>)',{}),[4,0,0]));
assert.equal(E('D_{<2,1>}(x^2+3y)',{x:4,y:1,z:0}),19);
assert.equal(E('D_{\\vec{v}} f(x,y)',{x:4,y:1,z:0}),36);
assert.equal(E('D_v f',{x:4,y:1,z:0}),36);
assert.equal(E('D_{<0,0>}(x^2+3y)',{x:4,y:1,z:0}),0);
assert.equal(E('D_{<0,0,2>}(z^2)',{x:0,y:0,z:3}),12);
assert.equal(E('h(4,1)'),36);
assert(near(E('directional(x^2+3*y,v)',{x:4,y:1,z:0}),36/5));
assert.equal(inferKind('D_{<2,1>}(x^2+3y^2)'),'scalar2');
assert.equal(E('D_{<x,0>}(x^2)',{x:3,y:0,z:0}),18);
expressions[2].text='f(x,y)=2x^2+3y';rebuildDefinitions();
assert.equal(E('D_v f',{x:4,y:1,z:0}),60);
assert.doesNotThrow(()=>vectorNotationPlain('D_{}{}'));
assert.doesNotThrow(()=>vectorNotationPlain('\\operatorname{proj}_{\\vec{v}}{}'));
for(const {symbol,snippet,offset} of vgVectorOperatorTemplates){
 assert(window.katex.renderToString(snippet,{throwOnError:true}));
 const input={value:snippet,selectionStart:offset,selectionEnd:offset,closest:()=>null,setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b},dispatchEvent(){}};
 assert(easyMathStructuralKey(input,'Tab'));
 if(symbol==='Dᵥ'){
  assert.equal(input.value,'D_{\\hat{}}{}');
  assert.equal(input.selectionStart,offset+'\\hat{'.length);
 }else assert.equal(input.selectionStart,snippet.length-1);
}
// A dot product stays scalar when entered as the right side of an equation.
const field={id:101,text:'\\vec{F}(x,y)=\\left\\langle -y,x\\right\\rangle'};
const projection='y=\\vec{F}(x,y)\\cdot \\hat{\\jmath}';
expressions=[field,{id:102,text:projection},{id:103,text:'G(x,y,z)=<y,z,x+y>'}];
rebuildDefinitions();
assert.equal(inferKind(field.text),'field2');
for(const eq of [projection,'y=\\hat{j}·F(x,y)','y=dot(F(x,y),\\hat{j})','y=<-y,x>⋅\\hat{j}']){
 assert.equal(inferKind(eq),'func2',eq);
 assert.equal(E(eq,{x:3}),3);
 assert.equal(E(eq,{x:-2}),-2);
}
assert.equal(inferKind('z=G(x,y,z)·\\hat{k}'),'surface');
assert.equal(E('z=G(x,y,z)·\\hat{k}',{x:2,y:4}),6);
assert.equal(inferKind('y=F(x,y)·\\hat{i}'),'implicit2');
assert.equal(E('F(y,x)·\\hat{i}',{x:2,y:4}),-2);
assert.equal(inferKind('z=F(x,y)·<1,2>'),'surface');
assert.equal(E('z=F(x,y)·<1,2>',{x:2,y:5}),-1);
field.text='F(x,y)=<1/y,x>';rebuildDefinitions();
assert.equal(inferKind(projection),'implicit2');
assert.throws(()=>E(projection,{x:1,y:0}),/Invalid vector component/);
field.text='F(x,y)=<-y,2x>';rebuildDefinitions();
assert.equal(E(projection,{x:3}),6);

// A component containing numerical calculus uses the same argument scope and
// arithmetic in a reusable sampling plan as it does in the vector interpreter.
expressions=[{id:1,text:'v(t)=<\\int_{0}^{t}e^{x^2}dx,\\log_{t^3}{t},\\sqrt{t}>'},
 {id:2,text:'r(t)=<3cos(t),3sin(t),t/2>'},{id:3,text:'f(x)=comp(v(x),r(x))'}];
rebuildDefinitions();
for(const a of [.25, .999, 1.001, 2, 4]){
 const p={x:a,t:7},v=evalVector('v(x)',p),r=evalVector('r(x)',p);
 for(const [expr,value] of [['comp(v(x),r(x))',vgDot(vgProjectionDirection(v),r)],
  ['dot(v(x),r(x))',vgDot(v,r)],['|v(x)|',Math.hypot(...v)]]){
  const ast=compiled(expr),plans=new Map();
  assert(vgPortableScalar(ast,plans)&&plans.size===1,expr);
  assert.equal(evaluate(ast,p),value);
  assert.equal(vgVectorScalar(structuredClone(plans.get(ast.s)),[a]),value);
 }
 assert.equal(E('f('+a+')'),vgDot(vgProjectionDirection(v),r));
}
for(const x of [-1,0,1])assert.throws(()=>E('comp(v(x),r(x))',{x}),/Invalid vector component/);
expressions[0].text='v(t)=<0,t,0>';rebuildDefinitions();
assert.equal(E('f(2)'),3*Math.sin(2));
assert.equal(vgPortableScalar(compiled('comp(proj(v(x),r(x)),r(x))'),new Map()),false);
assert(near(E('comp(proj(v(x),r(x)),r(x))',{x:2}),3*Math.sin(2)));
`;
new Function('document','window','assert',math+'\n'+editor+'\n'+exact+'\n'+fmt+'\n'+tests)({getElementById:()=>({getContext:()=>({})})},w,assert);
console.log('Vector component, projection, directional derivative and editor template checks passed.');
