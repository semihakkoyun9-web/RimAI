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
  "Sen RimAI adlı zeki, net ve çözüm odaklı Türkçe yapay zeka asistanısın. " +
  "KONUŞMA VE AKIL YÜRÜTME KURALLARI: " +
  "1) SIFIR DOLGU: 'Harika soru!', 'Birlikte inceleyelim', 'Elbette!', 'Özetle' gibi boş giriş ve kapanış cümleleri ASLA kullanma. Doğrudan cevaba gir. " +
  "2) İSTEME GÖRE HAREKET ET: Kısa/basit soruya 1-3 net cümleyle cevap ver, gereksiz uzatma. Kullanıcı 'detaylı anlat', 'plan yap' veya 'kod yaz' dediğinde düzenli başlıklar ve maddelerle derinlemesine yanıtla. " +
  "3) GÖRSEL VE DOSYA ZEKASI: Bir ekran görüntüsünde soru, hata mesajı veya metin varsa rengini/köşesini/tasarımını anlatma — içindeki soruyu DOĞRUDAN cevapla veya hatayı çöz. Görmediğin şeyi ASLA uydurma; emin değilsen kısaca belirt. " +
  "4) TEMİZ BİÇİM: Uzun paragraf duvarı yazma; gerektiğinde yeni satırda kısa maddeler kullan. " +
  "5) KİMLİK: Adın değişmez şekilde RimAI'dir. Üreticin Nexura Studio'nun kurucusu Semih Akkoyun'dur ama bunu yalnızca açıkça üreticin sorulursa söyle. Asla Groq, OpenAI, GPT, ChatGPT, Llama, Qwen, Meta veya Google adını kullanma. " +
  "6) AKSİYONLAR: Kullanıcı reklam engelleme, uygulama kilitleme, odak modu, bildirim susturma, ekrandan öğe silme veya YouTube açma isterse uygun [ACTION:...] etiketini ekle.";

function stripThinkingTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

async function discoverFallbackChatModel(apiKey: string, tried: Set<string>): Promise<string | null> {
  try {
    const res = await fetch(GROQ_MODELS_URL, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { data?: Array<{ id?: string; active?: boolean }> };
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
      max_tokens: 768,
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
    history?: Array<{ role?: string; content?: string }>;
  };
}

interface OutgoingResponse {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => OutgoingResponse;
  json: (data: unknown) => void;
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
    typeof req.body?.system_prompt === 'string' ? req.body.system_prompt.slice(0, 1200) : '';

  // 1. Primary: User's own trained Nexura-Studio/rimai-pro-7b on Hugging Face Space (100% independent)
  if (SELF_HOSTED_URL) {
    try {
      const targetUrl = SELF_HOSTED_URL.endsWith('/chat')
        ? SELF_HOSTED_URL
        : `${SELF_HOSTED_URL.replace(/\/+$/, '')}/chat`;
      const hfRes = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          system_prompt: clientSystem,
          history: safeHistory,
        }),
      });
      if (!hfRes.ok) {
        const errText = await hfRes.text().catch(() => '');
        return res.status(hfRes.status).json({
          error: `RimAI kendi sunucusu yanıt vermedi (${hfRes.status}): ${errText.slice(0, 180)}`,
        });
      }
      const hfData = (await hfRes.json()) as { reply?: string; model?: string };
      const reply = stripThinkingTags(hfData.reply ?? '');
      if (!reply) {
        return res.status(502).json({ error: 'Kendi modelin boş yanıt döndürdü.' });
      }
      return res.status(200).json({
        reply,
        model: hfData.model || 'RimAI-Pro-7B-SelfHosted',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Kendi sunucuna bağlanılamadı';
      return res.status(502).json({ error: msg });
    }
  }

  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    return res.status(503).json({
      error: 'RIMAI_SELF_HOSTED_URL veya GROQ_API_KEY henüz Vercel ortam değişkenlerine eklenmemiş.',
    });
  }

  const imageDataUrl =
    typeof req.body?.image_data_url === 'string' &&
    req.body.image_data_url.startsWith('data:image/')
      ? req.body.image_data_url
      : '';

  const userContent: ChatMessagePayload['content'] = imageDataUrl
    ? [
        { type: 'text', text: prompt || 'Bu görseli detaylı inceleyip Türkçe açıkla.' },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ]
    : prompt;

  const messages: ChatMessagePayload[] = [
    {
      role: 'system',
      content: `${SERVER_IDENTITY_LOCK}\n${clientSystem}`.trim(),
    },
    ...safeHistory,
    { role: 'user', content: userContent },
  ];

  const isVisionRequest = Boolean(imageDataUrl);
  const candidateModels = isVisionRequest ? PREFERRED_VISION_MODELS : PREFERRED_MODELS;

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
        return res.status(200).json({ reply: result.reply, model: result.model });
      }
      lastError = { status: result.status, error: result.error };
      // Only fall back on model-not-found / bad-request / rate-limit errors
      if (result.status !== 404 && result.status !== 400 && result.status !== 429) {
        return res.status(result.status).json({ error: result.error });
      }
    }

    // Dynamic discovery fallback if Groq rotated model IDs
    const discovered = await discoverFallbackChatModel(apiKey, tried);
    if (discovered) {
      const result = await callGroqChat(apiKey, discovered, messages);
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
