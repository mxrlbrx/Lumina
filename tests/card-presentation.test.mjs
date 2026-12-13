import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import 'fake-indexeddb/auto';
import { createPresentation } from '../src/data/card-presentation.ts';
import { checkAnswer } from '../src/data/answer-check.ts';
import { DeckRepository } from '../src/data/decks.ts';
import { importCatalog } from '../src/data/catalog.ts';

const catalog = JSON.parse(await readFile(new URL('../src/data/Lumina-Cards-400.json', import.meta.url), 'utf8'));
const en = catalog.cards.find(card => card.id === 'en-daily-001');
const js = catalog.cards.find(card => card.kind === 'code_prediction');
const formats = ['forward_reveal', 'forward_type', 'reverse_reveal', 'reverse_type'];
const present = (card, format, mode) => createPresentation(card, format, mode);

test('all 1600 catalog presentations use the explicit side and keep solutions separate', () => {
  const before = JSON.stringify(catalog);
  let count = 0;
  for (const card of catalog.cards) for (const format of formats) {
    const p = present(card, format);
    const side = card[format.startsWith('forward') ? 'forward' : 'reverse'];
    assert.equal(p.question.cardId, card.id);
    assert.equal(p.question.deckId, card.deckId);
    assert.equal(p.question.track, card.track);
    assert.equal(p.question.direction, format.split('_')[0]);
    assert.equal(p.question.interaction, format.split('_')[1]);
    assert.equal(p.solution.answer, side.answer);
    assert.deepEqual(p.solution.acceptedAnswers, side.acceptedAnswers);
    assert.equal('answer' in p.question, false);
    assert.equal('acceptedAnswers' in p.question, false);
    assert.equal('example' in p.question, false);
    assert.equal('explanation' in p.question, false);
    assert.equal('context' in p.question, false);
    count++;
  }
  assert.equal(count,1600);
  assert.equal(JSON.stringify(catalog),before);
});

test('presentations select explicit English and JavaScript reverse sides', () => {
  assert.equal(present(en,'forward_reveal').question.prompt,'просыпаться');
  assert.equal(present(en,'reverse_type').question.prompt,'wake up');
  assert.equal(present(en,'reverse_type').solution.answer,'просыпаться');
  assert.equal(present(js,'reverse_type').question.promptFormat,'code');
  assert.equal(present(js,'reverse_type').solution.answerType,'javascript_value');
});

test('prompt answer leak is concealed and disclosed as a catalog issue', () => {
  const card=catalog.cards.find(card=>card.id==='js-browser-018');
  const p=present(card,'forward_type');
  assert.equal(/fetch/i.test(p.question.prompt),false);
  assert.ok(p.issues.includes('prompt_contains_answer'));
});

test('text grading accepts alternatives and conservative whitespace or case changes', () => {
  const p=present(en,'reverse_type');
  assert.equal(checkAnswer(p.solution,'  ПРОБУЖДАТЬСЯ  ').status,'correct');
  const multi=catalog.cards.find(c=>c.id==='en-daily-002');
  const side=present(multi,'forward_type').solution;
  assert.equal(checkAnswer(side,`  ${side.acceptedAnswers[0].toUpperCase().replace(' ','   ')} `).status,'correct');
  assert.equal(checkAnswer(side,'').status,'empty');
  assert.equal(checkAnswer(side,'unknown alternative').status,'needs_review');
});

test('sentences preserve meaningful case, punctuation, and grammar', () => {
  const card=catalog.cards.find(c=>c.kind==='sentence');
  const p=present(card,'forward_type');
  assert.equal(checkAnswer(p.solution,p.solution.answer).status,'correct');
  assert.equal(checkAnswer(p.solution,p.solution.answer.replace(/[.!?]$/,'')).status,'needs_review');
  assert.equal(checkAnswer(p.solution,p.solution.answer.toLowerCase()).status,'needs_review');
});

test('JS terms and code retain case and exact syntax; alternatives need review', () => {
  const concept=catalog.cards.find(c=>c.kind==='concept' && c.forward.answer.includes('map'));
  const s=present(concept,'forward_type').solution;
  assert.equal(checkAnswer(s,`  ${s.answer}  `).status,'correct');
  assert.equal(checkAnswer(s,s.answer.toUpperCase()).status,'needs_review');
  assert.equal(checkAnswer(s,'different valid implementation').status,'needs_review');
  const reverse=present(concept,'reverse_type').solution;
  assert.equal(checkAnswer(reverse,reverse.answer).status,'needs_review');
});

test('JS results compare type and value without executing input', () => {
  const s=present(js,'reverse_type').solution;
  const typed = (resultType, expectedValue, answer) => ({...s,resultType,expectedValue,answer});
  assert.equal(checkAnswer(typed('number',42,'42'),'42').status,'correct');
  assert.equal(checkAnswer(typed('number',42,'42'),'"42"').status,'incorrect');
  assert.equal(checkAnswer(typed('boolean',true,'true'),'"true"').status,'incorrect');
  assert.equal(checkAnswer(typed('array',[1,10,2],'[1,10,2]'),'[1, 10, 2]').status,'correct');
  assert.equal(checkAnswer(typed('array',[1,10,2],'[1,10,2]'),'[1,2,10]').status,'incorrect');
  const u={...s,resultType:'undefined',answer:'undefined'}; delete u.expectedValue;
  assert.equal(checkAnswer(u,'undefined').status,'correct');
  assert.equal(checkAnswer(u,'null').status,'incorrect');
  assert.equal(checkAnswer(u,'"undefined"').status,'incorrect');
  globalThis.__luminaExecuted = false;
  assert.notEqual(checkAnswer(typed('number',42,'42'),'(globalThis.__luminaExecuted = true)').status,'correct');
  assert.equal(globalThis.__luminaExecuted,false); delete globalThis.__luminaExecuted;
});

test('plain custom cards and edited copies use current content without inventing reverse questions', () => {
  const custom={id:'u',deckId:'d',front:'New question',back:'New answer',createdAt:1,source:'custom',content:en,contentNeedsReview:true};
  const p=present(custom,'forward_type','lang');
  assert.equal(p.question.prompt,'New question');
  assert.equal(p.solution.answer,'New answer');
  assert.equal(p.solution.grading,'self_review');
  assert.throws(()=>present(custom,'reverse_type','lang'),/reverse/i);
  assert.throws(()=>present({...custom,front:''},'forward_type','lang'));
  assert.throws(()=>present(custom,'unknown','lang'));
});

test('presentation and answer checking do not write cards or progress', async () => {
  const repo=new DeckRepository('presentation-no-write');
  try {
    await importCatalog(repo,catalog);
    const before=[await repo.catalogCards.count(),await repo.reviewStates.count(),await repo.reviews.count()];
    const card=await repo.catalogCards.get(en.id);
    for (const format of formats) { const p=present(card,format); checkAnswer(p.solution,'wake up'); }
    assert.deepEqual([await repo.catalogCards.count(),await repo.reviewStates.count(),await repo.reviews.count()],before);
  } finally {await repo.destroy();}
});
test('invalid typed metadata is rejected rather than accepting the wrong value type', () => {
 const s=present(js,'reverse_type').solution;
 assert.throws(()=>checkAnswer({...s,resultType:'number',expectedValue:'42'},'"42"'),/expected/i);
 assert.throws(()=>checkAnswer({...s,resultType:'null',expectedValue:false},'false'),/expected/i);
});
test('edited custom copies never expose stale accepted answers even if the review flag is missing', () => {
 const custom={id:'u',deckId:'d',front:'Edited',back:'New',createdAt:1,content:en};
 const p=present(custom,'forward_type','lang');
 assert.deepEqual(p.solution.acceptedAnswers,['New']);
 assert.throws(()=>present(custom,'reverse_type','lang'),/reverse/i);
});
test('malformed structured sides and nested non-JSON values are rejected', () => {
 const bad=structuredClone(en); bad.forward.grading='self_review';
 assert.throws(()=>present(bad,'forward_type'),/invalid/i);
 const s=present(js,'reverse_type').solution;
 assert.throws(()=>checkAnswer({...s,answerType:'russian_text',resultType:'number',expectedValue:42},'42'),/invalid/i);
 assert.throws(()=>checkAnswer({...s,resultType:'array',expectedValue:[Infinity]},'[1]'),/invalid/i);
});
test('short standalone answers are concealed without masking substrings', () => {
 const custom={id:'u',deckId:'d',front:'Как пишется go? mango',back:'go',createdAt:1};
 const p=present(custom,'forward_type','lang');
 assert.equal(p.question.prompt,'Как пишется […]? mango');
 assert.deepEqual(p.issues,['prompt_contains_answer']);
});
test('all catalog canonical answers use the intended grading strategy', () => {
 let automatic=0, manual=0, alternatives=0;
 for (const card of catalog.cards) for (const direction of ['forward','reverse']) {
  const solution=present(card,`${direction}_type`).solution;
  const outcome=checkAnswer(solution,solution.answer);
  for (const accepted of solution.acceptedAnswers) {
   assert.equal(checkAnswer(solution,accepted).status, solution.grading==='self_review'?'needs_review':'correct',`${card.id}/${direction}/${accepted}`);
   alternatives++;
  }
  if (solution.grading==='self_review') { assert.equal(outcome.status,'needs_review',`${card.id}/${direction}`); manual++; }
  else { assert.equal(outcome.status,'correct',`${card.id}/${direction}`); automatic++; }
 }
 assert.equal(automatic,625);
 assert.equal(manual,175);
 assert.equal(alternatives,1131);
});
test('unedited copies reuse explicit reverse and never alter source content', () => {
 const custom={id:'copy',deckId:'custom',front:en.forward.prompt,back:en.forward.answer,createdAt:1,content:structuredClone(en)};
 const before=JSON.stringify(custom);
 const p=present(custom,'reverse_type','lang');
 assert.equal(p.question.prompt,'wake up');
 assert.equal(p.solution.answer,'просыпаться');
 p.solution.acceptedAnswers.push('extra');
 assert.equal(JSON.stringify(custom),before);
});
test('answer checker rejects mismatched answer type and grading', () => {
 const solution=present(en,'forward_type').solution;
 assert.throws(()=>checkAnswer({...solution,answerType:'javascript_term'},'wake up'),/invalid/i);
});
test('standalone symbol answers do not leak and unusable redactions are rejected', () => {
 const custom={id:'u',deckId:'d',front:'Какой оператор: + ?',back:'+',createdAt:1};
 const p=present(custom,'forward_type','dev');
 assert.equal(p.question.prompt,'Какой оператор: […] ?');
 assert.throws(()=>present({...custom,front:'+'},'forward_type','dev'),/question/i);
});
test('answer detection covers equivalent whitespace and Unicode forms', () => {
 const custom={id:'u',deckId:'d',front:'Как написать wake  up?',back:'wake up',createdAt:1};
 assert.equal(present(custom,'forward_type','lang').question.prompt,'Как написать […]?');
 assert.throws(()=>present({...custom,front:'Напиши ｇｏ',back:'go'},'forward_type','lang'),/question/i);
});
test('normalized answer aliases cannot leak through alternate Unicode spelling', () => {
 const custom={id:'u',deckId:'d',front:'Напиши go',back:'ｇｏ',createdAt:1};
 assert.throws(()=>present(custom,'forward_type','lang'),/question/i);
});
test('answer detection covers mixed Unicode matches and operators adjacent to numbers', () => {
 const custom={id:'u',deckId:'d',front:'Сравните go и ｇｏ',back:'go',createdAt:1};
 assert.throws(()=>present(custom,'forward_type','lang'),/question/i);
 const op=present({...custom,front:'Оператор в 2+2?',back:'+'},'forward_type','dev');
 assert.equal(op.question.prompt,'Оператор в 2[…]2?');
});
