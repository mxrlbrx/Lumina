import { test } from 'node:test';
import assert from 'node:assert/strict';

const values = new Map();
globalThis.localStorage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: (key) => values.delete(key),
};
globalThis.window = { localStorage: globalThis.localStorage };
const { useLearning } = await import('../src/store/uiStore.ts');

test('starting and switching paths persist across rehydration', async () => {
  assert.equal(useLearning.getState().hasStarted, false);
  useLearning.getState().start('dev');
  assert.equal(JSON.parse(values.get('lumina-learning')).state.hasStarted, true);
  useLearning.getState().setMode('lang');
  assert.equal(JSON.parse(values.get('lumina-learning')).state.mode, 'lang');
  useLearning.setState({ hasStarted: false, mode: 'dev' });
  values.set('lumina-learning', JSON.stringify({ state: { hasStarted: true, mode: 'lang' }, version: 0 }));
  await useLearning.persist.rehydrate();
  assert.equal(useLearning.getState().hasStarted, true);
  assert.equal(useLearning.getState().mode, 'lang');
});

test('interface language persists across rehydration', async () => {
  useLearning.getState().setLanguage('ru');
  const saved = values.get('lumina-learning');
  assert.equal(JSON.parse(saved).state.language, 'ru');
  useLearning.getState().setLanguage('en');
  values.set('lumina-learning', saved);
  await useLearning.persist.rehydrate();
  assert.equal(useLearning.getState().language, 'ru');
});

test('study tutorial completion persists and old settings default to unseen', async () => {
  useLearning.setState({ tutorialComplete: false });
  values.set('lumina-learning', JSON.stringify({ state: { hasStarted: true, mode: 'lang', language: 'en' }, version: 0 }));
  await useLearning.persist.rehydrate();
  assert.equal(useLearning.getState().tutorialComplete, false);
  useLearning.getState().completeTutorial();
  assert.equal(JSON.parse(values.get('lumina-learning')).state.tutorialComplete, true);
});
