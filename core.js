/* Shared C-Test rules. Also used by the build checks and unit tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.CTest = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const VERSION = "2026-12-04-context1";
  const TEXT_MS = 5 * 60 * 1000;
  const WORD_RE = /[A-Za-zÄÖÜäöüß]+/g;
  const words = text => [...text.matchAll(WORD_RE)].map(m => ({word:m[0], position:m.index}));
  const normalize = value => String(value ?? "").normalize("NFC").trim();

  function splitWord(word, parts) {
    const chars = Array.from(word);
    if(parts && (!Array.isArray(parts)||parts.length<2||parts.join('')!==word||parts.at(-1).length<2)) throw new Error(`Invalid word parts: ${word}`);
    const tailLength = parts ? Array.from(parts.at(-1)).length : chars.length;
    const midpoint = chars.length - Math.ceil(tailLength / 2);
    return {prefix:chars.slice(0, midpoint).join(""), answer:chars.slice(midpoint).join("")};
  }

  function compile(passage, explanations, alternatives = {}, wordParts = {}) {
    const fullText = [passage.intro, passage.body, passage.ending].join(" ");
    const offset = passage.intro.length + 1;
    const tokens = words(passage.body);
    if (tokens.length < 40 || explanations.length !== 20) throw new Error(`${passage.id}: 40 body words and 20 explanations required`);
    const gaps = tokens.slice(0,40).filter((_,i)=>i % 2).map((token,i)=>({
      index:i+1, fullWord:token.word, ...splitWord(token.word,wordParts[token.word]), wordParts:wordParts[token.word]||null, position:offset+token.position,
      alternatives: alternatives[i+1] || [], explanation:explanations[i]
    }));
    return {...passage, id:`v2-${passage.id}`, fullText, gaps, version:VERSION};
  }

  function assess(test, answers) {
    const items = test.gaps.map((gap,i)=>{
      const answer = normalize(answers[i]);
      const accepted = [gap.fullWord, ...(gap.alternatives || [])];
      const correct = accepted.some(word => normalize(word.slice(gap.prefix.length)) === answer);
      return {index:i+1, given:answer, correct, gap, accepted};
    });
    return {score:items.filter(i=>i.correct).length,total:items.length,items};
  }

  function shuffle(items, random=Math.random) {
    const result = [...items];
    for (let i=result.length-1;i>0;i--) {
      const j = Math.floor(random()*(i+1));
      [result[i],result[j]]=[result[j],result[i]];
    }
    return result;
  }

  function selectExam(tests, kind="mixed", random=Math.random) {
    const plan = kind === "advanced" ? {B2:4,C1:4} : {A2:2,B1:2,B2:2,C1:2};
    const levels = Object.entries(plan).flatMap(([level,count])=>Array(count).fill(level));
    const pools = Object.fromEntries(Object.keys(plan).map(level=>[level,shuffle(tests.filter(t=>t.level===level),random)]));
    const result=[], usedTopics=new Set();
    function choose(index) {
      if(index===8) return true;
      for(const test of pools[levels[index]]) {
        if(usedTopics.has(test.topic)) continue;
        result.push(test.id); usedTopics.add(test.topic);
        if(choose(index+1)) return true;
        result.pop(); usedTopics.delete(test.topic);
      }
      return false;
    }
    if(!choose(0)) throw new Error("Для пробника нужны восемь текстов подходящей сложности на разные темы");
    return result;
  }

  function createExam(ids, now=Date.now(), label="Пробник") {
    if (ids.length!==8 || new Set(ids).size!==8) throw new Error("Нужны восемь разных текстов");
    return {version:VERSION, attemptId:`${now}-${Math.random().toString(36).slice(2,10)}`, ids:[...ids], label,
      index:0, answers:ids.map(()=>Array(20).fill("")), phase:"active", startedAt:now, deadline:now+TEXT_MS, completed:[]};
  }

  function advance(exam, now, reason="manual", expectedIndex=exam.index) {
    if (exam.phase!=="active" || exam.index!==expectedIndex) return false;
    exam.completed.push({index:exam.index,reason,at:now});
    exam.index++;
    if (exam.index===exam.ids.length) {
      exam.phase="finished"; exam.finishedAt=now;
    } else {
      exam.deadline = reason === "timeout" ? exam.deadline+TEXT_MS : now+TEXT_MS;
    }
    return true;
  }

  // Deadline, not a tick counter: background throttling and reloads cannot add time.
  function expire(exam, now=Date.now()) {
    let count=0;
    while (exam.phase==="active" && now>=exam.deadline) {
      advance(exam,exam.deadline,"timeout"); count++;
    }
    return count;
  }

  function validSession(s, tests) {
    if (!s || s.version!==VERSION || !["active","finished"].includes(s.phase)) return false;
    if (!Array.isArray(s.ids)||s.ids.length!==8||new Set(s.ids).size!==8||s.ids.some(id=>!tests.some(t=>t.id===id))) return false;
    if (!Number.isInteger(s.index)||s.index<0||s.index>8||s.phase==="active"&&s.index>=8||s.phase==="finished"&&s.index!==8) return false;
    return Number.isFinite(s.deadline)&&Number.isFinite(s.startedAt)&&typeof s.attemptId==="string"&&typeof s.label==="string"&&
      Array.isArray(s.completed)&&s.completed.length===s.index&&Array.isArray(s.answers)&&s.answers.length===8&&
      s.answers.every(a=>Array.isArray(a)&&a.length===20&&a.every(v=>typeof v==="string"&&v.length<=80));
  }

  function custom(source, count=20, wordParts={}) {
    const fullText = normalize(source).replace(/\s+/g," ");
    const sentences = fullText.match(/[^.!?]+[.!?]+(?:[»”"])?/g) || [];
    if (sentences.length<3 || sentences.join("").trim()!==fullText) return {error:"Нужны хотя бы три полных предложения с точкой, вопросительным или восклицательным знаком в конце"};
    const firstEnd=sentences[0].length, lastStart=fullText.length-sentences.at(-1).length;
    const middle=words(fullText).filter(t=>t.position>=firstEnd && t.position<lastStart);
    const chosen=middle.filter((_,i)=>i%2).slice(0,count);
    if (chosen.length<count) return {error:`Для ${count} пропусков нужно хотя бы ${count*2} слов между первым и последним предложениями. Сейчас их ${middle.length}`};
    if (chosen.some(t=>t.word.length<2)) return {error:"В тексте встретилось однобуквенное слово. Уберите инициалы и сокращения, затем попробуйте ещё раз"};
    const gaps=chosen.map((t,i)=>({index:i+1,fullWord:t.word,...splitWord(t.word,wordParts[t.word]),wordParts:wordParts[t.word]||null,position:t.position,alternatives:[],
      explanation:""}));
    return {test:{id:"custom",title:"Твой текст",topic:"Свой текст",level:"",fullText,gaps,version:VERSION}};
  }
  return {VERSION,TEXT_MS,words,normalize,splitWord,compile,assess,shuffle,selectExam,createExam,advance,expire,validSession,custom};
});
