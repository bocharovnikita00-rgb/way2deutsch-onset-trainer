const fs = require('node:fs');
const path = require('node:path');
const C = require('../core.js');
const base = path.join(__dirname,'..');
const read = file=>JSON.parse(fs.readFileSync(path.join(base,'content',file),'utf8'));
const passages=read('passages.json'), notes=read('explanations.json'), alternatives=read('alternatives.json'), wordParts=read('word-parts.json');
const tests=passages.map(p=>C.compile(p,notes[p.id],alternatives[p.id],wordParts));
// Cycle the 14 topics with a different offset at each level. The 21 mixed
// forms cover all 168 passages once, with eight different topics in each form.
const topics=[...new Set(passages.map(p=>p.topic))];
const levels=['A2','B1','B2','C1'];
if(topics.length!==14)throw new Error('The released bank requires 14 topics');
const pools=Object.fromEntries(levels.map(level=>[level,topics.map(topic=>{
 const group=passages.filter(p=>p.level===level&&p.topic===topic);
 if(group.length!==3)throw new Error(`${level}/${topic}: expected three texts`);
 return group;
})]));
const mixed=Array.from({length:21},(_,form)=>levels.flatMap((level,l)=>[0,1].map(slot=>{
 const n=(form*2+l*2+slot)%42;
 return pools[level][n%14][Math.floor(n/14)].id;
})));
// The two advanced forms are additional selections from the same library.
const advanced=[
 ['b2-09','b2-10','b2-11','b2-12','c1-13','c1-14','c1-15','c1-16'],
 ['b2-13','b2-14','b2-15','b2-16','c1-09','c1-10','c1-11','c1-12']
];
const forms=[...mixed.map((ids,n)=>({id:`mixed-${n+1}`,title:`Вариант ${n+1}`,kind:'mixed',ids:ids.map(id=>`v2-${id}`)})),
 ...advanced.map((ids,n)=>({id:`advanced-${n+1}`,title:`B2–C1 · вариант ${n+1}`,kind:'advanced',ids:ids.map(id=>`v2-${id}`)}))];
const options=(kind,label,randomLabel)=>`<optgroup label="${label}">${forms.filter(f=>f.kind===kind).map(f=>`<option value="${f.id}">${f.title}</option>`).join('')}<option value="random-${kind}">${randomLabel}</option></optgroup>`;
const htmlPath=path.join(base,'index.html'),html=fs.readFileSync(htmlPath,'utf8');
const selectPattern=/<select id="examSelect">[\s\S]*?<\/select>/;
if(!selectPattern.test(html))throw new Error('Missing exam chooser');
fs.writeFileSync(htmlPath,html.replace(selectPattern,`<select id="examSelect">${options('mixed','Смешанные варианты, от A2 до C1','Случайный смешанный вариант')}${options('advanced','Дополнительная тренировка B2–C1','Случайный вариант B2–C1')}</select>`));
fs.writeFileSync(path.join(base,'tests.js'),`// Generated from content/*.json by scripts/build-content.cjs\nconst WORD_PARTS = ${JSON.stringify(wordParts,null,2)};\nconst TESTS = ${JSON.stringify(tests,null,2)};\nconst EXAM_FORMS = ${JSON.stringify(forms,null,2)};\nif(typeof module !== 'undefined') module.exports = {TESTS,EXAM_FORMS,WORD_PARTS};\n`);
console.log(`Built ${tests.length} texts, ${tests.reduce((n,t)=>n+t.gaps.length,0)} explanations, ${forms.length} complete forms`);
