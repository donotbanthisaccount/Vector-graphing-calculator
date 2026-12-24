
// Run with node tests/easy-math-typing.cjs.
// Simulate the actual Easy Math keyboard helpers, with real KaTeX and
// the actual mathematical parser. No dependencies or browser needed.
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const w={};new Function("window",scripts[0])(w);
const core=scripts.find(s=>s.includes('function vgOperatorExitPosition('));
const math=core.slice(0,core.indexOf("function addExpr("));
const editor=core.slice(core.indexOf("const easyMathCommands="),core.indexOf("function enterExpressionEdit("));
const validation=core.slice(core.indexOf("function validateRow("),core.indexOf("function installMathKeys("));
const test="\nfunction type(keys,initial='',at=initial.length){\n const input={value:initial,selectionStart:at,selectionEnd:at,selectionDirection:'none',closest:()=>null,setSelectionRange(a,b,d='none'){this.selectionStart=a;this.selectionEnd=b;this.selectionDirection=d},dispatchEvent(e){if(e.type==='input'&&!this._easyPaste)mathEditorAutocommands(this)}};\n for(const key of keys)vgEditTransaction(input,()=>{\n  const a=input.selectionStart,b=input.selectionEnd;\n  if(easyFillAccent(input,key)||mathEditorUpgradeCommand(input,key)||easyMathStructuralKey(input,key)||mathEditorShortcut(input,{key,preventDefault(){}}))return;\n  if(key==='ArrowLeft'||key==='ArrowRight'){input._easyAuto=null;const p=easyCursorStep(input.value,a,key==='ArrowLeft'?'left':'right');input.setSelectionRange(p,p);}\n  else if(key==='End'){input._easyAuto=null;input.setSelectionRange(input.value.length,input.value.length)}\n  else if(key==='Backspace'||key==='Delete')applyEasyMathDeletion(input,key);\n  else if(key.length===1){const [lo,hi]=easySelectionRange(input.value,a,b);mathEditorReplace(input,lo,hi,key,1);}\n });\n return input.value;\n}\nconst cases=[\n ['x^2+2x+1','x^{2}+2x+1',9],\n ['x^2+y^2<=4','x^{2}+y^{2}\\\\le 4','inequality2'],\n ['sinx+cosx','\\\\sin{x}+\\\\cos{x}',Math.sin(2)+Math.cos(2)],\n ['sin(x+1)','\\\\sin{(x+1)}',Math.sin(3)],\n ['x^(2+1)','x^{(2+1)}',8],\n ['x^(-2)+1','x^{(-2)}+1',1.25],\n ['x^-2+1','x^{-2}+1',1.25],\n ['x^2-1','x^{2}-1',3],\n ['sinx-cosx','\\\\sin{x}-\\\\cos{x}',Math.sin(2)-Math.cos(2)],\n ['sqrt(9)+1','\\\\sqrt{(9)+1}',Math.sqrt(10)],\n ['sqrt(x+1)','\\\\sqrt{(x+1)}',Math.sqrt(3)],\n ['cbrt(-8)+1','\\\\sqrt[3]{(-8)+1}',-Math.cbrt(7)],\n ['1/2+3','\\\\frac{1}{2+3}',.2],\n ['1/(1+x)','\\\\frac{1}{(1+x)}',1/3],\n ['sin(x^2+1)','\\\\sin{(x^{2}+1)}',Math.sin(5)],\n ['sinx^2+1','\\\\sin{x^{2}}+1',Math.sin(4)+1],\n ['2^3>=4','2^{3}\\\\ge 4','inequality2']\n];\nlet count=0;const check=(name,ok)=>{if(!ok)throw Error(name);count++};\nfor(const [keys,expected,want] of cases){\n const raw=type(keys);check(keys+' source: '+raw,raw===expected);\n check(keys+' KaTeX',!rawLatexSyntaxError(raw));\n const kind=inferKind(raw);\n if(typeof want==='string')check(keys+' kind '+kind,kind===want);\n else check(keys+' evaluation',Math.abs(evaluate(compiled(raw),{x:2,y:1,z:0,t:1})-want)<1e-9);\n}\nconst keep=[\n ['\\\\sum_{n=1}^{2}', '+','\\\\sum_{n=1}^{2+}'],\n ['\\\\int_{0}^{1}', '+','\\\\int_{0}^{1+}'],\n ['\\\\sqrt{x}','+','\\\\sqrt{x+}'],\n ['\\\\frac{1}{x}','+','\\\\frac{1}{x+}'],\n ['x^{}','-','x^{-}']\n];\nfor(const [raw,key,want] of keep)check('preserve '+raw,type([key],raw,raw.length-1)===want);\ncheck('inside explicit trig parentheses',type(['+','1'],'\\\\sin{(x)}',7)==='\\\\sin{(x+1)}');\ncheck('inside existing exponent before remaining text',type(['+'],'x^{23}',4)==='x^{2+3}');\ncheck('manual LaTeX exponent untouched',evaluate(compiled('x^{2+1}'),{x:2})===8);\ncheck('manual LaTeX fraction untouched',evaluate(compiled('\\\\frac{1}{2+3}'),{})===.2);\n\nconst adjacency=[\n ['sinxcosx','\\\\sin{x}\\\\cos{x}',Math.sin(2)*Math.cos(2)],\n ['cosxsinx','\\\\cos{x}\\\\sin{x}',Math.cos(2)*Math.sin(2)],\n ['sinxcosxtanx','\\\\sin{x}\\\\cos{x}\\\\tan{x}',Math.sin(2)*Math.cos(2)*Math.tan(2)],\n ['sinxcos(x)','\\\\sin{x}\\\\cos{(x)}',Math.sin(2)*Math.cos(2)],\n ['sin(x)cos(x)','\\\\sin{(x)}\\\\cos{(x)}',Math.sin(2)*Math.cos(2)],\n ['sin(xcosx)','\\\\sin{(x\\\\cos{x})}',Math.sin(2*Math.cos(2))],\n ['sin(cosx)','\\\\sin{(\\\\cos{x})}',Math.sin(Math.cos(2))],\n ['sin(cosxsinx)','\\\\sin{(\\\\cos{x}\\\\sin{x})}',Math.sin(Math.cos(2)*Math.sin(2))],\n ['sinx^2cosx','\\\\sin{x^{2}}\\\\cos{x}',Math.sin(4)*Math.cos(2)],\n ['sinxsinhx','\\\\sin{x}\\\\sinh{x}',Math.sin(2)*Math.sinh(2)],\n ['sin2cosx','\\\\sin{2}\\\\cos{x}',Math.sin(2)*Math.cos(2)],\n ['sinxcosx+1','\\\\sin{x}\\\\cos{x}+1',Math.sin(2)*Math.cos(2)+1],\n ['sqrt(sinxcosx)','\\\\sqrt{(\\\\sin{x}\\\\cos{x})}',NaN]\n];\nfor(const [keys,want,value] of adjacency){\n const raw=type(keys);check(keys+' source '+raw,raw===want);\n check(keys+' KaTeX',!rawLatexSyntaxError(raw));\n const v=evaluate(compiled(raw),{x:2,y:1,z:0,t:1});\n check(keys+' eval '+v,Number.isNaN(value)?Number.isNaN(v):Math.abs(v-value)<1e-9);\n}\nfor(const raw of ['sinxcosx','sin x cos x','\\\\sin x\\\\cos x','\\\\sin{x}\\\\cos{x}','\\\\sin(x)\\\\cos(x)']){\n check('direct notation '+raw,Math.abs(evaluate(compiled(raw),{x:2})-Math.sin(2)*Math.cos(2))<1e-9);\n}\ncheck('direct grouped nesting',Math.abs(evaluate(compiled('\\\\sin{x\\\\cos{x}}'),{x:2})-Math.sin(2*Math.cos(2)))<1e-9);\ncheck('defined identifier preserved',(()=>{expressions=[{id:1,text:'sinxcosx=7'}];rebuildDefinitions();return evaluate(compiled('sinxcosx'),{})===7})());\n\n\nconst trigPowers=[\n [['sin^2','Tab','x'],'\\\\sin^{2}{x}',Math.sin(2)**2],\n [['sin^2','ArrowDown','x'],'\\\\sin^{2}{x}',Math.sin(2)**2],\n [['sin^2','ArrowRight','x'],'\\\\sin^{2}{x}',Math.sin(2)**2],\n [['cos^2','Tab','x+sin^2','ArrowDown','x'],'\\\\cos^{2}{x}+\\\\sin^{2}{x}',1],\n [['sin^2','ArrowRight','xcos^2','ArrowRight','x'],'\\\\sin^{2}{x}\\\\cos^{2}{x}',Math.sin(2)**2*Math.cos(2)**2],\n [['sin^2','Tab','(x+1)'],'\\\\sin^{2}{(x+1)}',Math.sin(3)**2],\n [['tan^3','Tab','x'],'\\\\tan^{3}{x}',Math.tan(2)**3],\n [['sin^12','Tab','x'],'\\\\sin^{12}{x}',Math.sin(2)**12],\n [['sin^2+1','ArrowDown','x'],'\\\\sin^{2+1}{x}',Math.sin(2)**3],\n [['sin^xy','ArrowRight','x'],'\\\\sin^{xy}{x}',Math.sin(2)**2],\n [['sin^(2+1)','ArrowDown','x'],'\\\\sin^{(2+1)}{x}',Math.sin(2)**3],\n [['sin^2','Tab','(cosx)'],'\\\\sin^{2}{(\\\\cos{x})}',Math.sin(Math.cos(2))**2],\n [['sin^2','Tab','x+1'],'\\\\sin^{2}{x}+1',Math.sin(2)**2+1],\n [['sinh^2','Tab','x'],'\\\\sinh^{2}{x}',Math.sinh(2)**2],\n [['sec^2','Tab','x'],'\\\\sec^{2}{x}',1/Math.cos(2)**2],\n [['sin^2','Tab','x','ArrowUp','3','ArrowDown'],'\\\\sin^{23}{x}',Math.sin(2)**23]\n];\nconst nav=new Set(['Tab','ArrowDown','ArrowRight','ArrowUp','ArrowLeft']);\nfor(const [seq,want,value] of trigPowers){\n const keys=seq.flatMap(k=>nav.has(k)?[k]:[...k]);\n const raw=type(keys);check(seq.join(' ')+' source '+raw,raw===want);check(seq.join(' ')+' KaTeX',!rawLatexSyntaxError(raw));\n check(seq.join(' ')+' eval',Math.abs(evaluate(compiled(raw),{x:2,y:1})-value)<1e-9);\n}\nfor(const [raw,want] of [['sin^2x',Math.sin(2)**2],['\\\\sin^2 x',Math.sin(2)**2],['\\\\sin^{2}x',Math.sin(2)**2],['\\\\sin^{2}{x}',Math.sin(2)**2],['\\\\sin^{2}(x+1)',Math.sin(3)**2],['\\\\sin^{2}(\\\\cos(x))',Math.sin(Math.cos(2))**2],['sin^2xcos^2x',Math.sin(2)**2*Math.cos(2)**2],['2\\\\sin^{2}x',2*Math.sin(2)**2],['\\\\sin^{xy}{x}',Math.sin(2)**2]]){\n check('direct '+raw,Math.abs(evaluate(compiled(raw),{x:2,y:1})-want)<1e-9);\n}\n\n\nconst logs=[\n [['log_2','Tab','x'],'\\\\log_{2}{x}',1],\n [['log_2','ArrowUp','x'],'\\\\log_{2}{x}',1],\n [['log_2','ArrowRight','x'],'\\\\log_{2}{x}',1],\n [['log_12','Tab','x'],'\\\\log_{12}{x}',Math.log(2)/Math.log(12)],\n [['log_2+1','Tab','x'],'\\\\log_{2+1}{x}',Math.log(2)/Math.log(3)],\n [['log_xy','Tab','x'],'\\\\log_{xy}{x}',1],\n [['log_2','Tab','(x+1)'],'\\\\log_{2}{(x+1)}',Math.log2(3)],\n [['log_2','Tab','x+1'],'\\\\log_{2}{x}+1',2],\n [['log_2','Tab','x','ArrowDown','3','ArrowUp'],'\\\\log_{23}{x}',Math.log(2)/Math.log(23)],\n [['log_2','Tab','xcosx'],'\\\\log_{2}{x}\\\\cos{x}',Math.cos(2)],\n [['log_2','Tab','xlog_2','Tab','x'],'\\\\log_{2}{x}\\\\log_{2}{x}',1],\n [['log_2','Tab','(sinx+2)'],'\\\\log_{2}{(\\\\sin{x}+2)}',Math.log2(Math.sin(2)+2)],\n [['log_2','Tab','x^2'],'\\\\log_{2}{x^{2}}',2],\n [['log_10','Tab','100'],'\\\\log_{10}{100}',2]\n];\nfor(const [seq,want,value] of logs){\n const keys=seq.flatMap(k=>nav.has(k)?[k]:[...k]);\n const raw=type(keys);check(seq.join(' ')+' source '+raw,raw===want);\n check(seq.join(' ')+' KaTeX',!rawLatexSyntaxError(raw));\n check(seq.join(' ')+' eval',Math.abs(evaluate(compiled(raw),{x:2,y:1})-value)<1e-9);\n}\nfor(const [raw,want] of [['\\\\log_2 x',1],['\\\\log_{2}x',1],['\\\\log_{2}{x}',1],['log_2x',1],['\\\\log_{2}(8)',3],['\\\\log_{2}{8}',3],['\\\\log_{2}(\\\\sin(x)+2)',Math.log2(Math.sin(2)+2)],['\\\\log_{2+1}{x}',Math.log(2)/Math.log(3)],['2\\\\log_{2}{x}',2],['\\\\log_{\\\\sqrt{4}}{x}',1],['\\\\log(8)',Math.log(8)],['\\\\ln(8)',Math.log(8)]]){\n check('direct '+raw,Math.abs(evaluate(compiled(raw),{x:2,y:1})-want)<1e-9);\n}\nfor(const raw of ['\\\\log_{0}{8}','\\\\log_{1}{8}','\\\\log_{-2}{8}','\\\\log_{2}{0}','\\\\log_{2}{-8}'])check('invalid real logarithm '+raw,Number.isNaN(evaluate(compiled(raw),{})));\n\n\nfor(const [keys,want,value] of [\n [[...'ln60+','Backspace','0'],'\\\\ln{600}',Math.log(600)],\n [[...'ln60+1','Backspace','Backspace','0'],'\\\\ln{600}',Math.log(600)],\n [[...'ln6+','Backspace','0','0'],'\\\\ln{600}',Math.log(600)],\n [[...'sin2-','Backspace','3'],'\\\\sin{23}',Math.sin(23)],\n [[...'x^2+','Backspace','0'],'x^{20}',2**20],\n [[...'log_2','Tab','8+','Backspace','0'],'\\\\log_{2}{80}',Math.log2(80)],\n [[...'ln60+','1'],'\\\\ln{60}+1',Math.log(60)+1]\n]){\n const sequence=keys.flatMap(k=>k==='Backspace'||k==='Tab'?[k]:[...k]);\n const out=type(sequence);\n check('operator and Backspace source '+sequence.join(' '),out===want);\n check('operator and Backspace value '+sequence.join(' '),Math.abs(evaluate(compiled(out),{x:2})-value)<1e-9);\n}\ncheck('log base down does not leave base',type([... 'log_2','ArrowDown','3','ArrowUp','x'])==='\\\\log_{23}{x}');\ncheck('log argument up does not return to base',type([... 'log_2','Tab','x','ArrowUp','+','1'])==='\\\\log_{2}{x}+1');\ncheck('log base right moves only at end',type([... 'log_12','ArrowLeft','ArrowRight','3','ArrowUp','x'])==='\\\\log_{123}{x}');\ncheck('log base up exits from middle',type([... 'log_12','ArrowLeft','ArrowUp','x'])==='\\\\log_{12}{x}');\ncheck('trig exponent up does not leave exponent',type([... 'sin^2','ArrowUp','3','ArrowDown','x'])==='\\\\sin^{23}{x}');\ncheck('trig argument down does not return to exponent',type([... 'sin^2','Tab','x','ArrowDown','+','1'])==='\\\\sin^{2}{x}+1');\n\n\nfor(const [keys,want] of [['sinpi/5','\\\\sin{\\\\frac{\\\\pi }{5}}'],['sin pi/5','\\\\sin{ \\\\frac{\\\\pi }{5}}'],['sin(pi/5)','\\\\sin{(\\\\frac{\\\\pi }{5})}'],['sin(pi/5)+1','\\\\sin{(\\\\frac{\\\\pi }{5})}+1']]){\n const raw=type(keys);check(keys+' source '+raw,raw===want);check(keys+' KaTeX',!rawLatexSyntaxError(raw));\n check(keys+' value',Math.abs(evaluate(compiled(raw),{})-(Math.sin(Math.PI/5)+(keys.endsWith('+1')?1:0)))<1e-10);\n}\n\nconst implicitFunctions=[\n ['xsinx','x\\\\sin{x}',2*Math.sin(2)],\n ['xcosx','x\\\\cos{x}',2*Math.cos(2)],\n ['xsin(x)','x\\\\sin{(x)}',2*Math.sin(2)],\n ['xsinxcosx','x\\\\sin{x}\\\\cos{x}',2*Math.sin(2)*Math.cos(2)],\n ['xsin(xcosx)','x\\\\sin{(x\\\\cos{x})}',2*Math.sin(2*Math.cos(2))],\n ['2xsinx','2x\\\\sin{x}',4*Math.sin(2)],\n ['xysinx','xy\\\\sin{x}',2*Math.sin(2)],\n ['xsinhx','x\\\\sinh{x}',2*Math.sinh(2)],\n ['xcoshx','x\\\\cosh{x}',2*Math.cosh(2)],\n ['xln(x)','x\\\\ln{(x)}',2*Math.log(2)],\n ['xexp(x)','x\\\\exp{(x)}',2*Math.exp(2)],\n ['xcos(x+1)','x\\\\cos{(x+1)}',2*Math.cos(3)]\n];\nfor(const [keys,want,n] of implicitFunctions){const raw=type(keys);check(keys+' source '+raw,raw===want);check(keys+' KaTeX',!rawLatexSyntaxError(raw));check(keys+' numeric',Math.abs(evaluate(compiled(raw),{x:2,y:1,z:0,t:1})-n)<1e-9);}\ncheck('unknown prefix remains literal',type('velocitysinx')==='velocitysinx');\ncheck('explicit LaTeX command not split',type('sin','\\\\x')==='\\\\xsin');\ncheck('implicit trig exponent',type([... 'xsin^2','Tab','x'])==='x\\\\sin^{2}{x}');\nexpressions=[{id:1,text:'a=2'},{id:2,text:'xsin=7'}];rebuildDefinitions();\ncheck('defined scalar prefix',type('asinx')==='\\\\arcsin{x}'); // inverse function takes priority\ncheck('defined multi-letter name preserved',type('xsin')==='xsin');\nexpressions=[{id:1,text:'a=2'}];rebuildDefinitions();\ncheck('defined scalar multiplying cosine',type('acosx')==='\\\\arccos{x}'); // inverse function takes priority\ncheck('defined prefix followed by function',type('alnx')==='a\\\\ln{x}');\n\nexpressions=[];rebuildDefinitions();\nconst integral='\\\\int_{0}^{1}';\nconst typedIntegrals=[\n ['cosxdx','\\\\cos{x}dx',Math.sin(1)],\n ['sinxdx','\\\\sin{x}dx',1-Math.cos(1)],\n ['cosx dx','\\\\cos{x }dx',Math.sin(1)],\n ['cosydy','\\\\cos{y}dy',Math.sin(1)],\n ['costdt','\\\\cos{t}dt',Math.sin(1)],\n ['x^2dx','x^{2}dx',1/3],\n ['sqrtxdx','\\\\sqrt{x}dx',2/3],\n ['exp2xdx','\\\\exp{2x}dx',(Math.exp(2)-1)/2],\n ['cos(x)dx','\\\\cos{(x)}dx',Math.sin(1)],\n ['cosxdx+1','\\\\cos{x}dx+1',1+Math.sin(1)],\n ['sinxcosxdx','\\\\sin{x}\\\\cos{x}dx',Math.sin(1)**2/2],\n ['xdx','xdx',.5],\n ['2xdx','2xdx',1],\n ['sinx^2dx','\\\\sin{x^{2}}dx',null],\n ['sin^2','',null]\n];\ntypedIntegrals.pop();\nfor(const [keys,want,n] of typedIntegrals){\n const raw=type(keys,integral);check(keys+' integral source '+raw,raw===integral+want);\n check(keys+' integral KaTeX',!rawLatexSyntaxError(raw));check(keys+' integral kind',inferKind(raw)==='value');\n const value=evaluate(compiled(raw),{});check(keys+' integral numeric '+value,Number.isFinite(value)&&(n===null||Math.abs(value-n)<2e-7));\n}\nfor(const [keys,want,n] of [['1/xdx','\\\\frac{1}{x}dx',Math.log(2)],['lnxdx','\\\\ln{x}dx',2*Math.log(2)-1],['1/x^2dx','\\\\frac{1}{x^{2}}dx',.5]]){\n const initial='\\\\int_{1}^{2}',raw=type(keys,initial);\n check(keys+' source '+raw,raw===initial+want);check(keys+' KaTeX',!rawLatexSyntaxError(raw));check(keys+' numeric',Math.abs(evaluate(compiled(raw),{})-n)<2e-7);\n}\ncheck('actual bound typing',type([... 'int0','Tab','1','Tab',...'cosxdx'])===integral+'\\\\cos{x}dx');\ncheck('explicit parentheses retain differential-like text',type('cos(xdx)',integral)===integral+'\\\\cos{(xdx)}');\ncheck('outside integral unchanged',type('cosxdx')==='\\\\cos{xdx}');\ncheck('after completed integral unchanged',type('cosxdx',integral+'xdx+')===integral+'xdx+\\\\cos{xdx}');\ncheck('typing in upper bound does not exit',type('dx',integral,integral.length-1)=== '\\\\int_{0}^{1dx}');\ncheck('empty function stays empty of integrand',type('cosdx',integral)===integral+'\\\\cos{dx}');\ncheck('trig power differential exits argument',type([... 'sin^2','Tab',...'xdx'],integral)===integral+'\\\\sin^{2}{x}dx');\ncheck('log base differential exits argument',type([... 'log_2','Tab',...'xdx'],'\\\\int_{1}^{2}')==='\\\\int_{1}^{2}\\\\log_{2}{x}dx');\nexpressions=[{id:1,text:'adx=2'}];rebuildDefinitions();\ncheck('declared identifier protected',type('cosadx',integral)===integral+'\\\\cos{adx}');\nexpressions=[];rebuildDefinitions();\n\nreturn count;\n";
const fractionChecks=String.raw`
for(const op of ['\\frac','\\tfrac','\\dfrac']){
 const prefix='3+'+op+'{x^{2}+y}',raw=prefix+'{xy}';
 check(op+' skips hidden brace seam',!easyCursorPositions(raw).includes(prefix.length));
 check(op+' preserves both slots',type(['Backspace'],raw)===prefix+'{x}');
 check(op+' keeps the empty denominator',type(['Backspace','Backspace'],raw)===prefix+'{}');
 check(op+' unwraps only after empty',type(['Backspace','Backspace','Backspace'],raw)==='3+x^{2}+y');
 check(op+' preserves trailing expression',type(['Backspace'],raw+'+z',raw.length)===prefix+'{x}+z');
 check(op+' edits nested exponent',type(['Backspace'],prefix+'{y^{x+2}}')===prefix+'{y^{x+}}');
 check(op+' removes one command',type(['Backspace'],prefix+'{2\\pi }')===prefix+'{2}');
 check(op+' nested fraction',type(['Backspace'],prefix+'{\\frac{a}{bc}}')===prefix+'{\\frac{a}{b}}');
}

// Run the renderer against a text-only node so the test stays browser-independent.
{
 const original=window.katex.render,classes=new Set();
 const node={textContent:'',classList:{add:c=>classes.add(c),remove:c=>classes.delete(c)}};
 try{
  window.katex.render=(tex,target,options)=>{target.textContent=window.katex.renderToString(tex,options)};
  for(const raw of ['x^{2','\\left(1+2','\\unknowncommand','\\frac{1}{']){
   typeset(node,raw);
   check('malformed math keeps the source '+raw,node.textContent===raw&&classes.has('math-error'));
   const hint=rawLatexSyntaxError(raw);
   check('compact manual hint '+raw,hint.length>0&&hint.length<60&&!/parse error|katex/i.test(hint));
  }
  typeset(node,'x^{2}');
  check('formatted rendering recovers',!classes.has('math-error')&&node.textContent.includes('katex'));
  typeset(node,'x_{');typeset(node,'');
  check('empty row clears fallback',!classes.has('math-error')&&!node.textContent);
 }finally{window.katex.render=original}
}
for(const [keys,initial,want] of [
 ['2x/','', '\\frac{2x}{}'],
 ['1+2x/3','', '1+\\frac{2x}{3}'],
 [[...'x-2x^2','End',...'/3'],'', 'x-\\frac{2x^{2}}{3}'],
 ['2(x+1)/3','', '\\frac{2(x+1)}{3}'],
 ['/3','z=2\\left(x+1\\right)','z=\\frac{2\\left(x+1\\right)}{3}'],
 ['2x/3','\\int_{0}^{\\sqrt{4}}','\\int_{0}^{\\sqrt{4}}\\frac{2x}{3}'],
 ['dx/x','\\int_{2}^{3}','\\int_{2}^{3}\\frac{dx}{x}']
]){
 const raw=type(keys,initial);
 check('whole numerator '+raw,raw===want);
 check('whole numerator KaTeX '+raw,!rawLatexSyntaxError(raw));
}
for(const [raw,want] of [
 ['\\int_2^3\\frac{dx}{x}',Math.log(3/2)],
 ['\\int_{2}^{3} \\dfrac{\\mathrm{d}x}{x}+1',Math.log(3/2)+1],
 ['\\int_2^3 2\\frac{d x}{x}',2*Math.log(3/2)],
 ['\\int_2^3\\frac{x^2 dx}{x}',2.5],
 ['\\int_2^3\\frac{1}{x}dx',Math.log(3/2)]
])check('integral form '+raw,Math.abs(evaluate(compiled(raw),{})-want)<2e-7);
 let invalid=false;
 try{compiled('\\int_2^3\\frac{1}{dx}');}catch{invalid=true;}
 check('differential in denominator is rejected',invalid);
for(const op of ['\\frac','\\dfrac','\\tfrac']){
 for(const gap of ['',' ','  ']){
  const raw=op+'{x^{2}+y}'+gap+'{x}';
  const keys=['z','Backspace','Backspace'];
  check('fraction after temporary edit '+raw,type(keys,raw)===op+'{x^{2}+y}'+gap+'{}');
  check('nested power after temporary edit '+raw,type(keys,raw,raw.indexOf('2'))===raw);
 }
}
check('nested empty power removes only script',type(['Backspace'],'\\frac{x^{}+y}{x}',9)==='\\frac{x+y}{x}');
check('nested subscript preserves radical',type(['z','Backspace','Backspace'],'\\sqrt{x_{1}}',9)==='\\sqrt{x_{1}}');
`;
const exponentChecks=String.raw`
for(const key of ['Tab','ArrowDown']){
 check(key+' exits a typed exponent',type([... 'x^2',key,'y'])==='x^{2}y');
 check(key+' exits from the middle of a pasted exponent',type([key,'y'],'x^{234}',4)==='x^{234}y');
 check(key+' exits one nested exponent',type([key,'y'],'x^{z^{2}}',7)==='x^{z^{2}y}');
 check(key+' exits exponent within fraction numerator',type([key,'y'],'\\frac{x^{2}}{3}',10)==='\\frac{x^{2}y}{3}');
}
check('Down in ordinary integral upper bound still reaches lower bound',
 type(['ArrowDown','2'],'\\int_{0}^{1}',11)==='\\int_{02}^{1}');
`;
const unaryChecks=String.raw`
for(const [keys,expected,want] of [
 ['ln2+ln3','\\ln{2}+\\ln{3}',Math.log(2)+Math.log(3)],
 ['ln2-ln3','\\ln{2}-\\ln{3}',Math.log(2)-Math.log(3)],
 ['ln(2+3)','\\ln{(2+3)}',Math.log(5)],
 ['ln(2+ln3)','\\ln{(2+\\ln{3})}',Math.log(2+Math.log(3))],
 ['ln2.5+exp3','\\ln{2.5}+\\exp{3}',Math.log(2.5)+Math.exp(3)],
 ['ln-1+2','\\ln{-1}+2',NaN],
 ['exp2ln3','\\exp{2}\\ln{3}',Math.exp(2)*Math.log(3)],
 ['ln2<=ln3','\\ln{2}\\le \\ln{3}',null]
]){
 const raw=type(keys);
 check(keys+' source '+raw,raw===expected);
 check(keys+' renders in KaTeX',!rawLatexSyntaxError(raw));
 if(want===null)check(keys+' relation',inferKind(raw)==='inequality2');
 else{const value=evaluate(compiled(raw),{});check(keys+' evaluates',Number.isNaN(want)?Number.isNaN(value):Math.abs(value-want)<1e-9);}
}
for(const [raw,want] of [['ln2+ln3',Math.log(6)],['\\ln2+\\ln3',Math.log(6)],
 ['ln2.5+ln.5',Math.log(1.25)],['ln2e3',Math.log(2000)],['ln x+exp3',Math.log(2)+Math.exp(3)],
 ['log2+ln3',Math.log(6)],['ln(2+3)',Math.log(5)]]){
 check('direct shorthand '+raw,Math.abs(evaluate(compiled(raw),{x:2})-want)<1e-9);
}
expressions=[{id:1,text:'ln2=7'}];rebuildDefinitions();
check('declared name with digits is preserved',evaluate(compiled('ln2+ln3'),{})===7+Math.log(3));
expressions=[];rebuildDefinitions();
`;
const operatorTyping=String.raw`
check('direction suggests a hat before typing',mathCursorMarkup('D_{}{}',3).includes('{\\textcolor{#010203}{\\square}}'));
check('direction suggests a hat after a plain letter',mathCursorMarkup('D_{v}{}',4).includes('{\\textcolor{#010203}{v}}'));
check('direction accepts the hat before entering its letter',type(['D','_','Tab','i','Tab','x'])==='D_{\\hat{\\imath}}{x}');
check('direction accepts the hat before moving to the function',type(['D','_','v','Tab','Tab','x'])==='D_{\\hat{v}}{x}');
check('direction allows a plain subscript via the caret keys',type(['D','_','v','ArrowRight','x'])==='D_{v}{x}');
check('Tab accepts a hat before leaving a closing parenthesis',type(['Tab'],'(i)',2)==='(\\hat{\\imath})');
check('Tab accepts a hat before leaving a trig exponent',type(['Tab'],'\\sin^{i}{}',7)==='\\sin^{\\hat{\\imath}}{}');
check('Tab accepts a hat in the component reference before entering the target',type([...'compi','Tab','Tab','u'])==='\\operatorname{comp}_{\\hat{\\imath}}{u}');
check('comp inserts both slots with no underscore',type([... 'compv','Tab','u'])==='\\operatorname{comp}_{v}{u}');
check('proj inserts both slots with no underscore',type([... 'projv','Tab','u'])==='\\operatorname{proj}_{v}{u}');
for(const prefix of ['\\operatorname{proj}_','\\operatorname{comp}_','D_','\\log_','\\sin^','\\operatorname{asinh}^']){
 const raw=prefix+'{}{}',first=prefix.length+1;
 check(prefix+' exposes argument slots and valid baseline stops',
  easyCursorPositions(raw).join(',')===[0,...(prefix.endsWith('^')?[prefix.length-1]:[]),first,first+2,raw.length].join(','));
 check(prefix+' re-enter both slots after leaving',
  type(['ArrowLeft','ArrowRight','v','ArrowRight','u'],raw,first)===prefix+'{v}{u}');
}
for(const [left,right,want] of [
 ['x^{2+x}','','x^{2+}'],['x^{2}','','x'],['x^2','','x'],
 ['\\sin^{2x}{','x}','\\sin^{2}{x}'],['\\sin^{2}{','x}','\\sin{x}'],
 ['\\cos^{2+x}{','y}','\\cos^{2+}{y}'],['x^{2+\\pi }','','x^{2+}'],
 ['x^{2+y^{3}}','','x^{2+y}'],['\\sqrt{x^{2+x}','}','\\sqrt{x^{2+}}']
]){
 check('baseline Backspace '+left+'|'+right,type(['Backspace'],left+right,left.length)===want);
}
check('letter before trig power stays separate',type(['y'],'\\sin^{2}{x}',4)==='\\sin y^{2}{x}');
const nestedProjection='\\operatorname{proj}_{\\vec{v}}{\\vec{u}}';
check('projection preserves nested accents',easyCursorPositions(nestedProjection).join(',')===
 [0,nestedProjection.indexOf('\\vec'),nestedProjection.indexOf('}{\\vec{u}'),nestedProjection.indexOf('\\vec{u}'),nestedProjection.length-1,nestedProjection.length].join(','));
check('inf expands at once',type('inf')==='\\infty ');
check('full infinity spelling still works',type('infinity')==='\\infty ');
check('inf evaluates as infinity in a limit bound',type('inf','\\lim_{x\\to }','\\lim_{x\\to }'.length-1)==='\\lim_{x\\to \\infty }');
check('longer identifiers can still be entered',type('information')==='information');
check('no rewrite in a longer prefix',type('coinf')==='coinf');
check('comp_ creates reference and target slots',type([... 'comp_v','Tab','u'])==='\\operatorname{comp}_{v}{u}');
check('proj_ creates reference and target slots',type([... 'proj_v','Tab','u'])==='\\operatorname{proj}_{v}{u}');
`;
const basisTyping=String.raw`
const vectorDefinition='\\vec{v}(t)=';
for(const [keys,tex,want] of [
 [['t','i','Tab'],'t\\hat{\\imath}',2],
 [['2','j','Tab'],'2\\hat{\\jmath}',2],
 [['i','Tab',...'sint'],'\\hat{\\imath}\\sin{t}',Math.sin(2)],
 [[...'sin(t)j','Tab'],'\\sin{(t)}\\hat{\\jmath}',Math.sin(2)],
 [['k','Tab',...'cost'],'\\hat{k}\\cos{t}',Math.cos(2)]
]){
 const result=type(keys,vectorDefinition),index=tex.includes('imath')?0:tex.includes('jmath')?1:2;
 check(keys.join(' ')+' inserts the basis hat',result===vectorDefinition+tex);
 check(keys.join(' ')+' evaluates',Math.abs(evalVector(result,{t:2})[index]-want)<1e-9);
}
const basisCircle=type(['i','Tab',...'sint+j','Tab',...'cost'],vectorDefinition);
check('two right-hand coefficients survive sequential typing',basisCircle===vectorDefinition+'\\hat{\\imath}\\sin{t}+\\hat{\\jmath}\\cos{t}');
check('two-term basis circle evaluates at quarter turn',JSON.stringify(evalVector(basisCircle,{t:Math.PI/2}))==='[1,0,0]');
check('coefficient stays outside the suggestion',easyHatSuggestion(vectorDefinition+'ti',vectorDefinition.length+2)?.start===vectorDefinition.length+1);
check('Tab accents only the final k',type(['u','k','Tab'])==='u\\hat{k}');
const surfaceHeader='\\vec{r}(a,b)=';
check('Tab recognizes local coefficients',type(['a','j','Tab'],surfaceHeader)===surfaceHeader+'a\\hat{\\jmath}');
check('unknown multi-letter identifier gets no hint',easyHatSuggestion('velocityi',9)===null);
check('no nested hat suggestion inside an existing accent',easyHatSuggestion('\\hat{ti}',7)===null);
expressions=[{id:1,text:'ti=7'}];rebuildDefinitions();
check('declared multi-letter identifier gets no hint',easyHatSuggestion('ti',2)===null);
expressions=[];rebuildDefinitions();
`;
const groupingChecks=String.raw`
check('Tab advances past auto parenthesis',type([... '(x+2','Tab',...'3'])==='(x+2)3');
check('Tab closes the function group as well',type([... 'sin(x','Tab',...' +2'])==='\\sin{(x)} +2');
check('nested auto closers accept Tab one at a time',type([... '([x','Tab','Tab','+','1'])==='([x])+1');
check('unmatched closer only previews grouping',type('f(x)=x+2)')==='f(x)=x+2');
check('Tab accepts RHS sum as a group',type([... 'f(x)=x+2)','Tab'])==='f(x)=(x+2)');
check('another character dismisses pending grouping',type('f(x)=x+2)+3')==='f(x)=x+2+3');
for(const header of ['\\int_{0}^{1}','\\int_0^1','\\int\\limits_{0}^{1} ','\\sum_{n=1}^{3}','\\prod_{n=1}^{3}','\\lim_{x\\to0}']){
 const raw=header+'x+2',suggestion=vgBackwardGrouping(raw,raw.length,')');
 check('group starts after the complete operator header '+header,suggestion?.start===header.length);
 check('Tab preserves calculus command and bounds '+header,type([')','Tab'],raw)===header+'(x+2)');
 const preview=mathCursorMarkup(raw,raw.length,true,suggestion);
 check('only the new opening parenthesis is purple '+header,preview.includes('\\textcolor{#a855f7}{(}x+2)'));
 check('calculus grouping preview renders '+header,!rawLatexSyntaxError(preview));
}
const integrated=type([... 'x+2)','Tab',...'dx'],'\\int_{0}^{1}');
check('grouped integrand accepts its differential outside',integrated==='\\int_{0}^{1}(x+2)dx'&&Math.abs(evaluate(compiled(integrated),{})-2.5)<1e-9);
const wholeIntegral='3+\\int_{0}^{1}xdx';
check('a completed integral stays intact as part of a group',type([')','Tab'],wholeIntegral)==='('+wholeIntegral+')');
const trueRelation='x\\in 2+3';
check('a complete membership command still delimits the group',vgBackwardGrouping(trueRelation,trueRelation.length,')').start===5);
for(const command of ['forall','dot','cross','f']){
 const vector='\\left\\langle 1,2\\right\\rangle';
 const typed=type([...command],vector);
 check('letters after vector keep command boundary '+command,typed.startsWith(vector+' ')&&!rawLatexSyntaxError(typed));
}
check('Tab exits after the angle separator',type(['Tab',...'dot'],'\\left\\langle 1,2\\right\\rangle ',16).endsWith('\\rangle \\cdot '));
const pair='\\left\\langle 1,2\\right\\rangle ';
check('angle Tab places caret between delimiters',type(['<','Tab',...'1,2>'])===pair);
check('close typed vector after equals',type([...'v=<1,2>'])==='v='+pair);
check('close a sized opening delimiter',type(['>'],'\\left\\langle 1,2')===pair);
check('close an unsized opening delimiter',type(['>'],'\\langle 1,2')===pair);
check('close a Unicode opening delimiter',type(['>'],'⟨1,2')===pair);
check('a relation stays a relation',type([...'x<2+y>3'])==='x<2+y>3');
check('inequality shortcuts still work',type([...'x<=2'])==='x\\le 2');
check('comma inside parentheses is not a vector',type([...'x<f(1,2)>3'])==='x<f(1,2)>3');
const angleRaw='x+2';
check('a sized grouping preview renders without a mismatched delimiter',
 !rawLatexSyntaxError(mathCursorMarkup(angleRaw,angleRaw.length,true,vgBackwardGrouping(angleRaw,angleRaw.length,'⟩'))));
check('square closer groups subtraction too',type([... 'y=x-2]','Tab'])==='y=[x-2]');
check('plain brackets evaluate as scalar grouping',evaluate(compiled('[2+3]*2'),{})===10);
check('visible braces evaluate as scalar grouping',evaluate(compiled('\\{2+3\\}*2'),{})===10);
check('curly domain restriction preserved',vgSplitDomain('y=x\\{x\\leq 1\\}').domain==='x\\leq 1');
for(const [key,expected] of [[')','(x+2)'],[']','[x+2]'],['}','\\{x+2\\}'],['>','\\left\\langle x+2\\right\\rangle']]){
 const input={value:'f(x)=x+2',selectionStart:5,selectionEnd:8,setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b},dispatchEvent(){},closest(){return null}};
 check('closing selection '+key,mathEditorShortcut(input,{key,preventDefault(){}})&&input.value==='f(x)='+expected);
}
`;
const rowNavigation=core.slice(core.indexOf('function vgCanStepExpression('),core.indexOf('function vgStepExpression('));
const rowNavigationChecks=String.raw`
const rowStep=(value,start,end=start)=>vgCanStepExpression({value,selectionStart:start,selectionEnd:end});
for(const text of ['f(x,y,z)=sin(x)cos(y)exp(-z^2/9)','f(x,y,z)=\\sin{x}\\cos{y}\\exp{(-z^{2}/9)}',
 'f(x,y,z)=\\exp\\left(-z^{2}/9\\right)']){
 check('caret before -z stays on the row '+text,!rowStep(text,text.indexOf('-z')));
 check('caret after grouped expression can move rows '+text,rowStep(text,text.length));
}
const numerator='\\frac{1+x}{2}';
check('inside numerator stays on row when no upward move exists',!rowStep(numerator,numerator.indexOf('+')));
check('inside an exponent stays on row when no upward move exists',!rowStep('x^{2}',3));
check('active selection stays on row',!rowStep('y=x',0,3));
check('ordinary top-level caret can move rows',rowStep('y=x+2',3));
`;

const calculusScope=String.raw`
const sumHeader='\\sum_{n=2}^{2}',productHeader='\\prod_{n=1}^{3}',limitHeader='\\lim_{x\\to 2}';
for(const [keys,raw,want] of [
 [[...'sumn=2','Tab','2','Tab','n','^','2','+','2'],sumHeader+'n^{2}+2',6],
 [[...'prodn=1','Tab','3','Tab',...'n+2'],productHeader+'n+2',8],
 [[...'limx->2','Tab',...'x+3'],limitHeader+'x+3',5],
 [[...'sumn=2','Tab','2','Tab',...'n^2+2)','Tab'],sumHeader+'(n^{2}+2)',6]
]){
 const actual=type(keys);
 check('typed calculus source '+actual,actual===raw);
 check('typed calculus renders '+actual,!rawLatexSyntaxError(actual));
 check('typed calculus value '+actual,Math.abs(evaluate(compiled(actual),{})-want)<1e-7);
}
for(const [raw,want] of [
 ['\\sum_{n=1}^{2}n^2+2',7],
 ['\\sum_{n=1}^{2}(n^2+2)',9],
 ['\\sum_{n=1}^{2}[n^2+2]',9],
 ['\\sum_{n=1}^{2}n^2−2',3],
 ['\\sum_{n=1}^{2}-n^2+2',-3],
 ['\\sum_{n=1}^{2}n^{-2}+3',4.25],
 ['\\sum_{n=1}^{2}n\\cdot -2+3',-3],
 ['\\sum_{n=1}^{2}1E-3+5',5.002],
 ['\\sum_{n=1}^{2}\\left|n-3\\right|+2',5],
 ['\\sum_{n=1}^{2}\\frac{n+2}{n}+1',6],
 ['\\sum_{n=1}^{2}\\sum_{k=1}^{n}-k+2',-2],
 ['\\sum_{n=1}^{2}(\\sum_{k=1}^{n}k+1)+2',8],
 ['\\sum_{n=1}^{2}\\int_{0}^{1}x+n dx+3',7],
 ['\\prod_{n=1}^{3}n-2',4],
 ['\\prod_{n=1}^{3}\\left(n+2\\right)',60],
 ['\\left(\\prod_{n=1}^{3}n+2\\right)-1',7],
 ['max(\\prod_{n=1}^{3}n+2,7)',8],
 ['\\lim_{x\\to2}x+3',5],
 ['\\lim_{x\\to2^{+}}-x+3',1],
 ['\\lim_{x\\to2}(x+x)',4],
 ['\\lim_{x\\to2}x+x',9],
 ['\\int_0^1 x+2dx',2.5],
 ['\\int_0^1 x dx+2',2.5],
 ['sum(n+2,n,1,2)',7],
 ['prod(n+2,n,1,3)',60],
 ['limit(x+x,x,2)',4]
]){
 check('calculus scope '+raw,Math.abs(evaluate(compiled(raw),{x:7})-want)<1e-7);
}
`;

const typingCorrections=String.raw`
for(const [keys,raw,value] of [
 [[...'sqrt(9)','Tab',...'+1'],'\\sqrt{(9)}+1',4],
 [[...'sqrt9','Tab',...'+1'],'\\sqrt{9}+1',4],
 [[...'cbrt(-8)','Tab',...'+1'],'\\sqrt[3]{(-8)}+1',-1],
 [[...'sqrt(9','Tab',...'+1'],'\\sqrt{(9)}+1',4],
 ['5!!','5!!',15],
 ['6!!','6!!',48],
 ['0!!','0!!',1],
 ['(5!)!','(5!)!',evaluate(compiled('factorial(120)'),{})],
 ['min(2,5,1)','min(2,5,1)',1],
 ['hypot(3,4)','hypot(3,4)',5]
]){
 const actual=type(keys);
 check('corrected source '+actual,actual===raw);
 check('corrected result '+actual,Math.abs(evaluate(compiled(actual),{})-value)<1e-9);
}
for(const [raw,message] of [
 ['sin(1,2)','sin expects 1 argument'],
 ['sin()','sin expects 1 argument'],
 ['pow(2)','pow expects 2 arguments'],
 ['clamp(1,2,3,4)','clamp expects 3 arguments'],
 ['max()','max expects at least one argument'],
 ['\\lim_{x\\to0}\\sin(2\\pi/x)','Limit did not converge'],
 ['\\lim_{x\\to0^{+}}\\sin(2\\pi/x)','Limit did not converge'],
 ['\\lim_{x\\to\\infty}\\sin(2\\pi x)','Limit did not converge'],
 ['\\lim_{x\\to0}\\frac{|x|}{x}','Left and right limits disagree']
]){
 let error='';
 try{evaluate(compiled(raw),{});}catch(e){error=e.message;}
 check('reject '+raw+' with '+error,error.startsWith(message));
}
for(const [raw,value] of [
 ['\\lim_{x\\to0}\\frac{\\sin(x)}{x}',1],
 ['\\lim_{x\\to0^{+}}\\sqrt{x}',0],
 ['\\lim_{x\\to\\infty}\\frac{x+1}{x}',1],
 ['\\lim_{x\\to0}x\\sin(2\\pi/x)',0]
]){
 check('convergent limit '+raw,Math.abs(evaluate(compiled(raw),{})-value)<1e-6);
}
`;
const checks=new Function("document","window","Event",math+"\n"+editor+"\n"+validation+"\n"+rowNavigation+"\n"+test.replace("\nreturn count;",fractionChecks+exponentChecks+rowNavigationChecks+unaryChecks+operatorTyping+basisTyping+groupingChecks+calculusScope+typingCorrections+"\nreturn count;"))({getElementById:()=>({getContext:()=>({})})},w,class Event{constructor(type){this.type=type}});
console.log(checks+" Easy Math typing and grouping checks passed.");
