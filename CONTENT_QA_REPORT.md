# Content QA Report

## Summary
- Source: `way2deutsch_ctest_aufgaben_001_160_REVISED.pdf`
- Data file changed: `tests.js`
- Old generated corpus: removed
- Total tests: 160
- Total gaps: 3200
- Exact levels: 40 A2, 40 B1, 40 B2, 40 C1
- Unique titles: 160 / 160
- Unique topics: 160 / 160

## Import Method
The PDF was parsed by heading, topic, title, gapped text and `Lösungen`.
Each gap was reconstructed from the solution list:

`prefix + answer === fullWord`

The app now stores a fixed `position` for each gap, so repeated words are rendered in the intended place instead of relying only on `fullText.indexOf(...)`.

PDF page markers such as `Seite 19` were removed during import.

## Level Statistics
- A2: 40 texts, 79-93 words, average 85.4 words, average checked word length 5.65
- B1: 40 texts, 78-96 words, average 87.8 words, average checked word length 6.45
- B2: 40 texts, 81-97 words, average 89.3 words, average checked word length 7.61
- C1: 40 texts, 79-100 words, average 88.7 words, average checked word length 8.72

The average checked word length rises from A2 to C1, so the level labels affect lexical and grammatical difficulty, not only display.

## Grammar Focus Distribution
- Verbform / Passiv / Partizip: 653
- Nomen / Plural / Kasus: 579
- Nomen / Wortbildung / Kompositum: 490
- Adjektivendung / Partizip: 432
- Konnektor / Adverb: 333
- Artikel / Kasus: 321
- Präposition / Rektion: 307
- Lexik / Kollokation: 85

This matches the intended C-Test focus: endings, articles, cases, verb forms, prepositions, connectors, collocations and word formation.

## Validation Checks
- 160 tests total
- 40 texts for each level A2/B1/B2/C1
- 20 gaps per text
- 3200 gaps total
- `prefix + answer === fullWord`
- `answer.length <= prefix.length`
- short C-Test tokens are allowed when they come from the PDF solutions
- no remaining PDF page markers in `fullText`
- no gaps on numbers, URLs or email-like strings
- every gap has `type`, `skill`, `grammar`
- unique ids and titles
- `validateTests()` prints `All tests passed validation.`

## Book-Format Notes
The final PDF is closer to the reference C-Test books than the earlier generated corpus:
- gaps can be dense;
- short function words can be tested;
- some answers require grammar from nearby context;
- gap focus includes articles, adjective endings, nouns, verb forms, prepositions, connectors and word formation.

The app keeps strict checking: wrong endings, wrong Umlauts or wrong forms are counted as errors.

## Interface Smoke-Test
To verify after corpus replacement:
- browser console should have no errors;
- `validateTests()` should print `All tests passed validation.`;
- library should render 160 test cards;
- level filters should show A2, B1, B2 and C1;
- a practice text should open with exactly 20 input fields;
- umlaut buttons should insert into the active field;
- practice checking should mark correct fields green and wrong fields red;
- Mock Exam should start with 8 texts and score out of 160;
- progress should still save to `localStorage`.
