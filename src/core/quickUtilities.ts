export interface PasswordOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
}

export function generateSecurePassword(opts: PasswordOptions): string {
  const len = Math.max(6, Math.min(64, Math.round(opts.length)));
  const sets: string[] = [];
  if (opts.lowercase) sets.push('abcdefghijkmnopqrstuvwxyz');
  if (opts.uppercase) sets.push('ABCDEFGHJKLMNPQRSTUVWXYZ');
  if (opts.numbers) sets.push('23456789');
  if (opts.symbols) sets.push('!@#$%^&*()-_=+[]{}?');

  if (sets.length === 0) {
    sets.push('abcdefghijkmnopqrstuvwxyz23456789');
  }

  const allChars = sets.join('');
  const randBytes = new Uint32Array(len);
  globalThis.crypto.getRandomValues(randBytes);

  const chars: string[] = [];
  for (let i = 0; i < sets.length && i < len; i += 1) {
    const set = sets[i];
    chars.push(set[randBytes[i] % set.length]);
  }
  for (let i = chars.length; i < len; i += 1) {
    chars.push(allChars[randBytes[i] % allChars.length]);
  }

  const shuffleBytes = new Uint32Array(chars.length);
  globalThis.crypto.getRandomValues(shuffleBytes);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = shuffleBytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function evaluatePasswordStrength(password: string): {
  label: 'Zayıf' | 'Orta' | 'Güçlü' | 'Çok Güçlü';
  score: number;
} {
  let score = 0;
  if (password.length >= 8) score += 20;
  if (password.length >= 12) score += 20;
  if (password.length >= 16) score += 15;
  if (/[a-z]/.test(password)) score += 10;
  if (/[A-Z]/.test(password)) score += 10;
  if (/\d/.test(password)) score += 10;
  if (/[^a-zA-Z0-9]/.test(password)) score += 15;

  const clamped = Math.min(100, score);
  if (clamped >= 85) return { label: 'Çok Güçlü', score: clamped };
  if (clamped >= 65) return { label: 'Güçlü', score: clamped };
  if (clamped >= 40) return { label: 'Orta', score: clamped };
  return { label: 'Zayıf', score: clamped };
}
