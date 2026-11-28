import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  generateSecurePassword,
} from './quickUtilities';

test('generateSecurePassword respects length and character sets', () => {
  const pw = generateSecurePassword({
    length: 16,
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
  });
  assert.equal(pw.length, 16);
  assert.ok(/[A-Z]/.test(pw));
  assert.ok(/[a-z]/.test(pw));
  assert.ok(/\d/.test(pw));
  assert.equal(evaluatePasswordStrength(pw).label, 'Çok Güçlü');
});
