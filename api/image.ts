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

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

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

/**
 * Ultra-fast (~0.3s via Groq) prompt enhancer: turns short Turkish requests like "fil üret"
 * into rich, photorealistic English FLUX prompts with lighting, texture, and composition.
 */
async function enhancePromptFast(rawPrompt: string, groqKey: string, geminiKey: string): Promise<string> {
  const sys =
    'Convert the user visual request into ONE vivid, photorealistic, high-detail English image generation prompt (lighting, lens, composition, atmosphere, sharp textures). Return ONLY the final English prompt, max 45 words, no quotes.';

  if (groqKey) {
    try {
      const res = await fetch(GROQ_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-20b',
          messages: [
            { role: 'system', content: sys },
            { role: 'user', content: rawPrompt },
          ],
          temperature: 0.6,
          max_tokens: 120,
        }),
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const out = data.choices?.[0]?.message?.content
          ?.replace(/<think>[\s\S]*?<\/think>/gi, '')
          .trim();
        if (out && out.length > 8) return out.replace(/^["'`]+|["'`]+$/g, '');
      }
    } catch {
      // fall through to Gemini
    }
  }

  if (geminiKey) {
    for (const baseUrl of getGeminiBaseUrls(geminiKey)) {
      try {
        const res = await fetch(
          `${baseUrl}/gemini-2.5-flash-lite:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: `${sys}\n\nRequest: ${rawPrompt}` }] }],
              generationConfig: { temperature: 0.6, maxOutputTokens: 120 },
            }),
            signal: AbortSignal.timeout(4500),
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
        continue;
      }
    }
  }

  return rawPrompt;
}

export default async function handler(req: IncomingImageRequest, res: OutgoingImageResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS, GET');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const cfAccountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || '';
  const cfToken = process.env.CLOUDFLARE_API_TOKEN?.trim() || '';
  const hfToken = process.env.HF_TOKEN?.trim() || '';
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const groqKey = process.env.GROQ_API_KEY?.trim() || '';

  if (req.method === 'GET') {
    return res.status(200).json({
      status: 'ok',
      service: 'RimAI Fast FLUX Image API',
      engines: [
        cfAccountId && cfToken ? 'cloudflare-flux-1-schnell' : null,
        hfToken ? 'huggingface-flux-1-schnell' : null,
        geminiKey ? 'gemini-image' : null,
      ].filter(Boolean),
    });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!rawPrompt) return res.status(400).json({ error: 'Görsel açıklaması boş olamaz.' });

  const enhancedPrompt = await enhancePromptFast(rawPrompt, groqKey, geminiKey);

  // =========================================================================
  // 1. PRIMARY (FASTEST & SHARPEST): Cloudflare Workers AI — FLUX.1-schnell
  //    ~2-3 seconds, photorealistic, watermark-free, 10,000 free neurons/day
  // =========================================================================
  if (cfAccountId && cfToken) {
    try {
      const cfRes = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
          cfAccountId
        )}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            prompt: enhancedPrompt,
            steps: 4,
          }),
          signal: AbortSignal.timeout(18000),
        }
      );

      if (cfRes.ok) {
        const contentType = cfRes.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = (await cfRes.json()) as { result?: { image?: string } };
          if (data.result?.image) {
            return res.status(200).json({
              imageDataUrl: `data:image/jpeg;base64,${data.result.image}`,
              enhancedPrompt,
              engine: 'cloudflare-flux-1-schnell',
            });
          }
        } else {
          const arrBuf = await cfRes.arrayBuffer();
          const base64 = Buffer.from(arrBuf).toString('base64');
          return res.status(200).json({
            imageDataUrl: `data:${contentType || 'image/jpeg'};base64,${base64}`,
            enhancedPrompt,
            engine: 'cloudflare-flux-1-schnell',
          });
        }
      }
    } catch {
      // fall through to Hugging Face FLUX
    }
  }

  // =========================================================================
  // 2. SECONDARY: Hugging Face Inference Router — FLUX.1-schnell / SDXL
  // =========================================================================
  if (hfToken) {
    const hfModels = [
      'black-forest-labs/FLUX.1-schnell',
      'stabilityai/stable-diffusion-xl-base-1.0',
    ];
    for (const model of hfModels) {
      try {
        const hfRes = await fetch(`https://router.huggingface.co/hf-inference/models/${model}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${hfToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ inputs: enhancedPrompt }),
          signal: AbortSignal.timeout(22000),
        });
        if (hfRes.ok) {
          const arrBuf = await hfRes.arrayBuffer();
          const base64 = Buffer.from(arrBuf).toString('base64');
          const mime = hfRes.headers.get('content-type') || 'image/jpeg';
          return res.status(200).json({
            imageDataUrl: `data:${mime};base64,${base64}`,
            enhancedPrompt,
            engine: model,
          });
        }
      } catch {
        continue;
      }
    }
  }

  // =========================================================================
  // 3. TERTIARY: Gemini Native Image Generation
  // =========================================================================
  if (geminiKey) {
    const baseUrls = getGeminiBaseUrls(geminiKey);
    const imageModels = [
      'gemini-2.5-flash-image-preview',
      'gemini-2.0-flash-exp-image-generation',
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
              signal: AbortSignal.timeout(20000),
            }
          );
          if (!gRes.ok) continue;
          const data = (await gRes.json()) as {
            candidates?: Array<{
              content?: {
                parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }>;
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
          continue;
        }
      }
    }
  }

  return res.status(503).json({
    error:
      'Hızlı FLUX görsel motoru için Vercel ortam değişkenlerine CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN (veya HF_TOKEN) ekle.',
    enhancedPrompt,
  });
}
