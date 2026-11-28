import test from 'node:test';
import assert from 'node:assert/strict';
import { addClipboardItem, detectClipboardCategory } from './smartClipboard';

test('detectClipboardCategory identifies IBAN, URL, email, phone, code, and note', () => {
  assert.equal(detectClipboardCategory('TR33 0006 1005 1978 6457 8413 26'), 'iban');
  assert.equal(detectClipboardCategory('https://rimai.app/tools'), 'url');
  assert.equal(detectClipboardCategory('semih@rimai.app'), 'email');
  assert.equal(detectClipboardCategory('+90 532 123 45 67'), 'phone');
  assert.equal(detectClipboardCategory('482910'), 'code');
  assert.equal(detectClipboardCategory('const x = () => true;'), 'code');
  assert.equal(detectClipboardCategory('Akşam süt ve ekmek al'), 'note');
});

test('addClipboardItem deduplicates and bumps existing item to top', () => {
  let list = addClipboardItem([], 'https://example.com');
  list = addClipboardItem(list, 'TR33 0006 1005 1978 6457 8413 26');
  list = addClipboardItem(list, 'https://example.com');

  assert.equal(list.length, 2);
  assert.equal(list[0].content, 'https://example.com');
});
