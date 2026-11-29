import JSZip from 'jszip';

export interface ParsedAttachment {
  name: string;
  type: 'image' | 'video' | 'pdf' | 'zip' | 'text';
  sizeLabel: string;
  /** Compressed base64 data URL for Vision models (images & video keyframe grids) */
  imageDataUrl?: string;
  /** Extracted text content for PDF, ZIP, or text/code files */
  extractedText?: string;
  summaryInfo: string;
}

const TEXT_EXTENSIONS = new Set([
  'txt', 'md', 'json', 'js', 'jsx', 'ts', 'tsx', 'py', 'html', 'htm', 'css', 'scss',
  'xml', 'yaml', 'yml', 'csv', 'sql', 'java', 'kt', 'c', 'cpp', 'h', 'cs', 'go',
  'rs', 'php', 'rb', 'sh', 'env', 'ini', 'toml', 'gradle', 'log',
]);

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

async function compressImageToDataUrl(file: File, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas başlatılamadı.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Görsel okunamadı.'));
    };
    img.src = objectUrl;
  });
}

async function extractPdfText(file: File): Promise<{ text: string; pages: number }> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  const maxPages = Math.min(pdf.numPages, 20);
  const chunks: string[] = [];
  let totalChars = 0;

  for (let p = 1; p <= maxPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (pageText) {
      chunks.push(`--- Sayfa ${p} ---\n${pageText}`);
      totalChars += pageText.length;
    }
    if (totalChars >= 12000) break;
  }

  return {
    pages: pdf.numPages,
    text: chunks.join('\n\n').slice(0, 12500),
  };
}

async function extractZipContents(file: File): Promise<{ text: string; fileCount: number }> {
  const zip = await JSZip.loadAsync(file);
  const allEntries = Object.values(zip.files).filter((entry) => !entry.dir);
  const fileNames = allEntries.map((e) => e.name);

  const lines: string[] = [
    `ZIP İçeriği (${allEntries.length} dosya):`,
    ...fileNames.slice(0, 60).map((n) => `- ${n}`),
  ];
  if (fileNames.length > 60) {
    lines.push(`... ve ${fileNames.length - 60} dosya daha.`);
  }

  let budget = 10500;
  let readCount = 0;
  for (const entry of allEntries) {
    if (readCount >= 12 || budget <= 400) break;
    const ext = getExtension(entry.name);
    if (!TEXT_EXTENSIONS.has(ext)) continue;
    if (entry.name.includes('node_modules/') || entry.name.includes('dist/')) continue;
    try {
      const content = await entry.async('string');
      const snippet = content.slice(0, Math.min(2200, budget)).trim();
      if (snippet) {
        lines.push(`\n=== Dosya: ${entry.name} ===\n${snippet}`);
        budget -= snippet.length;
        readCount += 1;
      }
    } catch {
      // skip binary/unreadable file
    }
  }

  return {
    fileCount: allEntries.length,
    text: lines.join('\n').slice(0, 12500),
  };
}

async function extractVideoStoryboard(file: File): Promise<{ dataUrl: string; durationSec: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;

    const cleanup = () => URL.revokeObjectURL(url);

    video.onerror = () => {
      cleanup();
      reject(new Error('Video dosyası okunamadı.'));
    };

    video.onloadedmetadata = async () => {
      try {
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 2;
        const times = [0.1, 0.35, 0.65, 0.9].map((r) => Math.min(duration - 0.05, Math.max(0.05, duration * r)));
        const cellW = 512;
        const cellH = 288;
        const canvas = document.createElement('canvas');
        canvas.width = cellW * 2;
        canvas.height = cellH * 2;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas başlatılamadı.');
        ctx.fillStyle = '#040915';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (let i = 0; i < times.length; i += 1) {
          await new Promise<void>((resSeek) => {
            const onSeeked = () => {
              video.removeEventListener('seeked', onSeeked);
              resSeek();
            };
            video.addEventListener('seeked', onSeeked);
            video.currentTime = times[i];
          });
          const col = i % 2;
          const row = Math.floor(i / 2);
          ctx.drawImage(video, col * cellW, row * cellH, cellW, cellH);
        }

        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        cleanup();
        resolve({ dataUrl, durationSec: Math.round(duration) });
      } catch (err) {
        cleanup();
        reject(err);
      }
    };
  });
}

export async function parseChatAttachment(file: File): Promise<ParsedAttachment> {
  const ext = getExtension(file.name);
  const sizeLabel = formatFileSize(file.size);

  if (file.type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
    const imageDataUrl = await compressImageToDataUrl(file);
    return {
      name: file.name,
      type: 'image',
      sizeLabel,
      imageDataUrl,
      summaryInfo: `Görsel hazır (${sizeLabel})`,
    };
  }

  if (file.type.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v'].includes(ext)) {
    const { dataUrl, durationSec } = await extractVideoStoryboard(file);
    return {
      name: file.name,
      type: 'video',
      sizeLabel,
      imageDataUrl: dataUrl,
      summaryInfo: `Video (${durationSec}sn • 4 kare analiz, ${sizeLabel})`,
    };
  }

  if (file.type === 'application/pdf' || ext === 'pdf') {
    const { text, pages } = await extractPdfText(file);
    if (!text.trim()) {
      throw new Error('Bu PDF yalnızca taranmış görsel içeriyor olabilir (metin bulunamadı).');
    }
    return {
      name: file.name,
      type: 'pdf',
      sizeLabel,
      extractedText: text,
      summaryInfo: `PDF (${pages} sayfa, ${sizeLabel})`,
    };
  }

  if (file.type.includes('zip') || ext === 'zip') {
    const { text, fileCount } = await extractZipContents(file);
    return {
      name: file.name,
      type: 'zip',
      sizeLabel,
      extractedText: text,
      summaryInfo: `ZIP arşivi (${fileCount} dosya, ${sizeLabel})`,
    };
  }

  if (TEXT_EXTENSIONS.has(ext) || file.type.startsWith('text/')) {
    const text = (await file.text()).slice(0, 12500);
    return {
      name: file.name,
      type: 'text',
      sizeLabel,
      extractedText: text,
      summaryInfo: `Metin/Kod (${sizeLabel})`,
    };
  }

  throw new Error('Desteklenen formatlar: Görsel (PNG/JPG/WebP), PDF, ZIP ve metin/kod dosyaları.');
}

/**
 * Generates a free, card-free AI image URL via Pollinations.ai (Flux model).
 */
export function buildGeneratedImageUrl(prompt: string): string {
  const clean = prompt.trim().slice(0, 400);
  const seed = Math.floor(Math.random() * 1_000_000);
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(clean)}?width=1024&height=1024&nologo=true&seed=${seed}`;
}
