import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTrackingUrl, computeBufferHash, computeLineDiff } from './privacyTools';

test('cleanTrackingUrl strips utm, fbclid, igsh, and si trackers while keeping content params', () => {
  const res = cleanTrackingUrl(
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=abc123&utm_source=share&fbclid=xyz'
  );
  assert.equal(res.cleanUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(res.hadTrackers, true);
  assert.deepEqual(res.removedParams.sort(), ['fbclid', 'si', 'utm_source']);
});

test('computeLineDiff identifies same, removed, and added lines accurately', () => {
  const diff = computeLineDiff('satir 1\neski satir\nsatir 3', 'satir 1\nyeni satir\nsatir 3');
  assert.deepEqual(diff, [
    { type: 'same', text: 'satir 1' },
    { type: 'removed', text: 'eski satir' },
    { type: 'added', text: 'yeni satir' },
    { type: 'same', text: 'satir 3' },
  ]);
});

test('computeBufferHash produces valid SHA-256 hex digest', async () => {
  const data = new TextEncoder().encode('RimAI').buffer;
  const hash = await computeBufferHash(data, 'SHA-256');
  assert.equal(hash.length, 64);
  assert.match(hash, /^[0-9a-f]{64}$/);
});
