export interface LinkCleanResult {
  cleanUrl: string;
  removedParams: string[];
  hadTrackers: boolean;
}

const TRACKER_PARAM_PATTERNS: RegExp[] = [
  /^utm_/i,
  /^fbclid$/i,
  /^gclid$/i,
  /^dclid$/i,
  /^msclkid$/i,
  /^igshid$/i,
  /^igsh$/i,
  /^si$/i,
  /^feature$/i,
  /^ref$/i,
  /^ref_src$/i,
  /^ref_url$/i,
  /^mc_cid$/i,
  /^mc_eid$/i,
  /^_hsenc$/i,
  /^_hsmi$/i,
  /^yclid$/i,
  /^tt_medium$/i,
  /^tt_content$/i,
  /^spm$/i,
  /^share_id$/i,
];

export function isTrackerParam(name: string): boolean {
  return TRACKER_PARAM_PATTERNS.some((pattern) => pattern.test(name));
}

export function cleanTrackingUrl(rawUrl: string): LinkCleanResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Temizlenecek bir link girin.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error('Geçerli bir internet adresi (URL) değil.');
  }

  const removedParams: string[] = [];
  const keysToDelete: string[] = [];

  parsed.searchParams.forEach((_val, key) => {
    if (isTrackerParam(key)) {
      removedParams.push(key);
      keysToDelete.push(key);
    }
  });

  for (const key of keysToDelete) {
    parsed.searchParams.delete(key);
  }

  return {
    cleanUrl: parsed.toString(),
    removedParams: Array.from(new Set(removedParams)),
    hadTrackers: removedParams.length > 0,
  };
}

export interface DiffLine {
  type: 'same' | 'added' | 'removed';
  text: string;
}

/**
 * Computes a clean line-by-line diff between two texts.
 */
export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split(/\r?\n/);
  const b = newText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  // LCS dynamic programming table
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: 'same', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'removed', text: a[i] });
      i += 1;
    } else {
      result.push({ type: 'added', text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    result.push({ type: 'removed', text: a[i] });
    i += 1;
  }
  while (j < n) {
    result.push({ type: 'added', text: b[j] });
    j += 1;
  }

  return result;
}

export async function computeBufferHash(
  buffer: ArrayBuffer,
  algorithm: 'SHA-256' | 'SHA-1' = 'SHA-256'
): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(algorithm, buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
