// Run: node tests/answer-deduplication.cjs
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
let count=0;const check=(name,ok)=>{if(!ok)throw Error(name);count++;};
const both={exact:true,decimal:true},E={exact:true,decimal:false},D={exact:false,decimal:true},off={exact:false,decimal:false};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const scalar=(raw,mode)=>{const a=compiled(raw);return vgScalarResultLines(a,evaluate(a,{}),mode);};
const vector=(raw,mode)=>vgVectorResultLines(raw,evalVector(raw,{x:0,y:0,z:0,t:0}),mode);
check('default answer shows Decimal with Factor enabled',eq(vgRowAnswerSettings({}),{...D,factor:true}));
check('default scalar output is decimal',eq(scalar('ln2+ln3',vgRowAnswerSettings({})),[{text:'≈ 1.7918'}]));
check('per-row answer choices override defaults',eq(vgRowAnswerSettings({exactAnswer:true,decimalAnswer:false}),{...E,factor:true}));
const angle=parts=>'=\\left\\langle '+parts.join(',\\;')+'\\right\\rangle';
for(const [raw,want] of [['1','1'],['0','0'],['-3','-3'],['1/3+2/3','1'],['sin(pi/2)','1'],['sin(3)^2+cos(3)^2','1'],['ln(e)','1'],['sqrt(9)','3']]){
 check(raw+' both one exact line',eq(scalar(raw,both),[{latex:'='+want}]));
 check(raw+' exact only',eq(scalar(raw,E),[{latex:'='+want}]));
 check(raw+' decimal only',eq(scalar(raw,D),[{text:'= '+want}]));
 check(raw+' both off',eq(scalar(raw,off),[]));
}
for(const [raw,parts] of [['\\vec{i}',['1','0','0']],['\\hat{\\imath}',['1','0','0']],['\\hat{j}',['0','1','0']],['\\hat{k}',['0','0','1']],['<0,0,0>',['0','0','0']],['<-2,3,0>',['-2','3','0']],['<1/3+2/3,sqrt(4),0>',['1','2','0']],['cross(<1,0,0>,<0,1,0>)',['0','0','1']]]){
 check(raw+' both one exact line',eq(vector(raw,both),[{latex:angle(parts)}]));
 check(raw+' exact only',eq(vector(raw,E),[{latex:angle(parts)}]));
 check(raw+' decimal only',eq(vector(raw,D),[{text:'= ⟨'+parts.join(', ')+'⟩'}]));
 check(raw+' both off',eq(vector(raw,off),[]));
}
for(const raw of ['1/2','1/3','sqrt(2)','e','sin(3)','sin(pi/20)','99999/100000','1000001','9007199254740993']){
 const lines=scalar(raw,both);check(raw+' distinct representations retained',lines.length===2&&!!lines[0].latex&&lines[1].text.startsWith('≈ '));
}
for(const raw of ['<1/2,0,1>','<1/3,sqrt(2),e>','<99999/100000,0,1>','<1000001,0,0>']){
 const lines=vector(raw,both);check(raw+' distinct vector representations retained',lines.length===2&&!!lines[0].latex&&lines[1].text.startsWith('≈ '));
}
const F={...E,factor:true};
for(const [result,raw] of [[scalar,'2+4*pi'],[vector,'<2,4,6>']]){
 check(raw+' Factor alone leaves the answer hidden',eq(result(raw,{...off,factor:true}),[]));
 check(raw+' Factor keeps decimal-only output',eq(result(raw,{...D,factor:true}),result(raw,D)));
 check(raw+' Factor keeps the same decimal lines when Exact is on',eq(
  result(raw,{...both,factor:true}).filter(line=>line.text),
  result(raw,both).filter(line=>line.text)
 ));
}
check('A saved Factor off setting overrides the default',!vgRowAnswerSettings(JSON.parse(JSON.stringify({factorAnswer:false}))).factor);
check('Factor pulls common integer content out of a sum',eq(scalar('2+4*pi',F),[{latex:'=2\\left(1+2\\pi\\right)'}]));
check('Factor pulls common content out of a vector',eq(vector('<2,4,6>',F),[{latex:'=2\\left\\langle 1,\\;2,\\;3\\right\\rangle'}]));
check('Factor pulls common radical and Euler powers',eq(scalar('2*sqrt(2)*e+4*sqrt(2)*e^2',F),[{latex:'=2\\sqrt{2}e\\left(1+2e\\right)'}]));
check('Factor pulls common symbolic products',scalar('sin(1)*ln(2)+sin(1)*sqrt(e)',F)[0].latex.startsWith('=\\sin\\left(1\\right)'));
check('Factor preserves undefined answers',eq(scalar('1/0',F),[{text:'Undefined'}]));
check('undefined still one line',eq(scalar('1/0',both),[{text:'Undefined'}]));
check('unsupported scalar stays approximation',scalar('integral(sin(x^2),x,0,1)',both)[0].text.startsWith('≈ '));
check('symbolic vector keeps both formats',vector('<sin(1),0,0>',both).length===2);
check('unsupported vector stays approximation',vector('<sum(n,n,1,3),0,0>',both)[0].text.startsWith('≈ '));
numberSettings.decimals=0;
check('rounded noninteger is not deduplicated',scalar('3/2',both).length===2);
check('rounded vector is not deduplicated',vector('<3/2,0,1>',both).length===2);
expressions=[{id:1,text:'A=<1,0,0>'}];rebuildDefinitions();
check('named exact integer vector deduplicated',vector('A',both).length===1);
expressions[0].text='A=<1/3,0,0>';rebuildDefinitions();
check('edited named vector shows two lines',vector('A',both).length===2);
return count;
`;
const n=new Function('document','window',math+'\n'+exact+'\n'+formatting+'\n'+tests)({getElementById:()=>({getContext:()=>({})})},w);
console.log(n+' exact/decimal answer deduplication checks passed.');
