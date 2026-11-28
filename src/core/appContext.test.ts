import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_EMAIL,
  isAppleMobileDevice,
  isAuthorizedAdminEmail,
  resolveEffectiveDisplayMode,
} from './appContext';
import { getContextualTools } from './toolsRegistry';

test('messaging app keeps chat + privacy + universal tools active and dims unrelated tools', () => {
  const result = getContextualTools('', 'messaging');
  assert.equal(result.length, 17);

  const byId = new Map(result.map((item) => [item.tool.id, item]));
  assert.equal(byId.get('photo-blur')?.isActive, true);
  assert.equal(byId.get('exif-cleaner')?.isActive, true);
  assert.equal(byId.get('link-cleaner')?.isActive, true);
  assert.equal(byId.get('ad-blocker')?.isActive, true);
  assert.equal(byId.get('bg-remover')?.isActive, false);
  assert.equal(byId.get('file-hash')?.isActive, false);
  assert.equal(byId.get('text-diff')?.isActive, false);
});

test('gallery app keeps image + privacy + universal tools active and dims browser/game tools', () => {
  const result = getContextualTools('', 'gallery');
  const byId = new Map(result.map((item) => [item.tool.id, item]));

  assert.equal(byId.get('bg-remover')?.isActive, true);
  assert.equal(byId.get('photo-blur')?.isActive, true);
  assert.equal(byId.get('exif-cleaner')?.isActive, true);
  assert.equal(byId.get('image-converter')?.isActive, true);
  assert.equal(byId.get('color-palette')?.isActive, true);
  assert.equal(byId.get('file-hash')?.isActive, false);
  assert.equal(byId.get('screen-zapper')?.isActive, false);
});

test('general mode keeps all 17 power tools active', () => {
  const result = getContextualTools('', 'general');
  assert.equal(result.length, 17);
  assert.ok(result.every((item) => item.isActive === true));
});

test('Apple mobile devices force fullscreen while Android and Web allow drawer', () => {
  assert.equal(
    isAppleMobileDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5),
    true
  );
  assert.equal(
    isAppleMobileDevice('Mozilla/5.0 (Linux; Android 15; Pixel 9)', 5),
    false
  );
  assert.equal(resolveEffectiveDisplayMode('drawer', true), 'fullscreen');
  assert.equal(resolveEffectiveDisplayMode('drawer', false), 'drawer');
  assert.equal(resolveEffectiveDisplayMode('fullscreen', false), 'fullscreen');
});

test('only semihakkoyun9@gmail.com is authorized for AI admin settings', () => {
  assert.equal(isAuthorizedAdminEmail(ADMIN_EMAIL), true);
  assert.equal(isAuthorizedAdminEmail('  SEMIHAKKOYUN9@GMAIL.COM '), true);
  assert.equal(isAuthorizedAdminEmail('someone@gmail.com'), false);
  assert.equal(isAuthorizedAdminEmail(''), false);
});
