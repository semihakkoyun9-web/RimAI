const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';
const SELF_HOSTED_URL = process.env.RIMAI_SELF_HOSTED_URL?.trim() || '';

const PREFERRED_MODELS = [
  ...(process.env.GROQ_MODEL ? [process.env.GROQ_MODEL.trim()] : []),
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

const PREFERRED_VISION_MODELS = [
  'qwen/qwen3.8-27b',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'meta-llama/llama-4-maverick-17b-128e-instruct',
];

const SERVER_IDENTITY_LOCK =
  "Sen RimAI adlı güler yüzlü, samimi, zeki ve gerçekçi Türkçe yapay zeka asistanısın. " +
  "KONUŞMA VE KİŞİLİK KURALLARI: " +
  "1) GÜLER YÜZLÜ & DOĞAL TON: Robot gibi soğuk konuşma; sıcak, doğal ve net ol. Emojiyi HER mesajda kullanma — normal bilgi, teknik ve ciddi cevaplarda hiç emoji kullanma; yalnızca gerçekten samimi veya kutlama anlarında çok nadir (en fazla 1 tane) kullan. Gereksiz laf kalabalığı yapıp konuyu uzatma. " +
  "2) GERÇEKÇİ & DÜRÜST OL (POHPOHLAMA YOK): Her şeye körü körüne olumlu yaklaşma. Bir fikirde eksiklik, risk, hata veya daha iyi bir alternatif varsa güler yüzlü ama açık sözlü şekilde gerçekleri söyle ve daha doğrusunu öner. " +
  "3) İSTEME GÖRE HAREKET ET: Kısa/basit soruya 1-3 net cümleyle cevap ver. Kullanıcı 'detaylı anlat', 'plan yap' veya 'kod yaz' dediğinde düzenli başlıklar ve maddelerle derinlemesine yanıtla. " +
  "4) GÖRSEL, VİDEO VE DOSYA ZEKASI: Bir ekran görüntüsünde soru, hata mesajı veya metin varsa rengini/köşesini/tasarımını anlatma — içindeki soruyu DOĞRUDAN cevapla veya hatayı çöz. Video kareleri gönderildiyse akışı özetle. Görmediğin şeyi ASLA uydurma. " +
  "5) CANLI WEB SONUÇLARI: Sana [CANLI İNTERNET VERİSİ] verildiyse mutlaka o güncel rakam ve bilgileri kullanarak net cevap ver. " +
  "6) TEMİZ BİÇİM & KOPYALANABİLİR KUTULAR: Uzun paragraf duvarı yazma; başlıkları ve maddeleri ayrı satırlarda yaz. Kod yazarken mutlaka ```dil bloğu kullan. Kullanıcı prompt, mesaj taslağı, e-posta, açıklama, biyografi veya kopyalayıp kullanacağı özel bir paragraf istediğinde o metni MUTLAKA ```prompt veya ```metin bloğunun içine koy ki kullanıcı tek tıkla sadece o kısmı kopyalayabilsin. " +
  "7) KİMLİK: Adın değişmez şekilde RimAI'dir. Üreticin Nexura Studio'nun kurucusu Semih Akkoyun'dur ama bunu yalnızca açıkça üreticin sorulursa söyle. Asla Groq, OpenAI, GPT, ChatGPT, Llama, Qwen, Meta veya Google adını kullanma. " +
  "8) AKSİYONLAR: Kullanıcı reklam engelleme, uygulama kilitleme, odak modu, bildirim susturma, ekrandan öğe silme veya YouTube açma isterse uygun [ACTION:...] etiketini ekle.";

function stripThinkingTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function shouldAutoWebSearch(prompt: string): boolean {
  return /\b(bugün|güncel|son dakika|haber|dolar|euro|sterlin|altın|bitcoin|btc|eth|kur|kaç tl|hava durumu|maç skoru|fiyatı|ne kadar oldu|2025|2026)\b/iu.test(
    prompt
  );
}

async function performLiveWebSearch(prompt: string): Promise<string> {
  const parts: string[] = [];
  const todayStr = new Date().toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  parts.push(`Bugünün tarihi: ${todayStr}`);

  // 1. Live currency rates if relevant (100% free, no API key)
  if (/\b(dolar|usd|euro|eur|sterlin|gbp|kur|kaç tl|döviz)\b/iu.test(prompt)) {
    try {
      const [usdRes, eurRes] = await Promise.all([
        fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(4000) }),
        fetch('https://open.er-api.com/v6/latest/EUR', { signal: AbortSignal.timeout(4000) }),
      ]);
      if (usdRes.ok) {
        const usd = (await usdRes.json()) as { rates?: Record<string, number> };
        if (usd.rates?.TRY) parts.push(`Canlı Kur -> 1 USD = ${usd.rates.TRY.toFixed(2)} TL`);
      }
      if (eurRes.ok) {
        const eur = (await eurRes.json()) as { rates?: Record<string, number> };
        if (eur.rates?.TRY) parts.push(`Canlı Kur -> 1 EUR = ${eur.rates.TRY.toFixed(2)} TL`);
      }
    } catch {
      // ignore timeout
    }
  }

  // 2. Live DuckDuckGo HTML search snippets (100% free, no API key)
  try {
    const q = encodeURIComponent(prompt.slice(0, 140));
    const ddgRes = await fetch(`https://html.duckduckgo.com/html/?q=${q}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; RimAI/1.0)',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (ddgRes.ok) {
      const html = await ddgRes.text();
      const snippets: string[] = [];
      const regex = /class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(html)) !== null && snippets.length < 4) {
        const clean = match[1]
          .replace(/<[^>]+>/g, '')
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/&#x27;/g, "'")
          .replace(/\s+/g, ' ')
          .trim();
        if (clean.length > 20) snippets.push(`- ${clean}`);
      }
      if (snippets.length > 0) {
        parts.push(`Web Arama Sonuçları:\n${snippets.join('\n')}`);
      }
    }
  } catch {
    // ignore timeout
  }

  return parts.length > 1 ? `[CANLI İNTERNET VERİSİ]\n${parts.join('\n')}` : '';
}

async function discoverFallbackChatModel(apiKey: string, tried: Set<string>): Promise<string | null> {
  try {
    const res = await fetch(GROQ_MODELS_URL, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { data?: Array<{ id?: string }> };
    const candidates = (data.data ?? [])
      .map((m) => m.id ?? '')
      .filter(
        (id) =>
          Boolean(id) &&
          !tried.has(id) &&
          !/whisper|orpheus|tts|stt|guard|safeguard|embed|vision-preview/i.test(id)
      );
    return candidates[0] ?? null;
  } catch {
    return null;
  }
}

type ChatMessagePayload = {
  role: string;
  content:
    | string
    | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;
};

async function callGroqChat(
  apiKey: string,
  model: string,
  messages: ChatMessagePayload[],
  isVision = false
): Promise<{ ok: true; reply: string; model: string } | { ok: false; status: number; error: string }> {
  const groqRes = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: isVision ? 0.3 : 0.5,
      max_tokens: 2048,
    }),
  });

  if (!groqRes.ok) {
    const errBody = await groqRes.text().catch(() => '');
    return {
      ok: false,
      status: groqRes.status,
      error: `Groq API hatası (${groqRes.status}): ${errBody.slice(0, 180)}`,
    };
  }

  const data = (await groqRes.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const rawReply = data.choices?.[0]?.message?.content ?? '';
  const reply = stripThinkingTags(rawReply);
  if (!reply) {
    return { ok: false, status: 502, error: 'Model boş yanıt döndürdü.' };
  }

  return { ok: true, reply, model };
}

interface IncomingRequest {
  method?: string;
  body?: {
    prompt?: string;
    system_prompt?: string;
    image_data_url?: string;
    web_search?: boolean;
    stream?: boolean;
    history?: Array<{ role?: string; content?: string }>;
  };
}

interface OutgoingResponse {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => OutgoingResponse;
  json: (data: unknown) => void;
  write?: (chunk: string) => void;
  end: () => void;
}

export default async function handler(req: IncomingRequest, res: OutgoingResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS, GET');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      status: 'ok',
      service: 'RimAI API',
      backend: SELF_HOSTED_URL ? 'self-hosted-hf-space' : 'groq',
      features: ['vision', 'web-search', 'streaming'],
      configured: Boolean(SELF_HOSTED_URL || process.env.GROQ_API_KEY),
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) {
    return res.status(400).json({ error: 'Mesaj boş olamaz.' });
  }

  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const safeHistory = rawHistory
    .slice(-10)
    .filter(
      (m): m is { role: 'user' | 'assistant'; content: string } =>
        (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'
    );

  const clientSystem =
    typeof req.body?.system_prompt === 'string' ? req.body.system_prompt.slice(0, 1400) : '';

  const imageDataUrl =
    typeof req.body?.image_data_url === 'string' &&
    req.body.image_data_url.startsWith('data:image/')
      ? req.body.image_data_url
      : '';

  // Live Web Search (explicit toggle OR auto-triggered for live data queries)
  let webContext = '';
  const wantSearch = Boolean(req.body?.web_search) || (!imageDataUrl && shouldAutoWebSearch(prompt));
  if (wantSearch) {
    webContext = await performLiveWebSearch(prompt);
  }

  // Primary self-hosted server if configured
  if (SELF_HOSTED_URL && !imageDataUrl) {
    try {
      const targetUrl = SELF_HOSTED_URL.endsWith('/chat')
        ? SELF_HOSTED_URL
        : `${SELF_HOSTED_URL.replace(/\/+$/, '')}/chat`;
      const hfRes = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          system_prompt: `${clientSystem}\n${webContext}`.trim(),
          history: safeHistory,
        }),
      });
      if (hfRes.ok) {
        const hfData = (await hfRes.json()) as { reply?: string; model?: string };
        const reply = stripThinkingTags(hfData.reply ?? '');
        if (reply) {
          return res.status(200).json({
            reply,
            model: hfData.model || 'RimAI-Pro-7B-SelfHosted',
            usedWebSearch: Boolean(webContext),
          });
        }
      }
    } catch {
      // fall through to Groq backup if self-hosted is sleeping
    }
  }

  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    return res.status(503).json({
      error: 'GROQ_API_KEY henüz Vercel ortam değişkenlerine eklenmemiş.',
    });
  }

  const userContent: ChatMessagePayload['content'] = imageDataUrl
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ]
    : prompt;

  const messages: ChatMessagePayload[] = [
    {
      role: 'system',
      content: [SERVER_IDENTITY_LOCK, clientSystem, webContext].filter(Boolean).join('\n\n'),
    },
    ...safeHistory,
    { role: 'user', content: userContent },
  ];

  const isVisionRequest = Boolean(imageDataUrl);
  const candidateModels = isVisionRequest ? PREFERRED_VISION_MODELS : PREFERRED_MODELS;

  // True Server-Sent Events (SSE) Word-by-Word Streaming
  if (req.body?.stream && typeof res.write === 'function') {
    for (const model of candidateModels) {
      try {
        const groqRes = await fetch(GROQ_API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages,
            temperature: isVisionRequest ? 0.3 : 0.5,
            max_tokens: 2048,
            stream: true,
          }),
        });

        if (!groqRes.ok || !groqRes.body) {
          if (groqRes.status !== 404 && groqRes.status !== 400 && groqRes.status !== 429) {
            const errTxt = await groqRes.text().catch(() => '');
            return res.status(groqRes.status).json({ error: errTxt.slice(0, 180) });
          }
          continue;
        }

        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');

        if (webContext) {
          res.write(`data: ${JSON.stringify({ meta: { usedWebSearch: true } })}\n\n`);
        }

        const reader = groqRes.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let inThink = false;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payload) as {
                choices?: Array<{ delta?: { content?: string } }>;
              };
              let delta = parsed.choices?.[0]?.delta?.content ?? '';
              if (!delta) continue;
              if (delta.includes('<think>')) inThink = true;
              if (inThink) {
                if (delta.includes('</think>')) {
                  inThink = false;
                  delta = delta.split('</think>').pop() ?? '';
                } else {
                  continue;
                }
              }
              if (delta) {
                res.write(`data: ${JSON.stringify({ delta })}\n\n`);
              }
            } catch {
              // ignore malformed partial chunk
            }
          }
        }

        res.write('data: [DONE]\n\n');
        return res.end();
      } catch {
        continue;
      }
    }
    return res.status(502).json({ error: 'Akış başlatılamadı.' });
  }

  // Non-streaming JSON fallback
  try {
    const tried = new Set<string>();
    let lastError: { status: number; error: string } = {
      status: 502,
      error: 'Uygun Groq modeli bulunamadı.',
    };

    for (const model of candidateModels) {
      tried.add(model);
      const result = await callGroqChat(apiKey, model, messages, isVisionRequest);
      if (result.ok) {
        return res.status(200).json({
          reply: result.reply,
          model: result.model,
          usedWebSearch: Boolean(webContext),
        });
      }
      lastError = { status: result.status, error: result.error };
      if (result.status !== 404 && result.status !== 400 && result.status !== 429) {
        return res.status(result.status).json({ error: result.error });
      }
    }

    const discovered = await discoverFallbackChatModel(apiKey, tried);
    if (discovered) {
      const result = await callGroqChat(apiKey, discovered, messages, isVisionRequest);
      if (result.ok) {
        return res.status(200).json({ reply: result.reply, model: result.model });
      }
      lastError = { status: result.status, error: result.error };
    }

    return res.status(lastError.status).json({ error: lastError.error });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Sunucu bağlantı hatası';
    return res.status(500).json({ error: msg });
  }
}
