export interface ExtractedColor {
  hex: string;
  r: number;
  g: number;
  b: number;
  percentage: number;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function colorDistanceSq(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return dr * dr + dg * dg + db * db;
}

/**
 * Extracts dominant distinct colors from an RGBA pixel buffer (100% local, zero network).
 */
export function extractPaletteFromRgba(
  rgba: Uint8ClampedArray,
  maxColors = 6
): ExtractedColor[] {
  const buckets = new Map<string, { rSum: number; gSum: number; bSum: number; count: number }>();
  let totalSampled = 0;

  // Quantize into 24-step color buckets for fast, perceptually clean grouping
  const step = 24;
  for (let i = 0; i < rgba.length; i += 4) {
    const alpha = rgba[i + 3];
    if (alpha < 128) continue;

    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const key = `${Math.floor(r / step)},${Math.floor(g / step)},${Math.floor(b / step)}`;

    const entry = buckets.get(key);
    if (entry) {
      entry.rSum += r;
      entry.gSum += g;
      entry.bSum += b;
      entry.count += 1;
    } else {
      buckets.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
    }
    totalSampled += 1;
  }

  if (totalSampled === 0) return [];

  const sorted = Array.from(buckets.values())
    .map((b) => ({
      r: Math.round(b.rSum / b.count),
      g: Math.round(b.gSum / b.count),
      b: Math.round(b.bSum / b.count),
      count: b.count,
    }))
    .sort((a, b) => b.count - a.count);

  // Pick perceptually distinct colors (minimum Euclidean distance ~42)
  const minDistSq = 42 * 42;
  const selected: typeof sorted = [];
  for (const candidate of sorted) {
    if (selected.length >= maxColors) break;
    const isTooClose = selected.some((existing) => colorDistanceSq(existing, candidate) < minDistSq);
    if (!isTooClose) {
      selected.push(candidate);
    }
  }

  const selectedTotal = selected.reduce((sum, c) => sum + c.count, 0) || 1;
  return selected.map((c) => ({
    hex: rgbToHex(c.r, c.g, c.b),
    r: c.r,
    g: c.g,
    b: c.b,
    percentage: Math.max(1, Math.round((c.count / selectedTotal) * 100)),
  }));
}

/**
 * Loads an image URL onto an offscreen downsampled canvas and extracts its dominant color palette.
 */
export async function extractPaletteFromImageUrl(
  imageUrl: string,
  maxColors = 6
): Promise<ExtractedColor[]> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const maxDim = 96;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas bağlamı oluşturulamadı.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      resolve(extractPaletteFromRgba(imageData.data, maxColors));
    };
    img.onerror = () => reject(new Error('Görsel okunamadı.'));
    img.src = imageUrl;
  });
}
