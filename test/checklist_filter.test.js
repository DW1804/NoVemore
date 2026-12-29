import test from 'node:test';
import assert from 'node:assert/strict';
import { countChecklist, filterChecklist, normalizeChecklistText } from '../src/lib/checklistFilter.js';

const items = Object.freeze([
  Object.freeze({ id: 3, text: 'Đi   Đà Lạt', done: true }),
  Object.freeze({ id: 1, text: 'Nấu ăn', done: false }),
  Object.freeze({ id: 2, text: 'Đi Đà Nẵng', done: false }),
]);

test('filters frozen items in original order and treats unknown status as all', () => {
  for (const status of ['all', 'unknown']) {
    assert.deepEqual(filterChecklist(items, { status, query: '  ' }), items);
  }
  assert.deepEqual(filterChecklist(items, { status: 'pending' }), [items[1], items[2]]);
  assert.deepEqual(filterChecklist(items, { status: 'done' }), [items[0]]);
});

test('matches Vietnamese accents, case, crossed d and whitespace', () => {
  assert.equal(normalizeChecklistText('  ĐI\tđà  LẠT '), 'di da lat');
  for (const query of [' di DA ', 'ĐI  ĐÀ'.normalize('NFD')]) {
    assert.deepEqual(filterChecklist(items, { query }), [items[0], items[2]]);
  }
});

test('combines query and status while counts cover the full checklist', () => {
  assert.deepEqual(filterChecklist(items, { query: 'di', status: 'pending' }), [items[2]]);
  assert.deepEqual(filterChecklist(items, { query: 'nau', status: 'done' }), []);
  assert.deepEqual(countChecklist(items), { all: 3, pending: 2, done: 1 });
  assert.deepEqual(countChecklist([]), { all: 0, pending: 0, done: 0 });
});
