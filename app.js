(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const STORE = 'way2deutsch-onset-trainer-progress';
  const SESSION = 'way2deutsch-onset-exam-v2';
  const allowedViews = new Set(['home','library','practice','mock','custom','progress']);
  const byId = new Map(TESTS.map(t=>[t.id,t]));
  const state = {view:'home',testId:TESTS[0].id,practiceChecked:false,custom:null,customChecked:false,exam:null,activeInputs:new Map(),dialogAction:null,memoryProgress:null,timer:null};
  const text = (tag, value, className) => {const e=document.createElement(tag);e.textContent=value;if(className)e.className=className;return e;};
  const percent = (score,total) => total ? Math.round(score/total*100) : 0;
  const plural = (n,one,few,many) => n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many;
  const warnStorage = message => {$('storageNotice').textContent=message;$('storageNotice').classList.remove('hidden');};
  const getTest = () => byId.get(state.testId);

  function readProgress() {
    if(state.memoryProgress) return state.memoryProgress;
    try {
      const p=JSON.parse(localStorage.getItem(STORE)||'null');
      state.memoryProgress=p && typeof p==='object' ? p : {records:[]};
      if(!Array.isArray(state.memoryProgress.records)) state.memoryProgress.records=[];
    } catch { state.memoryProgress={records:[]}; warnStorage('Не удалось прочитать историю. Тренироваться можно; новые результаты пока останутся только на этой странице'); }
    return state.memoryProgress;
  }
  function writeProgress(data) {
    state.memoryProgress=data;
    try {localStorage.setItem(STORE,JSON.stringify(data));}
    catch {warnStorage('Браузер не разрешил сохранить историю. Результат виден здесь, но после закрытия страницы может потеряться');}
  }
  function currentRecords() {
    return readProgress().records.filter(r=>r&&r.version===CTest.VERSION&&Number.isFinite(r.score)&&Number.isFinite(r.total)&&r.total>0&&r.score>=0&&r.score<=r.total&&Array.isArray(r.entries)&&r.entries.every(e=>byId.has(e.testId)&&Array.isArray(e.answers)&&e.answers.length===20&&e.answers.every(a=>typeof a==='string')));
  }
  function addRecord(record) {
    const data=readProgress();
    if(data.records.some(r=>r?.attemptId===record.attemptId)) return;
    data.records.unshift({...record,version:CTest.VERSION,date:new Date().toLocaleString('ru-RU')});
    // Keep previous-version records; only cap the new bank's history.
    let count=0;
    data.records=data.records.filter(r=>r?.version!==CTest.VERSION||++count<=120);
    writeProgress(data);
  }
  function bestByTest() {
    const best=new Map();
    currentRecords().forEach(r=>r.entries.forEach(e=>{const score=CTest.assess(byId.get(e.testId),e.answers).score;best.set(e.testId,Math.max(best.get(e.testId)??0,score));}));
    return best;
  }
  function persistExam() {
    try {if(state.exam)sessionStorage.setItem(SESSION,JSON.stringify(state.exam));else sessionStorage.removeItem(SESSION);}
    catch {warnStorage('Не удалось сохранить текущий пробник. Не обновляй страницу до завершения попытки');}
  }

  function ask(title,body,confirmLabel,action,cancelLabel='Продолжить') {
    if($('confirmDialog').open) return;
    $('dialogTitle').textContent=title;$('dialogBody').textContent=body;
    $('dialogConfirm').textContent=confirmLabel;$('dialogCancel').textContent=cancelLabel;
    state.dialogAction=action;$('confirmDialog').showModal();$('dialogCancel').focus();
  }
  function closeDialog() {state.dialogAction=null;$('confirmDialog').close();}
  $('dialogCancel').addEventListener('click',closeDialog);
  $('confirmDialog').addEventListener('cancel',()=>{state.dialogAction=null;});
  $('dialogConfirm').addEventListener('click',()=>{const action=state.dialogAction;closeDialog();action?.();});

  function openView(requested,force=false) {
    const id=allowedViews.has(requested)?requested:'home';
    if(state.exam?.phase==='active'&&id!=='mock'&&!force) {
      history.replaceState(null,'','#mock');
      ask('Выйти из пробника?','Незавершённая попытка не попадёт в историю. Чтобы получить итог, продолжи все восемь текстов','Выйти',()=>{abortExam();openView(id,true);});
      return;
    }
    state.view=id;
    document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===id));
    document.querySelectorAll('[data-view-link]').forEach(a=>{const selected=a.dataset.viewLink===id;a.classList.toggle('active',selected);if(selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
    history.replaceState(null,'',id==='home'?location.pathname+location.search:`#${id}`);
    if(id==='library')renderLibrary();
    if(id==='progress')renderProgress();
    if(id==='mock')renderExamChooser();
    window.scrollTo({top:0,behavior:'auto'});
  }

  function renderInputs(container,test,answers=[],onChange=()=>{}) {
    container.replaceChildren();state.activeInputs.delete(container.id);
    let cursor=0;
    test.gaps.forEach((g,i)=>{
      container.append(document.createTextNode(test.fullText.slice(cursor,g.position)));
      const span=text('span','','gap');
      const number=text('span',String(i+1),'gap-number');number.setAttribute('aria-hidden','true');
      const prefix=text('span',g.prefix,'gap-prefix');
      const input=document.createElement('input');input.className='gap-input';input.type='text';
      input.autocomplete='off';input.spellcheck=false;input.autocapitalize='none';input.setAttribute('autocorrect','off');input.maxLength=80;
      input.setAttribute('aria-label',`Пропуск ${i+1}, начало слова ${g.prefix}`);
      input.value=answers[i]||'';
      input.addEventListener('focus',()=>state.activeInputs.set(container.id,input));
      input.addEventListener('input',()=>{input.style.width=`${Math.max(6.4,Math.min(14,Array.from(input.value).length+1))}ch`;onChange(i,input.value,input);});
      span.append(number,prefix,input);container.append(span);cursor=g.position+g.fullWord.length;
    });
    container.append(document.createTextNode(test.fullText.slice(cursor)));
  }
  const answersIn = container => [...container.querySelectorAll('input')].map(i=>i.value);
  const filled = container => answersIn(container).filter(a=>a.trim()).length;
  function filledLabel(container,target,total=20) {target.textContent=`Заполнено ${filled(container)} из ${total}`;}
  function paintResult(container,result) {
    [...container.querySelectorAll('input')].forEach((input,i)=>{const correct=result.items[i].correct;input.disabled=true;input.classList.add(correct?'correct':'wrong');input.setAttribute('aria-label',`Пропуск ${i+1}: ${correct?'верно':'нужно повторить'}`);});
  }
  function sentenceFor(test,gap) {
    const start=Math.max(test.fullText.lastIndexOf('.',gap.position-1),test.fullText.lastIndexOf('!',gap.position-1),test.fullText.lastIndexOf('?',gap.position-1))+1;
    const after=test.fullText.slice(gap.position).search(/[.!?]/);
    return test.fullText.slice(start,after<0?undefined:gap.position+after+1).trim();
  }
  function renderReview(container,test,result) {
    container.replaceChildren();
    const header=text('div','','review-head');header.append(text('h2',test.id==='custom'?'Ответы':`Разбор всех ${result.total} пропусков`));
    const label=text('label','','review-filter'), checkbox=document.createElement('input');checkbox.type='checkbox';label.append(checkbox,document.createTextNode('Только мои ошибки'));header.append(label);container.append(header);
    const rows=[];
    result.items.forEach(item=>{
      const {gap}=item,details=text('details','','answer-row'),summary=document.createElement('summary');
      summary.append(text('span',String(item.index),'answer-number'),text('span',gap.fullWord,'answer-word'),text('span',item.correct?'Верно':item.given?'Повторить':'Пропущено',`answer-status ${item.correct?'correct':'wrong'}`));
      const body=text('div','','answer-body');
      body.append(text('p',`Твой ответ: ${item.given||'не заполнено'} · В исходном тексте: ${gap.answer}`,'parts'));
      body.append(text('p',`${gap.prefix} + ${gap.answer} → ${gap.fullWord}`,'parts'));
      if(gap.explanation)body.append(text('p',gap.explanation,'explanation'));
      if(gap.alternatives?.length) body.append(text('p',`Также подходит: ${gap.alternatives.map(w=>`${w} (дописать «${w.slice(gap.prefix.length)}»)` ).join('; ')}`,'parts'));
      const context=text('p',sentenceFor(test,gap),'context');context.lang='de';body.append(context);details.append(summary,body);container.append(details);rows.push({details,correct:item.correct});
    });
    const empty=text('p','Все ответы верные','empty hidden');container.append(empty);
    checkbox.addEventListener('change',()=>{rows.forEach(r=>r.details.classList.toggle('hidden',checkbox.checked&&r.correct));empty.classList.toggle('hidden',!checkbox.checked||result.score!==result.total);});
    const full=text('details','','full-text');full.append(text('summary','Прочитать текст целиком'));
    const p=text('p',test.fullText);p.lang='de';full.append(p);container.append(full);
  }

  function renderLibrary() {
    const query=CTest.normalize($('searchInput').value).toLocaleLowerCase('de-DE'),level=$('levelFilter').value,topic=$('topicFilter').value,status=$('statusFilter').value,best=bestByTest();
    const tests=TESTS.filter(t=>(!query||`${t.title} ${t.topic}`.toLocaleLowerCase('de-DE').includes(query))&&(level==='all'||t.level===level)&&(topic==='all'||t.topic===topic)&&(status==='all'||(status==='completed'?best.has(t.id):!best.has(t.id))));
    $('libraryCount').textContent=`${tests.length} ${plural(tests.length,'текст','текста','текстов')} · по 20 пропусков`;
    $('libraryList').replaceChildren();
    if(!tests.length){const empty=text('div','','empty');empty.append(text('p','По этим условиям ничего не нашлось'));const reset=text('button','Сбросить фильтры','text-button');reset.addEventListener('click',()=>{$('searchInput').value='';['levelFilter','topicFilter','statusFilter'].forEach(id=>$(id).value='all');renderLibrary();});empty.append(reset);$('libraryList').append(empty);}
    tests.forEach(t=>{const row=text('article','','test-row'),copy=document.createElement('div'),meta=text('p','','subtle');meta.append(text('span',t.level,'level'),document.createTextNode(t.topic));copy.append(meta,text('h2',t.title));if(best.has(t.id))copy.append(text('p',`Лучший результат: ${best.get(t.id)} / 20`,'subtle'));const button=text('button','Открыть','secondary');button.addEventListener('click',()=>{state.testId=t.id;renderPractice();openView('practice');});row.append(copy,button);$('libraryList').append(row);});
  }
  function renderPractice() {
    const t=getTest();state.practiceChecked=false;$('testSelect').value=t.id;
    $('practiceHeading').textContent=t.title;$('practiceMeta').textContent=`${t.level} · ${t.topic} · 20 пропусков`;
    $('practiceResult').textContent='';$('practiceReview').replaceChildren();document.querySelector('[data-action="check-practice"]').disabled=false;
    renderInputs($('practiceText'),t,[],()=>filledLabel($('practiceText'),$('practiceFilled')));
    filledLabel($('practiceText'),$('practiceFilled'));
  }
  function checkPractice() {
    if(state.practiceChecked)return;
    state.practiceChecked=true;const test=getTest(),answers=answersIn($('practiceText')),result=CTest.assess(test,answers);
    paintResult($('practiceText'),result);document.querySelector('[data-action="check-practice"]').disabled=true;
    $('practiceResult').textContent=`${result.score} из 20 · ${percent(result.score,20)}%. Ниже есть объяснение каждого ответа`;
    renderReview($('practiceReview'),test,result);
    addRecord({attemptId:`single-${Date.now()}-${test.id}`,kind:'single',title:test.title,score:result.score,total:20,entries:[{testId:test.id,answers}]});
    $('practiceResult').scrollIntoView({block:'start',behavior:'smooth'});
  }

  function selectedForm() {
    const value=$('examSelect').value;
    if(value.startsWith('random-'))return {id:value,title:value==='random-advanced'?'Случайный B2–C1':'Случайный смешанный',kind:value.slice(7),ids:null};
    return EXAM_FORMS.find(f=>f.id===value)||EXAM_FORMS[0];
  }
  function renderExamChooser() {
    const form=selectedForm(),best=bestByTest();
    $('examSeen').textContent=form.ids?`Из этих текстов ты уже встречал ${form.ids.filter(id=>best.has(id)).length} из 8`:'Новый набор из библиотеки при каждом запуске';
  }
  function startMock() {
    if(state.exam?.phase==='active')return;
    const form=selectedForm(),ids=form.ids||CTest.selectExam(TESTS,form.kind);
    state.exam={...CTest.createExam(ids,Date.now(),form.title),kind:form.kind};persistExam();
    openView('mock',true);renderMockText();startClock();
  }
  function renderMockText(notice='') {
    const exam=state.exam;if(!exam||exam.phase!=='active')return;
    const test=byId.get(exam.ids[exam.index]),index=exam.index;
    $('mockStart').classList.add('hidden');$('mockFinish').classList.add('hidden');$('mockWork').classList.remove('hidden');$('timer').classList.remove('hidden');
    $('examSubtitle').textContent=exam.label;$('mockHeading').textContent=test.title;$('mockStep').textContent=`Текст ${index+1} из 8`;$('mockNotice').textContent=notice;
    $('stepTrack').replaceChildren();for(let i=0;i<8;i++)$('stepTrack').append(text('span','',i<index?'done':i===index?'current':''));
    renderInputs($('mockText'),test,exam.answers[index],(i,value)=>{
      // Do not attribute a late input to the next text after its deadline.
      tick();if(state.exam?.phase!=='active'||state.exam.index!==index)return;
      state.exam.answers[index][i]=value;persistExam();filledLabel($('mockText'),$('mockFilled'));
    });
    filledLabel($('mockText'),$('mockFilled'));updateClock();
    $('mockText').querySelector('input')?.focus({preventScroll:true});
  }
  function updateClock() {
    if(state.exam?.phase!=='active')return;
    const seconds=Math.max(0,Math.ceil((state.exam.deadline-Date.now())/1000));
    $('timer').textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
    $('timer').classList.toggle('urgent',seconds<=60);
  }
  function tick() {
    if(state.exam?.phase!=='active')return;
    const count=CTest.expire(state.exam,Date.now());
    if(count){if($('confirmDialog').open)closeDialog();persistExam();if(state.exam.phase==='finished'){finishMock();return;}renderMockText('Время предыдущего текста истекло. Продолжаем со следующего');}
    updateClock();
  }
  function startClock() {clearInterval(state.timer);state.timer=setInterval(tick,250);}
  function requestFinish() {
    const index=state.exam?.index;tick();if(state.exam?.phase!=='active'||state.exam.index!==index)return;
    const left=20-filled($('mockText')),last=index===7;
    ask(last?'Завершить пробник?':'Перейти к следующему тексту?',`${left?`Не заполнено ${left} ${plural(left,'поле','поля','полей')}. `:''}Ответы этого текста больше нельзя будет изменить`,last?'Завершить пробник':'Следующий текст',()=>{
      tick();if(state.exam?.phase!=='active'||state.exam.index!==index)return;
      CTest.advance(state.exam,Date.now(),'manual',index);persistExam();
      if(state.exam.phase==='finished')finishMock();else{renderMockText();window.scrollTo({top:0,behavior:'auto'});}
    });
  }
  function finishMock() {
    clearInterval(state.timer);const exam=state.exam;if(!exam||exam.phase!=='finished')return;
    const results=exam.ids.map((id,i)=>CTest.assess(byId.get(id),exam.answers[i]));const score=results.reduce((n,r)=>n+r.score,0);
    $('mockWork').classList.add('hidden');$('mockStart').classList.add('hidden');$('mockFinish').classList.remove('hidden');$('timer').classList.add('hidden');
    $('mockFinal').textContent=`${score} из 160`;$('mockPercent').textContent=`${percent(score,160)}% верных ответов · ${exam.label}`;$('examSubtitle').textContent='Пробник завершён';
    $('mockDetails').replaceChildren();
    exam.ids.forEach((id,i)=>{const test=byId.get(id),details=text('details','','mock-text-review');details.append(text('summary',`${i+1}. ${test.title} · ${results[i].score} / 20`));const review=text('div','','review');renderReview(review,test,results[i]);details.append(review);$('mockDetails').append(details);});
    addRecord({attemptId:exam.attemptId,kind:exam.kind==='advanced'?'advanced':'mock',title:exam.label,score,total:160,entries:exam.ids.map((id,i)=>({testId:id,answers:exam.answers[i]}))});
    persistExam();window.scrollTo({top:0,behavior:'auto'});
  }
  function abortExam() {clearInterval(state.timer);state.exam=null;persistExam();$('mockWork').classList.add('hidden');$('mockFinish').classList.add('hidden');$('timer').classList.add('hidden');$('mockStart').classList.remove('hidden');$('examSubtitle').textContent='8 текстов · 160 пропусков · до 40 минут';}

  function renderProgress() {
    const records=currentRecords(),best=bestByTest(),mocks=records.filter(r=>r.kind==='mock');
    $('completedTests').textContent=`${best.size} / ${TESTS.length}`;
    $('averageScore').textContent=records.length?`${Math.round(records.reduce((n,r)=>n+r.score/r.total*100,0)/records.length)}%`:'—';
    $('bestMock').textContent=mocks.length?`${Math.max(...mocks.map(r=>r.score))} / 160`:'—';
    $('history').replaceChildren();$('weakTopics').replaceChildren();
    if(!records.length)$('history').append(text('p','Здесь появится первая попытка, когда ты проверишь текст или завершишь пробник','empty'));
    records.slice(0,12).forEach(r=>{
      const row=text('div','','history-row'),copy=document.createElement('div');copy.append(text('div',r.title),text('p',r.date||''));const button=text('button',`${r.score} / ${r.total}`,'text-button');button.setAttribute('aria-label',`Открыть разбор: ${r.title}, ${r.score} из ${r.total}`);button.addEventListener('click',()=>showRecord(r));row.append(copy,button);$('history').append(row);
    });
    const counts=new Map();records.forEach(r=>r.entries.forEach(e=>{const t=byId.get(e.testId),result=CTest.assess(t,e.answers),errors=result.total-result.score;if(errors)counts.set(t.topic,(counts.get(t.topic)||0)+errors);}));
    [...counts].sort((a,b)=>b[1]-a[1]).slice(0,5).forEach(([topic,n])=>{const row=text('div','','history-row');const button=text('button',topic,'text-button');button.addEventListener('click',()=>{$('topicFilter').value=topic;$('searchInput').value='';$('levelFilter').value='all';$('statusFilter').value='all';openView('library');});row.append(button,text('span',`${n} ${plural(n,'ошибка','ошибки','ошибок')}`,'subtle'));$('weakTopics').append(row);});
    if(!counts.size)$('weakTopics').append(text('p',records.length?'В пройденных заданиях ошибок нет':'Здесь появятся темы, которые стоит повторить','empty'));
    const legacy=readProgress().records.filter(r=>r&&r.version!==CTest.VERSION&&typeof r.title==='string'&&Number.isFinite(r.score)&&Number.isFinite(r.total));
    $('legacySection').classList.toggle('hidden',!legacy.length);$('legacyHistory').replaceChildren();
    legacy.slice(0,20).forEach(r=>{$('legacyHistory').append(text('p',`${r.date||''} · ${r.title} · ${r.score} / ${r.total}`));});
  }
  function showRecord(record) {
    if(record.entries.length===1){const e=record.entries[0];state.testId=e.testId;renderPractice();state.practiceChecked=true;const t=getTest(),r=CTest.assess(t,e.answers);renderInputs($('practiceText'),t,e.answers);paintResult($('practiceText'),r);document.querySelector('[data-action="check-practice"]').disabled=true;filledLabel($('practiceText'),$('practiceFilled'));$('practiceResult').textContent=`Сохранённая попытка: ${r.score} из ${r.total}`;renderReview($('practiceReview'),t,r);openView('practice');return;}
    state.exam={version:CTest.VERSION,attemptId:record.attemptId,label:record.title,kind:record.kind==='advanced'?'advanced':'mixed',ids:record.entries.map(e=>e.testId),answers:record.entries.map(e=>e.answers),phase:'finished',index:8,completed:Array(8).fill({reason:'manual'}),startedAt:Date.now(),deadline:Date.now()};openView('mock',true);finishMock();
  }
  function generateCustom() {
    const count=Number($('customGapCount').value),built=CTest.custom($('customSource').value,count,WORD_PARTS);
    $('customNotice').textContent=built.error||'';$('customReview').replaceChildren();$('customResult').textContent='';
    if(built.error){$('customWork').classList.add('hidden');state.custom=null;return;}
    state.custom=built.test;state.customChecked=false;$('customWork').classList.remove('hidden');document.querySelector('[data-action="check-custom"]').disabled=false;renderInputs($('customText'),built.test);
  }
  function insertSymbol(containerId,symbol) {
    const container=$(containerId);if(!container?.closest('.view.active'))return;
    const input=state.activeInputs.get(containerId)||container.querySelector('input:not(:disabled)');if(!input||!input.isConnected||input.disabled)return;
    const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;
    if(input.value.length-(end-start)+symbol.length>80)return;
    input.value=input.value.slice(0,start)+symbol+input.value.slice(end);input.focus();input.setSelectionRange(start+symbol.length,start+symbol.length);input.dispatchEvent(new Event('input',{bubbles:true}));
  }

  document.querySelectorAll('[data-symbols]').forEach(row=>['ä','ö','ü','ß'].forEach(letter=>{const b=text('button',letter,'symbol');b.type='button';b.dataset.symbol=letter;b.dataset.container=row.dataset.symbols;b.setAttribute('aria-label',`Вставить ${letter}`);row.append(b);}));
  document.addEventListener('pointerdown',e=>{if(e.target.closest('[data-symbol]'))e.preventDefault();});
  document.addEventListener('click',e=>{
    if(e.target.closest('.skip-link')){e.preventDefault();$('main').focus();return;}
    const link=e.target.closest('[data-view-link]');if(link){e.preventDefault();openView(link.dataset.viewLink);return;}
    const symbol=e.target.closest('[data-symbol]');if(symbol){insertSymbol(symbol.dataset.container,symbol.dataset.symbol);return;}
    const action=e.target.closest('[data-action]')?.dataset.action;if(!action)return;
    if(action==='open-library')openView('library');
    if(action==='open-practice'){renderPractice();openView('practice');}
    if(action==='open-mock')openView('mock');
    if(action==='check-practice')checkPractice();
    if(action==='reset-practice'){if(filled($('practiceText'))&&!state.practiceChecked)ask('Начать этот текст заново?','Введённые ответы будут очищены','Начать заново',renderPractice);else renderPractice();}
    if(action==='start-mock')startMock();
    if(action==='finish-text')requestFinish();
    if(action==='abort-mock')ask('Выйти из пробника?','Незавершённая попытка не попадёт в историю','Выйти',()=>{abortExam();renderExamChooser();});
    if(action==='restart-mock'){abortExam();renderExamChooser();}
    if(action==='generate-custom')generateCustom();
    if(action==='check-custom'&&state.custom&&!state.customChecked){state.customChecked=true;const r=CTest.assess(state.custom,answersIn($('customText')));paintResult($('customText'),r);$('customResult').textContent=`${r.score} из ${r.total}`;document.querySelector('[data-action="check-custom"]').disabled=true;renderReview($('customReview'),state.custom,r);}
    if(action==='reset-progress')ask('Очистить историю?','Сохранённые результаты в этом браузере будут удалены, включая попытки прежней версии','Очистить',()=>{writeProgress({records:[]});renderProgress();},'Отмена');
  });
  $('testSelect').addEventListener('change',()=>{state.testId=$('testSelect').value;renderPractice();});
  ['searchInput','levelFilter','topicFilter','statusFilter'].forEach(id=>$(id).addEventListener('input',renderLibrary));
  $('examSelect').addEventListener('change',renderExamChooser);
  document.addEventListener('visibilitychange',tick);window.addEventListener('focus',tick);window.addEventListener('pageshow',tick);
  window.addEventListener('hashchange',()=>openView(location.hash.slice(1)||'home'));
  [...new Set(TESTS.map(t=>t.topic))].sort((a,b)=>a.localeCompare(b,'ru')).forEach(topic=>{const option=text('option',topic);option.value=topic;$('topicFilter').append(option);});
  TESTS.forEach(t=>{const option=text('option',`${t.level} · ${t.title}`);option.value=t.id;$('testSelect').append(option);});
  renderPractice();renderLibrary();renderExamChooser();openView(location.hash.slice(1)||'home');
  const requestedView=location.hash.slice(1)||'home';
  try {const saved=JSON.parse(sessionStorage.getItem(SESSION)||'null');if(CTest.validSession(saved,TESTS)){state.exam=saved;CTest.expire(state.exam);openView('mock',true);if(state.exam.phase==='finished'){finishMock();openView(requestedView,true);}else{renderMockText('Продолжаем сохранённую попытку. Таймер не останавливался');startClock();persistExam();}}else if(saved){sessionStorage.removeItem(SESSION);warnStorage('Сохранённую попытку не удалось восстановить. Начни новый пробник');}}
  catch {warnStorage('Браузер не разрешает восстановить пробник после обновления. Во время попытки не закрывай эту страницу');}
})();
