(function () {
  const STORE = "way2deutsch-onset-trainer-progress";
  const TEXT_SECONDS = 300;

  const state = {
    currentTestId: TESTS[0].id,
    activeInput: null,
    mockTests: [],
    mockIndex: 0,
    mockScore: 0,
    mockResults: [],
    mockErrors: [],
    mockTimer: null,
    secondsLeft: TEXT_SECONDS,
    mockActive: false,
    customTest: null
  };

  const views = document.querySelectorAll(".view");
  const viewLinks = document.querySelectorAll("[data-view-link]");
  const libraryList = document.querySelector("#libraryList");
  const searchInput = document.querySelector("#searchInput");
  const levelFilter = document.querySelector("#levelFilter");
  const topicFilter = document.querySelector("#topicFilter");
  const statusFilter = document.querySelector("#statusFilter");
  const testSelect = document.querySelector("#testSelect");
  const practiceHeading = document.querySelector("#practiceHeading");
  const practiceLevel = document.querySelector("#practiceLevel");
  const practiceTopic = document.querySelector("#practiceTopic");
  const practiceTotal = document.querySelector("#practiceTotal");
  const practiceText = document.querySelector("#practiceText");
  const practiceResult = document.querySelector("#practiceResult");
  const practiceErrors = document.querySelector("#practiceErrors");
  const timer = document.querySelector("#timer");
  const mockStart = document.querySelector("#mockStart");
  const mockWork = document.querySelector("#mockWork");
  const mockFinish = document.querySelector("#mockFinish");
  const mockStep = document.querySelector("#mockStep");
  const mockLiveScore = document.querySelector("#mockLiveScore");
  const mockHeading = document.querySelector("#mockHeading");
  const mockText = document.querySelector("#mockText");
  const mockNotice = document.querySelector("#mockNotice");
  const mockFinal = document.querySelector("#mockFinal");
  const mockPercent = document.querySelector("#mockPercent");
  const mockLevel = document.querySelector("#mockLevel");
  const mockDetails = document.querySelector("#mockDetails");
  const mockErrors = document.querySelector("#mockErrors");
  const customSource = document.querySelector("#customSource");
  const customGapCount = document.querySelector("#customGapCount");
  const customDifficulty = document.querySelector("#customDifficulty");
  const customNotice = document.querySelector("#customNotice");
  const customWork = document.querySelector("#customWork");
  const customTotal = document.querySelector("#customTotal");
  const customText = document.querySelector("#customText");
  const customResult = document.querySelector("#customResult");
  const customErrors = document.querySelector("#customErrors");
  const bestMock = document.querySelector("#bestMock");
  const completedTests = document.querySelector("#completedTests");
  const averageScore = document.querySelector("#averageScore");
  const historyEl = document.querySelector("#history");
  const weakTopics = document.querySelector("#weakTopics");

  function blanks(test) {
    return test.gaps || [];
  }

  function testById(id) {
    return TESTS.find((test) => test.id === id) || TESTS[0];
  }

  function normalize(value) {
    return value.trim().toLocaleLowerCase("de-DE");
  }

  function progress() {
    const empty = { records: [], bestMock: 0, bestSingle: 0, bestByTest: {} };
    try {
      const data = { ...empty, ...(JSON.parse(localStorage.getItem(STORE)) || {}) };
      data.records = Array.isArray(data.records) ? data.records : [];
      data.bestByTest = data.bestByTest || {};
      data.bestMock = data.bestMock || 0;
      data.bestSingle = data.bestSingle || 0;
      return data;
    } catch (error) {
      return empty;
    }
  }

  function saveProgress(data) {
    localStorage.setItem(STORE, JSON.stringify(data));
    renderLibrary();
    renderProgress();
  }

  function addRecord(record) {
    const data = progress();
    const item = {
      ...record,
      errors: record.errors || [],
      date: new Date().toLocaleString("ru-RU")
    };

    data.records.unshift(item);
    data.records = data.records.slice(0, 40);

    if (record.kind === "mock") {
      data.bestMock = Math.max(data.bestMock || 0, record.score);
    }

    if (record.kind === "single") {
      data.bestSingle = Math.max(data.bestSingle || 0, record.score);
      data.bestByTest[record.testId] = Math.max(data.bestByTest[record.testId] ?? 0, record.score);
    }

    if (record.kind === "mock") {
      (record.results || []).forEach((result) => {
        data.bestByTest[result.testId] = Math.max(data.bestByTest[result.testId] ?? 0, result.score);
      });
    }

    saveProgress(data);
  }

  function isCompleted(testId) {
    return Object.prototype.hasOwnProperty.call(progress().bestByTest, testId);
  }

  function bestForTest(testId) {
    return progress().bestByTest[testId] || 0;
  }

  function getMockTests() {
    const needed = { "A2/B1": 2, "B1/B2": 4, "B2/C1": 2 };
    const examBand = (test) => {
      const exactLevel = test.targetLevel || test.level;
      if (exactLevel === "A2") return "A2/B1";
      if (exactLevel === "B1" || exactLevel === "B2") return "B1/B2";
      if (exactLevel === "C1") return "B2/C1";
      return test.level;
    };
    return Object.entries(needed).flatMap(([level, count]) =>
      shuffle(TESTS.filter((test) => examBand(test) === level)).slice(0, count)
    );
  }

  function shuffle(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [result[index], result[randomIndex]] = [result[randomIndex], result[index]];
    }
    return result;
  }

  function customSplitSentences(text) {
    return text.match(/[^.!?]+[.!?]+/g) || [text];
  }

  function customSplitGap(fullWord) {
    const chars = Array.from(fullWord);
    const keep = Math.max(3, Math.ceil(chars.length / 2));
    return {
      prefix: chars.slice(0, keep).join(""),
      answer: chars.slice(keep).join("")
    };
  }

  function isCustomCandidate(fullWord, previousWord) {
    if (fullWord.length < 6) return false;
    if (!/[a-zäöüß]/.test(fullWord)) return false;
    if (/[0-9@]/.test(fullWord)) return false;
    if (/^[A-ZÄÖÜ]{2,}$/.test(fullWord)) return false;
    if (/^(https?|www)$/i.test(fullWord)) return false;
    if (/^(Herr|Frau|Dr|Prof)$/i.test(previousWord || "")) return false;
    return true;
  }

  function buildCustomTest(sourceText, requestedCount, difficulty) {
    const fullText = sourceText.replace(/\s+/g, " ").trim();
    const sentences = customSplitSentences(fullText);
    if (sentences.length < 3) {
      return { error: "Нужен текст минимум из 3 предложений: первое и последнее остаются без пропусков." };
    }

    const firstSentence = sentences[0] || "";
    const lastSentence = sentences[sentences.length - 1] || "";
    const firstEnd = firstSentence.length;
    const lastStart = fullText.length - lastSentence.length;
    const matches = [...fullText.matchAll(/[A-Za-zÄÖÜäöüß]+(?:-[A-Za-zÄÖÜäöüß]+)?/g)];
    const candidates = [];

    matches.forEach((match, tokenIndex) => {
      const fullWord = match[0];
      const previousWord = matches[tokenIndex - 1]?.[0] || "";
      if (match.index < firstEnd || match.index >= lastStart) return;
      if (!isCustomCandidate(fullWord, previousWord)) return;

      const { prefix, answer } = customSplitGap(fullWord);
      if (!answer || answer.length > prefix.length || prefix.length < 3) return;
      candidates.push({ fullWord, prefix, answer, tokenIndex, position: match.index });
    });

    const harderCandidates = candidates.filter((candidate) => candidate.fullWord.length >= 8);
    const pool = difficulty === "hard" && harderCandidates.length >= requestedCount
      ? harderCandidates
      : candidates;
    const chosen = [];
    const usedTokenIndexes = new Set();

    shuffle(pool).forEach((candidate) => {
      if (chosen.length >= requestedCount) return;
      if (usedTokenIndexes.has(candidate.tokenIndex)) return;
      if (chosen.some((item) => Math.abs(item.tokenIndex - candidate.tokenIndex) < 2)) return;
      chosen.push(candidate);
      usedTokenIndexes.add(candidate.tokenIndex);
    });

    if (chosen.length < 5) {
      return { error: "В тексте слишком мало подходящих слов. Добавьте больше немецкого текста." };
    }

    chosen.sort((a, b) => a.position - b.position);
    return {
      test: {
        id: "custom",
        level: "Custom",
        topic: "Свой тест",
        title: "Свой C-Test",
        fullText,
        gaps: chosen.map(({ position, tokenIndex, ...gap }, index) => ({ ...gap, index: index + 1 }))
      },
      warning: chosen.length < requestedCount
        ? `Удалось сделать ${chosen.length} пропусков из ${requestedCount}. Для большего количества нужен более длинный текст.`
        : ""
    };
  }

  function getTrainingLevel(score) {
    if (score <= 39) return "ниже A2";
    if (score <= 69) return "A2";
    if (score <= 99) return "B1";
    if (score <= 129) return "B2";
    return "C1/C1+";
  }

  function scorePercent(score, total) {
    return Math.round((score / total) * 100);
  }

  function openView(id) {
    views.forEach((view) => view.classList.toggle("active", view.id === id));
    viewLinks.forEach((link) => link.classList.toggle("active", link.dataset.viewLink === id));
    if (id === "home" && location.hash) {
      window.history.replaceState(null, "", location.pathname);
    } else if (id !== "home" && location.hash !== `#${id}`) {
      window.history.replaceState(null, "", `#${id}`);
    }
    if (id === "library") renderLibrary();
    if (id === "progress") renderProgress();
    window.scrollTo({ top: 0, behavior: "auto" });
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "auto" }));
  }

  function renderText(container, test, label) {
    container.replaceChildren();
    const gaps = [...(test.gaps || [])].sort((a, b) => a.index - b.index);
    let cursor = 0;

    gaps.forEach((gapData) => {
      const hasFixedPosition = Number.isInteger(gapData.position);
      const wordPosition = hasFixedPosition
        ? gapData.position
        : test.fullText.indexOf(gapData.fullWord, cursor);
      if (wordPosition === -1) {
        return;
      }
      if (hasFixedPosition && wordPosition < cursor) {
        return;
      }

      container.append(document.createTextNode(test.fullText.slice(cursor, wordPosition)));

      const gapElement = document.createElement("span");
      gapElement.className = "gap";

      const prefix = document.createElement("span");
      prefix.textContent = gapData.prefix;

      const input = document.createElement("input");
      input.autocomplete = "off";
      input.spellcheck = false;
      input.dataset.prefix = gapData.prefix;
      input.dataset.answer = gapData.answer;
      input.dataset.full = gapData.fullWord;
      input.dataset.focus = gapData.grammar || gapData.skill || gapData.type || "";
      input.setAttribute("aria-label", `${label}, пропуск ${gapData.index}`);

      input.addEventListener("focus", () => {
        state.activeInput = input;
      });

      gapElement.append(prefix, input);
      container.append(gapElement);
      cursor = wordPosition + gapData.fullWord.length;
    });

    container.append(document.createTextNode(test.fullText.slice(cursor)));
  }

  function clearText(container) {
    container.querySelectorAll("input").forEach((input) => {
      input.value = "";
      input.disabled = false;
      input.classList.remove("correct", "wrong");
    });
  }

  function checkText(container) {
    const inputs = Array.from(container.querySelectorAll("input"));
    const errors = [];
    let score = 0;

    inputs.forEach((input) => {
      const studentAnswer = input.value.trim();
      const answer = input.dataset.answer;
      const fullWord = input.dataset.full;
      const correct = normalize(studentAnswer) === normalize(answer) ||
        normalize(studentAnswer) === normalize(fullWord);

      input.classList.remove("correct", "wrong");
      input.classList.add(correct ? "correct" : "wrong");

      if (correct) {
        score += 1;
        return;
      }

      errors.push({
        prefix: input.dataset.prefix,
        studentAnswer,
        answer,
        fullWord,
        focus: input.dataset.focus
      });
    });

    return { score, total: inputs.length, errors };
  }

  function renderErrors(errors, container, showSource) {
    container.replaceChildren();
    if (!errors.length) {
      return;
    }

    const table = document.createElement("table");
    table.innerHTML = `
      <thead>
        <tr>
          ${showSource ? "<th>тест</th><th>topic</th>" : ""}
          <th>prefix</th>
          <th>ответ ученика</th>
          <th>answer</th>
          <th>fullWord</th>
          <th>фокус</th>
        </tr>
      </thead>
      <tbody></tbody>
    `;

    const tbody = table.querySelector("tbody");
    errors.forEach((error) => {
      const row = document.createElement("tr");
      row.innerHTML = `
        ${showSource ? `<td>${escapeHtml(error.title)}</td><td>${escapeHtml(error.topic)}</td>` : ""}
        <td>${escapeHtml(error.prefix)}</td>
        <td>${escapeHtml(error.studentAnswer || "—")}</td>
        <td>${escapeHtml(error.answer)}</td>
        <td>${escapeHtml(error.fullWord)}</td>
        <td>${escapeHtml(error.focus || "—")}</td>
      `;
      tbody.append(row);
    });

    container.append(table);
  }

  function getErrorFocus(error, record) {
    if (error.focus || error.grammar || error.skill || error.type) {
      return error.focus || error.grammar || error.skill || error.type;
    }

    const test = TESTS.find((item) =>
      item.id === record.testId ||
      item.title === error.title ||
      item.title === record.title
    );
    const gap = test?.gaps?.find((item) =>
      item.fullWord === error.fullWord &&
      item.prefix === error.prefix &&
      item.answer === error.answer
    );

    return gap?.grammar || gap?.skill || gap?.type || null;
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function renderTopicFilter() {
    const current = topicFilter.value || "all";
    const topics = [...new Set(TESTS.map((test) => test.topic))].sort((a, b) => a.localeCompare(b, "ru"));
    topicFilter.replaceChildren();
    const all = document.createElement("option");
    all.value = "all";
    all.textContent = "Все темы";
    topicFilter.append(all);
    topics.forEach((topic) => {
      const option = document.createElement("option");
      option.value = topic;
      option.textContent = topic;
      topicFilter.append(option);
    });
    topicFilter.value = topics.includes(current) ? current : "all";
  }

  function getFilteredTests() {
    const query = normalize(searchInput.value);
    const level = levelFilter.value;
    const topic = topicFilter.value;
    const status = statusFilter.value;

    return TESTS.filter((test) => {
      const matchesQuery = !query ||
        normalize(test.title).includes(query) ||
        normalize(test.topic).includes(query);
      const matchesLevel = level === "all" || test.level === level;
      const matchesTopic = topic === "all" || test.topic === topic;
      const completed = isCompleted(test.id);
      const matchesStatus = status === "all" ||
        (status === "completed" && completed) ||
        (status === "new" && !completed);

      return matchesQuery && matchesLevel && matchesTopic && matchesStatus;
    });
  }

  function renderLibrary() {
    libraryList.replaceChildren();
    const tests = getFilteredTests();

    if (!tests.length) {
      const empty = document.createElement("div");
      empty.className = "panel";
      empty.textContent = "По выбранным фильтрам тестов нет.";
      libraryList.append(empty);
      return;
    }

    tests.forEach((test) => {
      const card = document.createElement("article");
      card.className = "panel test-card";
      card.innerHTML = `
        <div class="chips">
          <span class="chip">${escapeHtml(test.level)}</span>
          <span class="chip">${escapeHtml(test.topic)}</span>
          <span class="chip">20 пропусков</span>
        </div>
        <h2>${escapeHtml(test.title)}</h2>
        <p>Лучший результат: <strong>${bestForTest(test.id)} / 20</strong></p>
        <button class="secondary" type="button">Открыть тест</button>
      `;
      card.querySelector("button").addEventListener("click", () => {
        state.currentTestId = test.id;
        testSelect.value = test.id;
        renderPractice();
        openView("practice");
      });
      libraryList.append(card);
    });
  }

  function renderSelect() {
    testSelect.replaceChildren();
    TESTS.forEach((test, index) => {
      const option = document.createElement("option");
      option.value = test.id;
      option.textContent = `${index + 1}. ${test.title}`;
      testSelect.append(option);
    });
    testSelect.value = state.currentTestId;
  }

  function renderPractice() {
    const test = testById(state.currentTestId);
    practiceHeading.textContent = test.title;
    practiceLevel.textContent = `Level: ${test.level}`;
    practiceTopic.textContent = `Topic: ${test.topic}`;
    practiceTotal.textContent = `${blanks(test).length} пропусков`;
    practiceResult.textContent = "";
    practiceResult.className = "result";
    practiceErrors.replaceChildren();
    renderText(practiceText, test, test.title);
  }

  function generateCustomTest() {
    const requestedCount = Math.max(5, Math.min(40, Number(customGapCount.value) || 20));
    customGapCount.value = requestedCount;
    customNotice.textContent = "";
    customNotice.className = "result";
    customResult.textContent = "";
    customResult.className = "result";
    customErrors.replaceChildren();

    const generated = buildCustomTest(customSource.value, requestedCount, customDifficulty.value);
    if (generated.error) {
      state.customTest = null;
      customWork.classList.add("hidden");
      customNotice.textContent = generated.error;
      customNotice.classList.add("error");
      return;
    }

    state.customTest = generated.test;
    customWork.classList.remove("hidden");
    customTotal.textContent = `${generated.test.gaps.length} пропусков`;
    customNotice.textContent = generated.warning || "C-Test сгенерирован. Заполните пропуски и нажмите «Проверить».";
    customNotice.classList.toggle("error", Boolean(generated.warning));
    renderText(customText, generated.test, "Свой тест");
  }

  function formatTime(seconds) {
    const minutes = String(Math.floor(seconds / 60)).padStart(2, "0");
    const rest = String(seconds % 60).padStart(2, "0");
    return `${minutes}:${rest}`;
  }

  function startTimer() {
    clearInterval(state.mockTimer);
    state.secondsLeft = TEXT_SECONDS;
    timer.textContent = formatTime(state.secondsLeft);
    state.mockTimer = setInterval(() => {
      state.secondsLeft -= 1;
      timer.textContent = formatTime(state.secondsLeft);
      if (state.secondsLeft <= 0) finishMockText();
    }, 1000);
  }

  function startMock() {
    state.mockTests = getMockTests();
    if (state.mockTests.length !== 8) {
      mockStart.querySelector("p").textContent = "Не хватает тестов для mock exam с балансом 2 A2, 4 B1/B2 и 2 C1.";
      return;
    }
    state.mockIndex = 0;
    state.mockScore = 0;
    state.mockResults = [];
    state.mockErrors = [];
    state.mockActive = true;
    mockStart.classList.add("hidden");
    mockFinish.classList.add("hidden");
    mockWork.classList.remove("hidden");
    renderMockText();
  }

  function renderMockText() {
    const test = state.mockTests[state.mockIndex];
    mockStep.textContent = `Текст ${state.mockIndex + 1} из ${state.mockTests.length}`;
    mockLiveScore.textContent = `${state.mockScore} / 160`;
    mockHeading.textContent = test.title;
    mockNotice.textContent = "";
    mockNotice.className = "result";
    renderText(mockText, test, `Mock ${state.mockIndex + 1}`);
    startTimer();
  }

  function finishMockText() {
    if (!state.mockActive) return;
    clearInterval(state.mockTimer);

    const test = state.mockTests[state.mockIndex];
    const result = checkText(mockText);
    state.mockScore += result.score;
    const errors = result.errors.map((error) => ({ ...error, title: test.title, topic: test.topic }));
    state.mockErrors.push(...errors);
    state.mockResults.push({
      testId: test.id,
      title: test.title,
      level: test.level,
      topic: test.topic,
      score: result.score,
      total: result.total,
      errors
    });
    mockLiveScore.textContent = `${state.mockScore} / 160`;

    if (state.mockIndex < state.mockTests.length - 1) {
      state.mockIndex += 1;
      mockNotice.textContent = `Текст завершен: ${result.score} / ${result.total}. Переход дальше...`;
      setTimeout(renderMockText, 900);
      return;
    }

    finishMock();
  }

  function finishMock() {
    state.mockActive = false;
    clearInterval(state.mockTimer);
    timer.textContent = "00:00";
    mockWork.classList.add("hidden");
    mockFinish.classList.remove("hidden");
    mockFinal.textContent = `Ваш результат: ${state.mockScore} / 160.`;
    mockPercent.textContent = `Процент: ${scorePercent(state.mockScore, 160)}%.`;
    mockLevel.textContent = `Уровень по тренировочной шкале: ${getTrainingLevel(state.mockScore)}.`;
    mockDetails.replaceChildren();
    mockErrors.replaceChildren();
    state.mockResults.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "row";
      row.innerHTML = `<span>${index + 1}. ${escapeHtml(item.title)} · ${escapeHtml(item.level)} · ${escapeHtml(item.topic)}</span><strong>${item.score} / ${item.total}</strong>`;
      mockDetails.append(row);
    });
    renderErrors(state.mockErrors, mockErrors, true);
    addRecord({
      kind: "mock",
      title: "Mock Exam",
      score: state.mockScore,
      total: 160,
      percent: scorePercent(state.mockScore, 160),
      level: getTrainingLevel(state.mockScore),
      errors: state.mockErrors,
      results: state.mockResults
    });
  }

  function renderProgress() {
    const data = progress();
    const records = data.records || [];
    const average = records.length
      ? Math.round(records.reduce((sum, record) => sum + ((record.score / record.total) * 100), 0) / records.length)
      : 0;

    completedTests.textContent = `${Object.keys(data.bestByTest || {}).length} / ${TESTS.length}`;
    averageScore.textContent = `${average}%`;
    bestMock.textContent = `${data.bestMock || 0} / 160`;
    historyEl.replaceChildren();
    weakTopics.replaceChildren();

    if (!records.length) {
      historyEl.innerHTML = '<p class="muted">Пока нет попыток.</p>';
      weakTopics.innerHTML = '<p class="muted">Пока нет данных об ошибках.</p>';
      return;
    }

    records.slice(0, 10).forEach((record) => {
      const row = document.createElement("div");
      row.className = "row";
      const suffix = record.kind === "mock" && record.level ? ` · ${escapeHtml(record.level)}` : "";
      row.innerHTML = `<span>${escapeHtml(record.date)} · ${escapeHtml(record.title)}${suffix}</span><strong>${record.score} / ${record.total}</strong>`;
      historyEl.append(row);
    });

    const focusCounts = {};
    records.forEach((record) => {
      (record.errors || []).forEach((error) => {
        const focus = getErrorFocus(error, record);
        if (!focus) return;
        focusCounts[focus] = (focusCounts[focus] || 0) + 1;
      });
    });

    const weakFocusRows = Object.entries(focusCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    if (!weakFocusRows.length) {
      weakTopics.innerHTML = '<p class="muted">Ошибок пока нет.</p>';
      return;
    }

    weakFocusRows.forEach(([focus, count]) => {
      const row = document.createElement("div");
      row.className = "row";
      row.innerHTML = `<span>${escapeHtml(focus)}</span><strong>${count} ошибок</strong>`;
      weakTopics.append(row);
    });
  }

  function insertSymbol(symbol) {
    const focusedInput = document.activeElement?.matches?.(".ctest input")
      ? document.activeElement
      : null;
    const input = focusedInput || state.activeInput;
    if (!input || input.disabled) return;

    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    input.value = input.value.slice(0, start) + symbol + input.value.slice(end);
    const nextPosition = start + symbol.length;
    input.focus();
    input.setSelectionRange(nextPosition, nextPosition);
  }

  document.addEventListener("pointerdown", (event) => {
    if (event.target.closest("[data-symbol]")) {
      event.preventDefault();
    }
  });

  document.addEventListener("click", (event) => {
    const ctestInput = event.target.closest(".ctest input");
    if (ctestInput) {
      state.activeInput = ctestInput;
      return;
    }

    const link = event.target.closest("[data-view-link]");
    if (link) {
      event.preventDefault();
      openView(link.dataset.viewLink);
      return;
    }

    const symbolButton = event.target.closest("[data-symbol]");
    if (symbolButton) {
      insertSymbol(symbolButton.dataset.symbol);
      return;
    }

    const button = event.target.closest("[data-action]");
    if (!button) return;

    const action = button.dataset.action;
    if (action === "open-practice") openView("practice");
    if (action === "open-library") openView("library");
    if (action === "open-custom") openView("custom");
    if (action === "open-mock") openView("mock");
    if (action === "open-progress") openView("progress");

    if (action === "check-practice") {
      const result = checkText(practiceText);
      const test = testById(state.currentTestId);
      const percent = Math.round((result.score / result.total) * 100);
      practiceResult.textContent = `Результат: ${result.score} / ${result.total} · ${percent}% · ошибок: ${result.errors.length}`;
      practiceResult.className = `result ${result.errors.length ? "error" : "success"}`;
      renderErrors(result.errors, practiceErrors, false);
      addRecord({
        kind: "single",
        testId: test.id,
        title: test.title,
        topic: test.topic,
        score: result.score,
        total: result.total,
        errors: result.errors.map((error) => ({ ...error, title: test.title, topic: test.topic }))
      });
    }

    if (action === "clear-practice") {
      clearText(practiceText);
      practiceResult.textContent = "";
      practiceResult.className = "result";
      practiceErrors.replaceChildren();
    }

    if (action === "generate-custom" || action === "regenerate-custom") {
      generateCustomTest();
    }

    if (action === "check-custom" && state.customTest) {
      const result = checkText(customText);
      const percent = Math.round((result.score / result.total) * 100);
      customResult.textContent = `Результат: ${result.score} / ${result.total} · ${percent}% · ошибок: ${result.errors.length}`;
      customResult.className = `result ${result.errors.length ? "error" : "success"}`;
      renderErrors(result.errors, customErrors, false);
      addRecord({
        kind: "custom",
        title: "Свой тест",
        topic: "Свой тест",
        score: result.score,
        total: result.total,
        errors: result.errors.map((error) => ({ ...error, title: "Свой тест", topic: "Свой тест" }))
      });
    }

    if (action === "clear-custom") {
      state.customTest = null;
      customSource.value = "";
      customNotice.textContent = "";
      customNotice.className = "result";
      customResult.textContent = "";
      customResult.className = "result";
      customErrors.replaceChildren();
      customText.replaceChildren();
      customWork.classList.add("hidden");
    }

    if (action === "start-mock") startMock();
    if (action === "finish-mock-text") finishMockText();
    if (action === "restart-mock") {
      mockFinish.classList.add("hidden");
      mockStart.classList.remove("hidden");
      timer.textContent = "05:00";
    }
    if (action === "reset-progress") {
      localStorage.removeItem(STORE);
      renderLibrary();
      renderProgress();
    }
  });

  testSelect.addEventListener("change", () => {
    state.currentTestId = testSelect.value;
    renderPractice();
  });

  [searchInput, levelFilter, topicFilter, statusFilter].forEach((control) => {
    control.addEventListener("input", renderLibrary);
    control.addEventListener("change", renderLibrary);
  });

  window.addEventListener("hashchange", () => {
    const id = location.hash.slice(1) || "home";
    if (document.getElementById(id)) openView(id);
  });

  renderTopicFilter();
  renderSelect();
  renderPractice();
  renderLibrary();
  renderProgress();
  openView(location.hash.slice(1) || "home");
})();
