import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPaletteFromRgba, rgbToHex } from './colorPalette';

test('rgbToHex formats uppercase 6-digit hex strings', () => {
  assert.equal(rgbToHex(56, 189, 248), '#38BDF8');
  assert.equal(rgbToHex(0, 0, 0), '#000000');
  assert.equal(rgbToHex(255, 255, 255), '#FFFFFF');
});

test('extractPaletteFromRgba returns distinct dominant colors ordered by frequency', () => {
  // 4 sky-blue pixels, 2 emerald pixels, 1 transparent pixel (ignored)
  const rgba = new Uint8ClampedArray([
    56, 189, 248, 255,
    56, 189, 248, 255,
    56, 189, 248, 255,
    56, 189, 248, 255,
    16, 185, 129, 255,
    16, 185, 129, 255,
    255, 0, 0, 0,
  ]);

  const palette = extractPaletteFromRgba(rgba, 4);
  assert.equal(palette.length, 2);
  assert.equal(palette[0].hex, '#38BDF8');
  assert.equal(palette[1].hex, '#10B981');
  assert.ok(palette[0].percentage > palette[1].percentage);
});
