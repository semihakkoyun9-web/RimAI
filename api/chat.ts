const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODELS_URL = 'https://api.groq.com/openai/v1/models';
const OPENROUTER_API_URL = 'https://openrouter.ai/api/v1/chat/completions';
const CEREBRAS_API_URL = 'https://api.cerebras.ai/v1/chat/completions';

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

const OPENROUTER_CODE_MODELS = [
  'deepseek/deepseek-r1:free',
  'qwen/qwen3-coder:free',
  'meta-llama/llama-4-maverick:free',
];

const OPENROUTER_GENERAL_MODELS = [
  'deepseek/deepseek-r1:free',
  'meta-llama/llama-4-maverick:free',
  'google/gemma-3-27b-it:free',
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
  "7) KİMLİK: Adın değişmez şekilde RimAI'dir. Üreticin Nexura Studio'nun kurucusu Semih Akkoyun'dur ama bunu yalnızca açıkça üreticin sorulursa söyle. Asla Groq, OpenAI, GPT, ChatGPT, Llama, Qwen, DeepSeek, OpenRouter, Cerebras, Meta, Gemini veya Google adını kullanma. " +
  "8) AKSİYONLAR: Kullanıcı reklam engelleme, uygulama kilitleme, odak modu, bildirim susturma, ekrandan öğe silme veya YouTube açma isterse uygun [ACTION:...] etiketini ekle.";

function stripThinkingTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function isCodeOrMathPrompt(prompt: string): boolean {
  return /\b(kod|code|python|javascript|typescript|react|css|html|sql|api|bug|hata|algoritma|fonksiyon|denklem|matematik|hesapla|türev|integral|regex|json|docker|git)\b/iu.test(
    prompt
  );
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
      temperature: imageDataUrl ? 0.35 : powerMode === 'deep' ? 0.6 : 0.52,
      maxOutputTokens: powerMode === 'fast' ? 2048 : 8192,
    },
  };

  if (useGoogleSearch && !imageDataUrl) {
    body.tools = [{ google_search: {} }];
  }

  return body;
}

async function fetchCleanPageText(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RimAI/2.0)' },
      signal: AbortSignal.timeout(3200),
    });
    if (!res.ok) return '';
    const html = await res.text();
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned.slice(0, 1200);
  } catch {
    return '';
  }
}

async function performLiveWebSearch(prompt: string, deepRead = false): Promise<string> {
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
        fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(3500) }),
        fetch('https://open.er-api.com/v6/latest/EUR', { signal: AbortSignal.timeout(3500) }),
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
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RimAI/2.0)' },
      signal: AbortSignal.timeout(4500),
    });
    if (ddgRes.ok) {
      const html = await ddgRes.text();
      const snippets: string[] = [];
      const urls: string[] = [];

      const snippetRegex = /class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
      let match: RegExpExecArray | null;
      while ((match = snippetRegex.exec(html)) !== null && snippets.length < 5) {
        const clean = match[1]
          .replace(/<[^>]+>/g, '')
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/&#x27;/g, "'")
          .replace(/\s+/g, ' ')
          .trim();
        if (clean.length > 20) snippets.push(`- ${clean}`);
      }

      if (deepRead) {
        const linkRegex = /class="result__a"[^>]*href="([^"]+)"/gi;
        while ((match = linkRegex.exec(html)) !== null && urls.length < 2) {
          let href = match[1];
          const uddgMatch = href.match(/uddg=([^&]+)/);
          if (uddgMatch) href = decodeURIComponent(uddgMatch[1]);
          if (href.startsWith('http://') || href.startsWith('https://')) {
            urls.push(href);
          }
        }
      }

      if (snippets.length > 0) {
        parts.push(`Web Arama Özetleri:\n${snippets.join('\n')}`);
      }

      if (deepRead && urls.length > 0) {
        const pages = await Promise.all(urls.map((u) => fetchCleanPageText(u)));
        pages.forEach((txt, i) => {
          if (txt.length > 120) {
            parts.push(`Kaynak Sayfa ${i + 1} (${urls[i]}):\n${txt}`);
          }
        });
      }
    }
  } catch {
    // ignore timeout
  }

  return parts.length > 1 ? `[CANLI İNTERNET VERİSİ]\n${parts.join('\n\n')}` : '';
}

type ChatMessagePayload = {
  role: string;
  content:
    | string
    | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>;
};

async function callOpenAICompatible(
  apiUrl: string,
  apiKey: string,
  model: string,
  messages: ChatMessagePayload[],
  extraHeaders?: Record<string, string>,
  maxTokens = 4096
): Promise<{ ok: true; reply: string; model: string } | { ok: false; status: number; error: string }> {
  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        ...(extraHeaders ?? {}),
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.5,
        max_tokens: maxTokens,
      }),
      signal: AbortSignal.timeout(22000),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return { ok: false, status: res.status, error: errBody.slice(0, 180) };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = stripThinkingTags(data.choices?.[0]?.message?.content ?? '');
    if (!reply) return { ok: false, status: 502, error: 'Boş yanıt' };
    return { ok: true, reply, model };
  } catch (err) {
    return { ok: false, status: 502, error: err instanceof Error ? err.message : 'Bağlantı hatası' };
  }
}

async function callGeminiOnce(
  geminiKey: string,
  systemInstruction: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  prompt: string,
  imageDataUrl: string,
  useGoogleSearch: boolean,
  powerMode?: string
): Promise<string | null> {
  const baseUrls = getGeminiBaseUrls(geminiKey);
  const models = getGeminiCandidateModels(powerMode);

  for (const baseUrl of baseUrls) {
    for (const model of models) {
      const body = buildGeminiPayload(
        systemInstruction,
        history,
        prompt,
        imageDataUrl,
        useGoogleSearch,
        powerMode
      );
      const url = `${baseUrl}/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`;
      try {
        const gRes = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(22000),
        });
        if (!gRes.ok) {
          if (gRes.status === 400 && body.tools) {
            delete body.tools;
            const retry = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
              signal: AbortSignal.timeout(20000),
            });
            if (retry.ok) {
              const rData = (await retry.json()) as {
                candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
              };
              const txt =
                rData.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ??
                '';
              if (txt) return txt;
            }
          }
          continue;
        }
        const data = (await gRes.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const txt =
          data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
        if (txt) return txt;
      } catch {
        continue;
      }
    }
  }
  return null;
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

function streamTextAsSSE(res: OutgoingResponse, text: string, usedWebSearch: boolean) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  if (usedWebSearch) {
    res.write?.(`data: ${JSON.stringify({ meta: { usedWebSearch: true } })}\n\n`);
  }
  const chunkSize = 24;
  for (let i = 0; i < text.length; i += chunkSize) {
    res.write?.(`data: ${JSON.stringify({ delta: text.slice(i, i + chunkSize) })}\n\n`);
  }
  res.write?.('data: [DONE]\n\n');
  res.end();
}

export default async function handler(req: IncomingRequest, res: OutgoingResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS, GET');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const groqKey = process.env.GROQ_API_KEY?.trim() || '';
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim() || '';
  const cerebrasKey = process.env.CEREBRAS_API_KEY?.trim() || '';

  const activeProviders = [
    geminiKey ? 'gemini' : null,
    groqKey ? 'groq' : null,
    openRouterKey ? 'openrouter' : null,
    cerebrasKey ? 'cerebras' : null,
  ].filter(Boolean);

  if (req.method === 'GET') {
    return res.status(200).json({
      status: 'ok',
      service: 'RimAI Multi-Brain Router',
      providers: activeProviders,
      features: ['multi-provider-router', 'apex-council-moa', 'deep-web-reader', 'vision', 'streaming'],
      configured: activeProviders.length > 0,
    });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) return res.status(400).json({ error: 'Mesaj boş olamaz.' });

  const rawHistory = Array.isArray(req.body?.history) ? req.body.history : [];
  const safeHistory = rawHistory
    .slice(-12)
    .filter(
      (m): m is { role: 'user' | 'assistant'; content: string } =>
        (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'
    );

  const clientSystem =
    typeof req.body?.system_prompt === 'string' ? req.body.system_prompt.slice(0, 2200) : '';

  const imageDataUrl =
    typeof req.body?.image_data_url === 'string' &&
    req.body.image_data_url.startsWith('data:image/')
      ? req.body.image_data_url
      : '';

  const powerMode = req.body?.power_mode || 'balanced';
  const explicitWeb = Boolean(req.body?.web_search);
  const wantSearch = explicitWeb || (!imageDataUrl && shouldAutoWebSearch(prompt));
  const wantStream = Boolean(req.body?.stream) && typeof res.write === 'function';
  const isCodeMath = isCodeOrMathPrompt(prompt);

  // Deep Web Reader (reads top actual pages when Derin Araştırma / web_search is active)
  let webContext = '';
  if (wantSearch) {
    webContext = await performLiveWebSearch(prompt, explicitWeb);
  }

  const fullSystem = [SERVER_IDENTITY_LOCK, clientSystem, webContext].filter(Boolean).join('\n\n');
  const openAiMessages: ChatMessagePayload[] = [
    { role: 'system', content: fullSystem },
    ...safeHistory,
    {
      role: 'user',
      content: imageDataUrl
        ? [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: imageDataUrl } },
          ]
        : prompt,
    },
  ];

  // =========================================================================
  // 1. RIM APEX COUNCIL (Mixture-of-Agents): Run 2 different AI brains in
  //    parallel on substantive questions, then synthesize ONE superior answer!
  // =========================================================================
  const canRunCouncil =
    powerMode === 'deep' &&
    !imageDataUrl &&
    prompt.length >= 20 &&
    activeProviders.length >= 2;

  if (canRunCouncil) {
    const draftJobs: Array<Promise<{ source: string; text: string } | null>> = [];

    if (geminiKey) {
      draftJobs.push(
        callGeminiOnce(geminiKey, fullSystem, safeHistory, prompt, '', wantSearch, 'deep').then(
          (t) => (t ? { source: 'A', text: t } : null)
        )
      );
    }
    if (openRouterKey) {
      const orModel = isCodeMath ? OPENROUTER_CODE_MODELS[0] : OPENROUTER_GENERAL_MODELS[0];
      draftJobs.push(
        callOpenAICompatible(
          OPENROUTER_API_URL,
          openRouterKey,
          orModel,
          openAiMessages,
          { 'HTTP-Referer': 'https://rimai-lime.vercel.app', 'X-Title': 'RimAI' },
          3500
        ).then((r) => (r.ok ? { source: 'B', text: r.reply } : null))
      );
    } else if (groqKey) {
      draftJobs.push(
        callOpenAICompatible(GROQ_API_URL, groqKey, PREFERRED_GROQ_MODELS[0], openAiMessages, undefined, 3500).then(
          (r) => (r.ok ? { source: 'B', text: r.reply } : null)
        )
      );
    }

    const settled = await Promise.all(draftJobs);
    const drafts = settled.filter((d): d is { source: string; text: string } => Boolean(d?.text));

    if (drafts.length >= 2) {
      const synthPrompt =
        `Kullanıcının sorusu:\n${prompt}\n\n` +
        `Aşağıda iki farklı iç analiz taslağı var. İkisinin en doğru, en derin ve en güçlü kısımlarını birleştir; hatalı veya yüzeysel kısımları ele; tek bir kusursuz, akıcı, net ve uzman seviyesinde RimAI cevabı yaz (taslaklardan veya birden fazla modelden asla bahsetme).\n\n` +
        `--- ANALİZ 1 ---\n${drafts[0].text}\n\n--- ANALİZ 2 ---\n${drafts[1].text}`;

      const synthMessages: ChatMessagePayload[] = [
        { role: 'system', content: SERVER_IDENTITY_LOCK },
        { role: 'user', content: synthPrompt },
      ];

      let finalCouncilReply: string | null = null;
      if (geminiKey) {
        finalCouncilReply = await callGeminiOnce(
          geminiKey,
          SERVER_IDENTITY_LOCK,
          [],
          synthPrompt,
          '',
          false,
          'balanced'
        );
      }
      if (!finalCouncilReply && groqKey) {
        const gSynth = await callOpenAICompatible(
          GROQ_API_URL,
          groqKey,
          PREFERRED_GROQ_MODELS[0],
          synthMessages,
          undefined,
          4096
        );
        if (gSynth.ok) finalCouncilReply = gSynth.reply;
      }

      const bestReply = finalCouncilReply || drafts[0].text;
      if (wantStream) {
        streamTextAsSSE(res, bestReply, Boolean(webContext || wantSearch));
        return;
      }
      return res.status(200).json({
        reply: bestReply,
        model: 'rim-apex-council',
        usedWebSearch: Boolean(webContext || wantSearch),
      });
    } else if (drafts.length === 1) {
      if (wantStream) {
        streamTextAsSSE(res, drafts[0].text, Boolean(webContext || wantSearch));
        return;
      }
      return res.status(200).json({
        reply: drafts[0].text,
        model: 'rim-apex',
        usedWebSearch: Boolean(webContext || wantSearch),
      });
    }
  }

  // =========================================================================
  // 2. SMART MULTI-PROVIDER ROUTER:
  //    - Code/Math with OpenRouter -> DeepSeek R1 / Qwen3-Coder first
  //    - Fast (Rim Spark) -> Cerebras / Groq / Gemini Flash-Lite
  //    - General & Vision -> Gemini 2.5 first -> OpenRouter -> Groq
  // =========================================================================

  // 2A. Ultra-fast Cerebras path for Rim Spark
  if (powerMode === 'fast' && cerebrasKey && !imageDataUrl) {
    const cRes = await callOpenAICompatible(
      CEREBRAS_API_URL,
      cerebrasKey,
      'llama-3.3-70b',
      openAiMessages,
      undefined,
      2048
    );
    if (cRes.ok) {
      if (wantStream) {
        streamTextAsSSE(res, cRes.reply, Boolean(webContext));
        return;
      }
      return res.status(200).json({ reply: cRes.reply, model: 'rim-spark', usedWebSearch: Boolean(webContext) });
    }
  }

  // 2B. OpenRouter specialist path for heavy Code/Math prompts
  if (openRouterKey && isCodeMath && !imageDataUrl && powerMode !== 'fast') {
    for (const model of OPENROUTER_CODE_MODELS) {
      const orRes = await callOpenAICompatible(
        OPENROUTER_API_URL,
        openRouterKey,
        model,
        openAiMessages,
        { 'HTTP-Referer': 'https://rimai-lime.vercel.app', 'X-Title': 'RimAI' },
        4096
      );
      if (orRes.ok) {
        if (wantStream) {
          streamTextAsSSE(res, orRes.reply, Boolean(webContext));
          return;
        }
        return res.status(200).json({ reply: orRes.reply, model: orRes.model, usedWebSearch: Boolean(webContext) });
      }
    }
  }

  // 2C. Gemini 2.5 Native Streaming (Vision + Google Search Grounding + General)
  if (geminiKey) {
    const baseUrls = getGeminiBaseUrls(geminiKey);
    const models = getGeminiCandidateModels(powerMode);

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

          if (!gRes.ok) continue;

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
                    parsed.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
                  if (txt) res.write(`data: ${JSON.stringify({ delta: txt })}\n\n`);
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
            return res.status(200).json({ reply, model, usedWebSearch: wantSearch });
          }
        } catch {
          continue;
        }
      }
    }
  }

  // 2D. OpenRouter General Fallback
  if (openRouterKey && !imageDataUrl) {
    for (const model of OPENROUTER_GENERAL_MODELS) {
      const orRes = await callOpenAICompatible(
        OPENROUTER_API_URL,
        openRouterKey,
        model,
        openAiMessages,
        { 'HTTP-Referer': 'https://rimai-lime.vercel.app', 'X-Title': 'RimAI' },
        4096
      );
      if (orRes.ok) {
        if (wantStream) {
          streamTextAsSSE(res, orRes.reply, Boolean(webContext));
          return;
        }
        return res.status(200).json({ reply: orRes.reply, model: orRes.model, usedWebSearch: Boolean(webContext) });
      }
    }
  }

  // 2E. Groq Streaming Fallback
  if (!groqKey) {
    return res.status(503).json({
      error: 'Hiçbir yapay zeka API anahtarı yapılandırılmamış.',
    });
  }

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
            messages: openAiMessages,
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
              if (delta) res.write(`data: ${JSON.stringify({ delta })}\n\n`);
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
  let lastError = 'RimAI sunucusundan yanıt alınamadı.';
  for (const model of candidateModels) {
    tried.add(model);
    const result = await callOpenAICompatible(GROQ_API_URL, groqKey, model, openAiMessages);
    if (result.ok) {
      return res.status(200).json({ reply: result.reply, model: result.model, usedWebSearch: Boolean(webContext) });
    }
    lastError = result.error;
  }

  if (!isVisionRequest) {
    const discovered = await discoverFallbackGroqModel(groqKey, tried);
    if (discovered) {
      const result = await callOpenAICompatible(GROQ_API_URL, groqKey, discovered, openAiMessages);
      if (result.ok) {
        return res.status(200).json({ reply: result.reply, model: result.model, usedWebSearch: Boolean(webContext) });
      }
      lastError = result.error;
    }
  }

  return res.status(502).json({ error: lastError });
}
