import test from 'node:test';
import assert from 'node:assert/strict';
import { drawStrip, stripMetrics, shareOrDownload } from '../src/lib/photobooth.js';

test('story dimensions, proportional crops and captions', () => {
  const { W, H } = stripMetrics('story');
  assert.deepEqual([W,H], [1080,1920]);
  assert.equal(stripMetrics('pastel').W, 808);
  const crops = [], labels = [];
  const ctx = new Proxy({
    drawImage: (...args) => crops.push(args),
    fillText: label => labels.push(label),
    createLinearGradient: () => ({ addColorStop() {} }),
  }, { get: (target, name) => target[name] ?? (() => {}) });
  drawStrip(ctx, { frameId: 'story', images: [300,800,1600].map(width => ({width,height:800})), dateText: '01/02/2026' });
  assert.equal(crops.length, 3);
  for (const [,,,sw,sh,,,w,h] of crops) assert.ok(Math.abs(sw/sh - w/h) < 1e-8);
  assert.deepEqual(labels, ['NoVemore','01/02/2026']);
});

test('share cancel never downloads, unsupported files download once', async () => {
  let downloads = 0, shares = 0;
  const device = {
    canShare: ({ files }) => files[0] === 'png',
    share: async () => { shares++; throw new DOMException('cancel', 'AbortError'); },
  };
  await shareOrDownload('png', () => downloads++, device);
  assert.equal(shares, 1);
  assert.equal(downloads, 0);
  await shareOrDownload('other', () => downloads++, device);
  assert.equal(downloads, 1);
});
