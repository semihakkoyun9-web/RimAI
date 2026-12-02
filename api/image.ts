interface IncomingImageRequest {
  method?: string;
  body?: {
    prompt?: string;
  };
}

interface OutgoingImageResponse {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => OutgoingImageResponse;
  json: (data: unknown) => void;
  end: () => void;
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

async function enhancePromptForImage(rawPrompt: string, geminiKey: string): Promise<string> {
  if (!geminiKey) return rawPrompt;
  const baseUrls = getGeminiBaseUrls(geminiKey);
  for (const baseUrl of baseUrls) {
    try {
      const res = await fetch(
        `${baseUrl}/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text:
                      'Turn the following user request into ONE rich, vivid, photorealistic English image generation prompt (lighting, texture, camera composition, mood, crisp details). Return ONLY the final English prompt, nothing else.\n\nRequest: ' +
                      rawPrompt,
                  },
                ],
              },
            ],
            generationConfig: { temperature: 0.6, maxOutputTokens: 220 },
          }),
          signal: AbortSignal.timeout(7000),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const out = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (out && out.length > 8) return out.replace(/^["'`]+|["'`]+$/g, '');
      }
    } catch {
      // try next baseUrl
    }
  }
  return rawPrompt;
}

export default async function handler(req: IncomingImageRequest, res: OutgoingImageResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS, GET');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method === 'GET') {
    return res.status(200).json({
      status: 'ok',
      service: 'RimAI Image API',
      configured: Boolean(process.env.GEMINI_API_KEY || process.env.HF_TOKEN),
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!rawPrompt) return res.status(400).json({ error: 'Görsel açıklaması boş olamaz.' });

  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const hfToken = process.env.HF_TOKEN?.trim() || '';

  const enhancedPrompt = await enhancePromptForImage(rawPrompt, geminiKey);

  // 1. Primary: Gemini Native Image Generation (High-res, watermark-free, zero 45s Pollinations limit)
  if (geminiKey) {
    const baseUrls = getGeminiBaseUrls(geminiKey);
    const imageModels = [
      'gemini-2.5-flash-image-preview',
      'gemini-2.0-flash-exp-image-generation',
      'gemini-2.0-flash-preview-image-generation',
    ];

    for (const baseUrl of baseUrls) {
      for (const model of imageModels) {
        try {
          const gRes = await fetch(
            `${baseUrl}/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: enhancedPrompt }] }],
                generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
              }),
              signal: AbortSignal.timeout(25000),
            }
          );

          if (!gRes.ok) continue;
          const data = (await gRes.json()) as {
            candidates?: Array<{
              content?: {
                parts?: Array<{
                  inlineData?: { mimeType?: string; data?: string };
                }>;
              };
            }>;
          };

          const parts = data.candidates?.[0]?.content?.parts ?? [];
          for (const part of parts) {
            if (part.inlineData?.data) {
              const mime = part.inlineData.mimeType || 'image/png';
              return res.status(200).json({
                imageDataUrl: `data:${mime};base64,${part.inlineData.data}`,
                enhancedPrompt,
                engine: model,
              });
            }
          }
        } catch {
          // try next image model
        }
      }
    }
  }

  // 2. Secondary: Hugging Face FLUX.1-schnell (if HF_TOKEN is configured in Vercel)
  if (hfToken) {
    try {
      const hfRes = await fetch(
        'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${hfToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ inputs: enhancedPrompt }),
          signal: AbortSignal.timeout(25000),
        }
      );
      if (hfRes.ok) {
        const arrBuf = await hfRes.arrayBuffer();
        const base64 = Buffer.from(arrBuf).toString('base64');
        const mime = hfRes.headers.get('content-type') || 'image/jpeg';
        return res.status(200).json({
          imageDataUrl: `data:${mime};base64,${base64}`,
          enhancedPrompt,
          engine: 'flux-1-schnell',
        });
      }
    } catch {
      // fall through
    }
  }

  return res.status(503).json({
    error:
      'Görsel üretici şu an yanıt veremedi. Vercel ortam değişkenlerinde GEMINI_API_KEY (veya HF_TOKEN) tanımlı olduğundan emin ol.',
    enhancedPrompt,
  });
}
