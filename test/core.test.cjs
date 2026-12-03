const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../core.js');
const {TESTS,EXAM_FORMS,WORD_PARTS}=require('../tests.js');
const passages=require('../content/passages.json');
const explanations=require('../content/explanations.json');
const review=require('../content/review.json');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');

// Content contract: validate the actual released bank, not a few mock fixtures.
test('all 168 passages have 20 sequential gaps, reviewed compound cuts and complete notes',()=>{
  assert.equal(TESTS.length,168);
  assert.equal(new Set(TESTS.map(t=>t.id)).size,168);
  for(const [i,t] of TESTS.entries()){
    const p=passages[i],tokens=C.words(p.body);
    assert.ok(C.words(t.fullText).length>=65,`${t.id}: too short`);
    assert.ok(C.words(t.fullText).length<=100,`${t.id}: too long`);
    assert.equal(t.gaps.length,20,t.id);
    assert.equal(explanations[p.id].length,20,t.id);
    assert.ok(/[.!?]$/.test(p.intro)&&/[.!?]$/.test(p.ending),t.id);
    for(const [j,g] of t.gaps.entries()){
      const token=tokens[j*2+1];
      assert.equal(g.index,j+1);
      assert.equal(g.position,p.intro.length+1+token.position,`${t.id}/${g.index}`);
      assert.equal(g.fullWord,token.word);
      assert.equal(t.fullText.slice(g.position,g.position+g.fullWord.length),g.fullWord);
      assert.equal(g.prefix+g.answer,g.fullWord);
      assert.ok(g.prefix.length>0);
      const lastPart=g.wordParts?.at(-1)||g.fullWord;
      assert.equal(g.answer.length,Math.ceil(lastPart.length/2));
      assert.equal(g.prefix.length,g.fullWord.length-g.answer.length);
      if(g.wordParts){assert.deepEqual(g.wordParts,WORD_PARTS[g.fullWord]);assert.equal(g.wordParts.join(''),g.fullWord);}
      assert.ok(g.explanation.length>=20,`${t.id}/${g.index}: missing explanation`);
      assert.ok(g.explanation.toLowerCase().includes(g.fullWord.toLowerCase()),`${t.id}/${g.index}: explanation does not name this answer`);
      for(const alt of g.alternatives){
        assert.ok(alt.startsWith(g.prefix),`${t.id}/${g.index}: alternative prefix`);
        // The cut belongs to the source word. A grammatical alternative can
        // have a different length (sollte/soll, vielen/vier, dass/daß).
        assert.ok(alt.length>g.prefix.length,`${t.id}/${g.index}: empty alternative`);
      }
    }
  }
  assert.equal(new Set(TESTS.flatMap(t=>t.gaps.map(g=>g.explanation))).size>800,true);
});
test('every released text has a review for this exact text, keys and explanations',()=>{
  assert.equal(review.passages.length,TESTS.length);
  for(const t of TESTS){
    const entry=review.passages.find(p=>p.id===t.id);
    assert.ok(entry?.note.length>40,`${t.id}: missing review`);
    const hash=crypto.createHash('sha256').update(JSON.stringify({fullText:t.fullText,gaps:t.gaps})).digest('hex');
    assert.equal(entry.sha256,hash,`${t.id}: content changed after review`);
  }
});
test('every one of the 14 topics has exactly three texts at each of the four levels',()=>{
  const topics=[...new Set(TESTS.map(t=>t.topic))];
  assert.equal(topics.length,14);
  for(const topic of topics)for(const level of ['A2','B1','B2','C1']){
    assert.equal(TESTS.filter(t=>t.topic===topic&&t.level===level).length,3,`${topic}/${level}`);
  }
  assert.equal(new Set(TESTS.map(t=>t.title)).size,168);
  assert.equal(new Set(TESTS.map(t=>t.fullText)).size,168);
});
test('book compound rules preserve the beginning and shorten only the final component',()=>{
  const cost=TESTS.find(t=>t.id==='v2-c1-05').gaps[2];
  assert.equal(cost.prefix,'Nutzungskos');assert.equal(cost.answer,'ten');
  assert.deepEqual(C.splitWord('Nutzungskosten',['Nutzungs','kosten']),{prefix:'Nutzungskos',answer:'ten'});
  assert.deepEqual(C.splitWord('Muttersprachen',['Mutter','sprachen']),{prefix:'Mutterspra',answer:'chen'});
  assert.deepEqual(C.splitWord('Hallenbad',['Hallen','bad']),{prefix:'Hallenb',answer:'ad'});
  assert.deepEqual(C.splitWord('Verbesserungen'),{prefix:'Verbess',answer:'erungen'});
  assert.throws(()=>C.splitWord('Nutzungskosten',['Nutzung','Kosten']));
  for(const t of TESTS)for(const g of t.gaps)if(WORD_PARTS[g.fullWord])assert.ok(g.wordParts,`${t.id}/${g.index}`);
});
test('reviewed alternatives fit their context, while finite forms do not replace infinitives',()=>{
  for(const [id,index,suffix] of [['b1-02',2,'l'],['b1-06',11,'l'],['b1-07',3,'l'],['b2-09',10,'l'],['b1-04',1,'r']]){
    const t=TESTS.find(t=>t.id===`v2-${id}`),answers=Array(20).fill('');answers[index-1]=suffix;
    assert.ok(C.assess(t,answers).items[index-1].correct,`${id}/${index}`);
  }
  const t=TESTS.find(t=>t.id==='v2-c1-10'),answers=Array(20).fill('');answers[8]='nten';
  assert.equal(C.assess(t,answers).items[8].correct,false);
});
test('21 mixed forms cover the bank once; all 23 forms have distinct topics and ordered difficulty',()=>{
  assert.equal(EXAM_FORMS.length,23);
  const all=[];
  for(const f of EXAM_FORMS){
    assert.equal(f.ids.length,8);
    assert.equal(new Set(f.ids).size,8);
    assert.equal(new Set(f.ids.map(id=>TESTS.find(t=>t.id===id).topic)).size,8);
    const levels=f.ids.map(id=>TESTS.find(t=>t.id===id).level);
    assert.deepEqual(levels,f.kind==='mixed'?['A2','A2','B1','B1','B2','B2','C1','C1']:['B2','B2','B2','B2','C1','C1','C1','C1']);
    if(f.kind==='mixed')all.push(...f.ids);
  }
  assert.equal(new Set(all).size,168);
  assert.equal(all.length,168);
  const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  const chooser=html.match(/<select id="examSelect">([\s\S]*?)<\/select>/)[1];
  const values=[...chooser.matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(new Set(values),new Set([...EXAM_FORMS.map(f=>f.id),'random-mixed','random-advanced']));
  for(const kind of ['mixed','advanced']){
    for(let i=0;i<20;i++){
      const ids=C.selectExam(TESTS,kind);
      assert.equal(ids.length,8);assert.equal(new Set(ids).size,8);
      assert.ok(ids.every(id=>TESTS.some(t=>t.id===id)));
      assert.equal(new Set(ids.map(id=>TESTS.find(t=>t.id===id).topic)).size,8);
    }
  }
});
test('all 3360 keys are accepted and blank answers never score',()=>{
  for(const t of TESTS){
    assert.equal(C.assess(t,t.gaps.map(g=>g.answer)).score,20,t.id);
    assert.equal(C.assess(t,[]).score,0,t.id);
    assert.equal(C.assess(t,t.gaps.map(g=>g.fullWord)).score,0,t.id);
    for(const [i,g] of t.gaps.entries())for(const alt of g.alternatives){
      const answers=Array(20).fill('');answers[i]=alt.slice(g.prefix.length);
      assert.equal(C.assess(t,answers).items[i].correct,true,`${t.id}/${i+1}: ${alt}`);
    }
  }
});
test('scoring preserves case and German spelling, permits surrounding space and Unicode equivalents',()=>{
  const gap={prefix:'gewö',fullWord:'gewöhnt',answer:'hnt',alternatives:[],explanation:''};
  const t={gaps:[gap]};
  assert.equal(C.assess(t,['hnt']).score,1);
  assert.equal(C.assess(t,[' hnt ']).score,1);
  assert.equal(C.assess(t,['HNT']).score,0);
  assert.equal(C.assess(t,['gewöhnt']).score,0);
  const t2={gaps:[{prefix:'k',fullWord:'können',answer:'önnen',alternatives:[]}]};
  assert.equal(C.assess(t2,['o\u0308nnen']).score,1);
  assert.equal(C.assess(t2,['onnen']).score,0);
  assert.equal(C.assess(t2,['oennen']).score,0);
  assert.equal(C.assess({gaps:[{prefix:'hei',fullWord:'heißen',answer:'ßen',alternatives:[]}]},['ssen']).score,0);
});
const exam=()=>C.createExam(EXAM_FORMS[0].ids,1000);
test('a text has exactly five minutes and a manual transition starts a fresh deadline',()=>{
  const e=exam();assert.equal(e.deadline,301000);
  assert.equal(C.expire(e,300999),0);assert.equal(e.index,0);
  assert.equal(C.expire(e,301000),1);assert.equal(e.index,1);assert.equal(e.deadline,601000);
  assert.equal(C.advance(e,350000,'manual',1),true);assert.equal(e.deadline,650000);assert.equal(e.index,2);
});
test('a stale double click cannot skip or score a second text',()=>{
  const e=exam();assert.equal(C.advance(e,2000,'manual',0),true);
  assert.equal(C.advance(e,2001,'manual',0),false);assert.equal(e.index,1);assert.equal(e.completed.length,1);
});
test('background time expires every passed text and cannot extend the attempt',()=>{
  const e=exam();e.answers[0][0]='already typed';
  assert.equal(C.expire(e,1000+3*C.TEXT_MS+900),3);assert.equal(e.index,3);
  assert.equal(e.deadline,1000+4*C.TEXT_MS);assert.equal(e.answers[0][0],'already typed');
  assert.equal(C.expire(e,1000+8*C.TEXT_MS),5);assert.equal(e.phase,'finished');assert.equal(e.index,8);
  assert.equal(e.finishedAt,2401000);assert.equal(C.expire(e,99999999),0);assert.equal(C.advance(e,99999999),false);
});
test('sessions round-trip including answers, and reject incompatible or corrupt state',()=>{
  const e=exam();e.answers[0][0]='antwort';
  const saved=JSON.parse(JSON.stringify(e));assert.equal(C.validSession(saved,TESTS),true);
  for(const change of [{version:'old'},{index:8},{phase:'finished'},{deadline:'tomorrow'},{ids:Array(8).fill(TESTS[0].id)},{answers:[]},{completed:[{}]}])assert.equal(C.validSession({...saved,...change},TESTS),false);
  C.expire(saved,2401000);assert.equal(C.validSession(saved,TESTS),true);
});
test('custom exercises keep the first and last sentences and use every second word',()=>{
  const source=TESTS[0].fullText;
  const built=C.custom(source,20);assert.ok(!built.error,built.error);assert.equal(built.test.gaps.length,20);
  const start=source.indexOf('.')+1,last=source.lastIndexOf('.',source.length-2)+1;
  assert.ok(built.test.gaps.every(g=>g.position>=start&&g.position<last));
  for(const g of built.test.gaps)assert.equal(g.prefix.length,Math.floor(g.fullWord.length/2));
  assert.equal(C.assess(built.test,built.test.gaps.map(g=>g.answer)).score,20);
  assert.ok(C.custom('Ein Satz. Zwei Sätze.',20).error);
  assert.ok(C.custom('Ein Satz. Wenige Wörter. Ein Ende.',20).error);
  assert.ok(C.custom(source+' Ein unvollständiges Ende',20).error);
  assert.ok(C.custom('Ein Anfang. '+Array(20).fill('ein A').join(' ')+'. Ein Ende.',20).error);
});
