interface IncomingTtsRequest {
  method?: string;
  body?: {
    text?: string;
  };
}

interface OutgoingTtsResponse {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => OutgoingTtsResponse;
  json: (data: unknown) => void;
  send?: (body: Buffer | Uint8Array | string) => void;
  end: (body?: Buffer | Uint8Array | string) => void;
}

function splitIntoChunks(text: string, maxLen = 175): string[] {
  const sentences = text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?…:;])\s+/);

  const chunks: string[] = [];
  let current = '';

  for (const s of sentences) {
    if (!s) continue;
    if ((current + ' ' + s).trim().length <= maxLen) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= maxLen) {
        current = s;
      } else {
        // Hard-split very long sentence by words
        const words = s.split(' ');
        let part = '';
        for (const w of words) {
          if ((part + ' ' + w).trim().length <= maxLen) {
            part = (part + ' ' + w).trim();
          } else {
            if (part) chunks.push(part);
            part = w.slice(0, maxLen);
          }
        }
        current = part;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks.slice(0, 12);
}

export default async function handler(req: IncomingTtsRequest, res: OutgoingTtsResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!rawText) return res.status(400).json({ error: 'Metin boş olamaz.' });

  const chunks = splitIntoChunks(rawText.slice(0, 1800));
  if (chunks.length === 0) return res.status(400).json({ error: 'Okunacak metin bulunamadı.' });

  try {
    const buffers: Buffer[] = [];
    for (const chunk of chunks) {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=tr&q=${encodeURIComponent(
        chunk
      )}`;
      const ttsRes = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Referer: 'https://translate.google.com/',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!ttsRes.ok) {
        return res.status(502).json({ error: 'Doğal ses servisi şu an yanıt vermedi.' });
      }
      const arr = await ttsRes.arrayBuffer();
      buffers.push(Buffer.from(arr));
    }

    const combined = Buffer.concat(buffers);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    if (res.send) {
      res.status(200).send?.(combined);
    } else {
      res.status(200).end(combined);
    }
  } catch {
    return res.status(502).json({ error: 'Ses akışı oluşturulamadı.' });
  }
}
