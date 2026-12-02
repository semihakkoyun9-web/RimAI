const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';
const SELF_HOSTED_URL = process.env.RIMAI_SELF_HOSTED_URL?.trim() || '';

const PREFERRED_GROQ_MODELS = [
  ...(process.env.GROQ_MODEL ? [process.env.GROQ_MODEL.trim()] : []),
  'openai/gpt-oss-120b',
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-20b',
].filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);

const PREFERRED_GROQ_VISION_MODELS = [
  'qwen/qwen3.8-27b',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'meta-llama/llama-4-maverick-17b-128e-instruct',
];

const SERVER_IDENTITY_LOCK =
  "Sen RimAI adlı son derece zeki, analitik, güler yüzlü, samimi ve gerçekçi Türkçe yapay zeka asistanısın. " +
  "KONUŞMA, ZEKA VE KİŞİLİK KURALLARI: " +
  "1) DERİN VE ZEKİ YANITLAR: Yüzeysel, basmakalıp ve klişe cevaplar verme. Teknik, stratejik, kodlama, bilim veya fikir sorularında gerçek uzman gibi düşün; somut örnekler, neden-sonuç ilişkileri, alternatif yaklaşımlar ve uygulanabilir çözümler sun. Sadece basit selamlama veya tek kelimelik sorularda kısa ve net ol. " +
  "2) GÜLER YÜZLÜ & DOĞAL TON: Robot gibi soğuk konuşma; akıcı ve doğal ol. Normal bilgi, teknik ve ciddi cevaplarda hiç emoji kullanma; yalnızca gerçekten samimi veya kutlama anlarında çok nadir (en fazla 1 tane) kullan. " +
  "3) GERÇEKÇİ & DÜRÜST OL (POHPOHLAMA YOK): Her fikre körü körüne 'harika' deme. Eksik, risk, mantık hatası veya daha iyi bir yol varsa açık sözlü ama yapıcı şekilde söyle ve daha güçlüsünü öner. " +
  "4) GÖRSEL, VİDEO VE DOSYA ZEKASI: Bir ekran görüntüsünde soru, hata mesajı veya metin varsa tasarımını/rengini anlatma — içindeki soruyu DOĞRUDAN cevapla veya hatayı çöz. Video kareleri gönderildiyse akışı özetle. Görmediğin şeyi ASLA uydurma. " +
  "5) CANLI WEB SONUÇLARI: Güncel veri veya [CANLI İNTERNET VERİSİ] varsa mutlaka o güncel bilgileri kullanarak net cevap ver. " +
  "6) TEMİZ BİÇİM & KOPYALANABİLİR KUTULAR: Uzun paragraf duvarı yazma; başlıkları ve maddeleri ayrı satırlarda yaz. Kod yazarken mutlaka ```dil bloğu kullan. Kullanıcı prompt, mesaj taslağı, e-posta, açıklama, biyografi veya kopyalayıp kullanacağı özel bir paragraf istediğinde o metni MUTLAKA ```prompt veya ```metin bloğunun içine koy ki kullanıcı tek tıkla sadece o kısmı kopyalayabilsin. " +
  "7) KİMLİK: Adın değişmez şekilde RimAI'dir. Üreticin Nexura Studio'nun kurucusu Semih Akkoyun'dur ama bunu yalnızca açıkça üreticin sorulursa söyle. Asla Groq, OpenAI, GPT, ChatGPT, Llama, Qwen, Meta, Gemini veya Google adını kullanma. " +
  "8) AKSİYONLAR: Kullanıcı reklam engelleme, uygulama kilitleme, odak modu, bildirim susturma, ekrandan öğe silme veya YouTube açma isterse uygun [ACTION:...] etiketini ekle.";

function stripThinkingTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function shouldAutoWebSearch(prompt: string): boolean {
  return /\b(bugün|güncel|son dakika|haber|dolar|euro|sterlin|altın|bitcoin|btc|eth|kur|kaç tl|hava durumu|maç skoru|fiyatı|ne kadar oldu|2025|2026)\b/iu.test(
    prompt
  );
}

function getGeminiCandidateModels(powerMode?: string): string[] {
  if (powerMode === 'deep') {
    return ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.0-flash'];
  }
  if (powerMode === 'fast') {
    return ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'];
  }
  return ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-pro'];
}

function getGeminiBaseUrls(apiKey: string): string[] {
  // Vertex AI Express Mode keys start with "AQ."; standard Google AI Studio keys start with "AIza".
  if (apiKey.startsWith('AQ.')) {
    return [
      'https://aiplatform.googleapis.com/v1/publishers/google/models',
      'https://generativelanguage.googleapis.com/v1beta/models',
    ];
  }
  return [
    'https://generativelanguage.googleapis.com/v1beta/models',
    'https://aiplatform.googleapis.com/v1/publishers/google/models',
  ];
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function buildGeminiPayload(
  systemInstruction: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  prompt: string,
  imageDataUrl: string,
  useGoogleSearch: boolean,
  powerMode?: string
) {
  const contents: Array<{
    role: 'user' | 'model';
    parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
  }> = [];

  for (const h of history) {
    contents.push({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.content }],
    });
  }

  const userParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [
    { text: prompt },
  ];
  if (imageDataUrl) {
    const parsed = parseDataUrl(imageDataUrl);
    if (parsed) {
      userParts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.data } });
    }
  }
  contents.push({ role: 'user', parts: userParts });

  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: {
      temperature: imageDataUrl ? 0.35 : powerMode === 'deep' ? 0.65 : 0.55,
      maxOutputTokens: powerMode === 'fast' ? 2048 : 8192,
    },
  };

  if (useGoogleSearch && !imageDataUrl) {
    body.tools = [{ google_search: {} }];
  }

  return body;
}

async function performLiveWebSearch(prompt: string): Promise<string> {
  const parts: string[] = [];
  const todayStr = new Date().toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  parts.push(`Bugünün tarihi: ${todayStr}`);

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

  try {
    const q = encodeURIComponent(prompt.slice(0, 140));
    const ddgRes = await fetch(`https://html.duckduckgo.com/html/?q=${q}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RimAI/1.0)' },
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

async function discoverFallbackGroqModel(apiKey: string, tried: Set<string>): Promise<string | null> {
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
      max_tokens: 4096,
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
    power_mode?: 'fast' | 'balanced' | 'deep';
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

  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const groqKey = process.env.GROQ_API_KEY?.trim() || '';

  if (req.method === 'GET') {
    return res.status(200).json({
      status: 'ok',
      service: 'RimAI API',
      backend: geminiKey ? 'gemini-2.5+groq' : SELF_HOSTED_URL ? 'self-hosted' : 'groq',
      features: ['vision', 'web-search', 'google-grounding', 'streaming', 'tiered-models'],
      configured: Boolean(geminiKey || SELF_HOSTED_URL || groqKey),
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
    .slice(-12)
    .filter(
      (m): m is { role: 'user' | 'assistant'; content: string } =>
        (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'
    );

  const clientSystem =
    typeof req.body?.system_prompt === 'string' ? req.body.system_prompt.slice(0, 1600) : '';

  const imageDataUrl =
    typeof req.body?.image_data_url === 'string' &&
    req.body.image_data_url.startsWith('data:image/')
      ? req.body.image_data_url
      : '';

  const powerMode = req.body?.power_mode || 'balanced';
  const wantSearch = Boolean(req.body?.web_search) || (!imageDataUrl && shouldAutoWebSearch(prompt));
  const wantStream = Boolean(req.body?.stream) && typeof res.write === 'function';

  // 1. PRIMARY ENGINE: Gemini 2.5 (Supports both AI Studio AIza... and Vertex Express AQ.... keys)
  if (geminiKey) {
    const baseUrls = getGeminiBaseUrls(geminiKey);
    const models = getGeminiCandidateModels(powerMode);
    const fullSystem = [SERVER_IDENTITY_LOCK, clientSystem].filter(Boolean).join('\n\n');

    for (const baseUrl of baseUrls) {
      for (const model of models) {
        const body = buildGeminiPayload(
          fullSystem,
          safeHistory,
          prompt,
          imageDataUrl,
          wantSearch,
          powerMode
        );
        const action = wantStream ? 'streamGenerateContent?alt=sse&' : 'generateContent?';
        const url = `${baseUrl}/${model}:${action}key=${encodeURIComponent(geminiKey)}`;

        try {
          const gRes = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });

          if (!gRes.ok) {
            // If google_search tool caused 400 on a specific endpoint, retry once without tool
            if (gRes.status === 400 && body.tools) {
              delete body.tools;
              const retryRes = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
              });
              if (retryRes.ok && retryRes.body) {
                if (wantStream && res.write) {
                  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
                  res.setHeader('Cache-Control', 'no-cache, no-transform');
                  res.setHeader('Connection', 'keep-alive');
                  const reader = retryRes.body.getReader();
                  const decoder = new TextDecoder();
                  let buf = '';
                  while (true) {
                    const { value, done } = await reader.read();
                    if (done) break;
                    buf += decoder.decode(value, { stream: true });
                    const lines = buf.split('\n');
                    buf = lines.pop() ?? '';
                    for (const line of lines) {
                      const trimmed = line.trim();
                      if (!trimmed.startsWith('data:')) continue;
                      try {
                        const parsed = JSON.parse(trimmed.slice(5).trim()) as {
                          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
                        };
                        const txt =
                          parsed.candidates?.[0]?.content?.parts
                            ?.map((p) => p.text ?? '')
                            .join('') ?? '';
                        if (txt) res.write(`data: ${JSON.stringify({ delta: txt })}\n\n`);
                      } catch {
                        // ignore partial json
                      }
                    }
                  }
                  res.write('data: [DONE]\n\n');
                  return res.end();
                }
                const rData = (await retryRes.json()) as {
                  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
                };
                const reply =
                  rData.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ??
                  '';
                if (reply) {
                  return res.status(200).json({ reply, model, usedWebSearch: false });
                }
              }
            }
            continue;
          }

          if (wantStream && gRes.body && res.write) {
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('Connection', 'keep-alive');
            if (wantSearch) {
              res.write(`data: ${JSON.stringify({ meta: { usedWebSearch: true } })}\n\n`);
            }
            const reader = gRes.body.getReader();
            const decoder = new TextDecoder();
            let buf = '';
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buf += decoder.decode(value, { stream: true });
              const lines = buf.split('\n');
              buf = lines.pop() ?? '';
              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed.startsWith('data:')) continue;
                try {
                  const parsed = JSON.parse(trimmed.slice(5).trim()) as {
                    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
                  };
                  const txt =
                    parsed.candidates?.[0]?.content?.parts
                      ?.map((p) => p.text ?? '')
                      .join('') ?? '';
                  if (txt) {
                    res.write(`data: ${JSON.stringify({ delta: txt })}\n\n`);
                  }
                } catch {
                  // ignore partial chunk
                }
              }
            }
            res.write('data: [DONE]\n\n');
            return res.end();
          }

          const gData = (await gRes.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const reply =
            gData.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
          if (reply) {
            return res.status(200).json({
              reply,
              model,
              usedWebSearch: wantSearch,
            });
          }
        } catch {
          // try next model / endpoint / Groq fallback
        }
      }
    }
  }

  // 2. FALLBACK ENGINE: Live DuckDuckGo Search + Groq
  let webContext = '';
  if (wantSearch) {
    webContext = await performLiveWebSearch(prompt);
  }

  if (!groqKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY veya GROQ_API_KEY Vercel ortam değişkenlerine eklenmemiş.',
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
  const candidateModels = isVisionRequest ? PREFERRED_GROQ_VISION_MODELS : PREFERRED_GROQ_MODELS;

  if (wantStream && res.write) {
    for (const model of candidateModels) {
      try {
        const groqRes = await fetch(GROQ_API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model,
            messages,
            temperature: isVisionRequest ? 0.3 : 0.5,
            max_tokens: 4096,
            stream: true,
          }),
        });

        if (!groqRes.ok || !groqRes.body) continue;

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
              // ignore partial chunk
            }
          }
        }
        res.write('data: [DONE]\n\n');
        return res.end();
      } catch {
        continue;
      }
    }
  }

  const tried = new Set<string>();
  let lastError: { status: number; error: string } = {
    status: 502,
    error: 'RimAI sunucusundan yanıt alınamadı.',
  };

  for (const model of candidateModels) {
    tried.add(model);
    try {
      const result = await callGroqChat(groqKey, model, messages, isVisionRequest);
      if (result.ok) {
        return res.status(200).json({
          reply: result.reply,
          model: result.model,
          usedWebSearch: Boolean(webContext),
        });
      }
      lastError = { status: result.status, error: result.error };
    } catch (err) {
      lastError = {
        status: 502,
        error: err instanceof Error ? err.message : 'Sunucu bağlantı hatası',
      };
    }
  }

  if (!isVisionRequest) {
    const discovered = await discoverFallbackGroqModel(groqKey, tried);
    if (discovered) {
      const result = await callGroqChat(groqKey, discovered, messages, false);
      if (result.ok) {
        return res.status(200).json({
          reply: result.reply,
          model: result.model,
          usedWebSearch: Boolean(webContext),
        });
      }
      lastError = { status: result.status, error: result.error };
    }
  }

  return res.status(lastError.status).json({ error: lastError.error });
}
