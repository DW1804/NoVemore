import { readFileSync } from 'node:fs';
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { createServer } from 'vite';
import assert from 'node:assert/strict';
import test from 'node:test';
import { TAROT_CARDS } from '../src/data/tarot.js';
import { getTarotArtwork, TAROT_ARTWORK_BY_ID } from '../src/data/tarotArtwork.js';

test('artwork paths match all 22 deck IDs and English titles', () => {
  const ids = Array.from({ length: 22 }, (_, i) => i);
  assert.deepEqual(Object.keys(TAROT_ARTWORK_BY_ID), ids.map(String));
  assert.deepEqual(TAROT_CARDS.map(card => card.id).sort((a, b) => a - b), ids);
  assert.equal(new Set(ids.map(getTarotArtwork)).size, 22);

  for (const { id, arcana } of TAROT_CARDS) {
    const file = readFileSync(new URL('../public' + getTarotArtwork(id), import.meta.url));
    assert.equal(file.toString('ascii', 0, 4), 'RIFF');
    assert.equal(file.toString('ascii', 8, 12), 'WEBP');
    const slug = arcana.toLowerCase().replaceAll(' ', '-');
    assert.equal(getTarotArtwork(id), `/tarot/${String(id).padStart(2, '0')}-${slug}.webp`);
  }
});

test('invalid card IDs return null without coercion', () => {
  for (const id of [-1, 22, null, undefined, '0', 1.5, NaN, Infinity, false, {}, [0]]) {
    assert.equal(getTarotArtwork(id), null);
  }
});

test('artwork orientation, image failures and legacy history', async t => {
  const vite = await createServer({
    configFile: false, envFile: false, esbuild: { jsx: 'automatic' },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    plugins: [{
      name: 'mock-history',
      enforce: 'pre',
      load(id) {
        if (id.endsWith('/DataService.js')) return `
          export default { getTarotHistory: async () => [{
            id: 1, created_at: 0, reading_text: 'Saved reading',
            cards_json: [{ name: 'Legacy' }, { card_id: 0 }, { cardId: 1, reversed: true }],
          }] };
        `;
      },
    }],
  });
  t.after(() => vite.close());
  const { default: History } = await vite.ssrLoadModule('/src/components/TarotHistory.jsx');
  let view;
  await act(async () => {
    view = renderer.create(React.createElement(History), {
      createNodeMock: () => ({ showModal() {} }),
    });
  });
  act(() => view.root.findAllByType('button')[0].props.onClick());
  const dialog = view.root.findByType('dialog');
  const [legacy, upright, reversed] = dialog.findAllByType('li');
  assert.match(JSON.stringify(view.toJSON()), /Saved reading/);
  assert.equal(legacy.findAllByType('img').length, 0);
  assert.equal(legacy.findAllByType('svg').length, 1);
  assert.ok(legacy.findAllByType('span').some(span => span.children.includes('Legacy')));
  assert.equal(upright.findByType('img').props.src, getTarotArtwork(0));
  assert.doesNotMatch(upright.findByType('img').props.className, /rotate/);
  const image = reversed.findByType('img');
  assert.equal(image.props.alt, 'Lá bài Tarot I – Nhà Ảo Thuật (The Magician), lá ngược');
  assert.match(image.props.className, /rotate-180/);
  assert.doesNotMatch(image.parent.props.className, /rotate/);
  act(() => image.props.onError());
  assert.equal(reversed.findAllByType('img').length, 0);
  assert.ok(reversed.findAllByType('span').some(span => span.children.includes('✨')));
  act(() => view.unmount());
});
