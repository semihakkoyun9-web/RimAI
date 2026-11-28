import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptNote, encryptNote } from './cryptoVault';

test('encryptNote and decryptNote round-trip UTF-8 Turkish text with AES-GCM', async () => {
  const secret = 'Gizli toplantı notu: İstanbul şubesi şifresi 2026-ÇĞİÖŞÜ!';
  const password = 'guclu-parola-42';

  const payload = await encryptNote(secret, password);
  assert.ok(payload.startsWith('KASA1:'));
  assert.notEqual(payload, secret);

  const decrypted = await decryptNote(payload, password);
  assert.equal(decrypted, secret);
});

test('decryptNote rejects wrong password', async () => {
  const payload = await encryptNote('Özel not içeriği', 'dogru-parola');
  await assert.rejects(() => decryptNote(payload, 'yanlis-parola'), /Parola hatalı/i);
});

test('decryptNote rejects invalid prefix or tampered ciphertext', async () => {
  await assert.rejects(() => decryptNote('INVALID:abc', 'parola'), /Geçersiz kasa formatı/i);

  const payload = await encryptNote('Kritik veri', 'parola123');
  const tampered = `${payload.slice(0, -4)}AAAA`;
  await assert.rejects(() => decryptNote(tampered, 'parola123'), /Parola hatalı|bozuk/i);
});

test('encryptNote validates empty text and short password', async () => {
  await assert.rejects(() => encryptNote('   ', 'parola123'), /boş olamaz/i);
  await assert.rejects(() => encryptNote('Not', '123'), /en az 4 karakter/i);
});
