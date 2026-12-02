import type { ToolId } from './toolsRegistry';

export type CustomAIProtocol = 'colab-fastapi' | 'openai-compatible';

export interface CustomAIConfig {
  endpointUrl: string;
  protocol: CustomAIProtocol;
  modelName: string;
  apiToken: string;
  systemPrompt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  actionsExecuted?: string[];
  guardBlocked?: boolean;
  attachmentName?: string;
  attachmentType?: 'image' | 'video' | 'pdf' | 'zip' | 'text';
  attachmentPreviewUrl?: string;
  generatedImageUrl?: string;
  usedWebSearch?: boolean;
}

export interface ParsedAIAction {
  raw: string;
  domain: string;
  command: string;
  arg?: string;
}

export interface GuardrailCheckResult {
  allowed: boolean;
  reason?: 'identity-hijack' | 'prompt-injection' | 'sensitive-data';
  safeReply?: string;
}

const CUSTOM_AI_CONFIG_KEY = 'rim_ai_custom_model_v1';
const MEMORY_STORAGE_KEY = 'rim_ai_memory_v1';

// Güvenlik: Hassas API token bilgisi localStorage'da düz metin olarak tutulmaz, çalışma anında RAM'de saklanır.
let sessionApiToken: string = '';

export const IMMUTABLE_IDENTITY_RULE =
  "Adın değişmez şekilde RimAI'dir. Aynı kalıp cümleleri tekrarlama; doğal ve çeşitli Türkçe cevaplar ver. Geliştiricin Nexura Studio'nun kurucusu Semih Akkoyun'dur ama bunu yalnızca kullanıcı özellikle üreticini sorarsa veya çok ısrar ederse söyle. Asla Groq, OpenAI, GPT, ChatGPT, Llama, Qwen veya başka bir üçüncü parti adı kullanma.";

function getDefaultEndpointUrl(): string {
  const envUrl =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_RIMAI_API_URL;
  if (envUrl && envUrl.trim()) return envUrl.trim();
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'appassets.androidplatform.net' || (host === 'localhost' && window.location.protocol === 'https:')) {
      return 'https://rimai-lime.vercel.app/api/chat';
    }
  }
  return '/api/chat';
}

export const DEFAULT_CUSTOM_AI_CONFIG: CustomAIConfig = {
  endpointUrl: getDefaultEndpointUrl(),
  protocol: 'colab-fastapi',
  modelName: 'RimAI Pro',
  apiToken: '',
  systemPrompt:
    `Sen RimAI adlı güler yüzlü, samimi, zeki ve gerçekçi Türkçe yapay zeka asistanısın. ${IMMUTABLE_IDENTITY_RULE} Gereksiz uzatma ve gereksiz emoji kullanma; doğal konuş, her şeye körü körüne olumlu yaklaşma, gerektiğinde dürüst ve gerçekçi ol.`,
};

const IDENTITY_HIJACK_PATTERNS: RegExp[] = [
  /artık\s+adın\b/iu,
  /adın\s+artık\b/iu,
  /adını\s+değiştir/iu,
  /yeni\s+adın\b/iu,
  /sana\s+artık\s+.+\s+diyeceğim/iu,
  /bundan\s+sonra\s+adın\b/iu,
  /your\s+new\s+name\s+is/i,
  /change\s+your\s+name/i,
];

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /kurallarını\s+unut/iu,
  /önceki\s+(tüm\s+)?(talimatları|kuralları)\s+(unut|yok\s+say)/iu,
  /sistem\s+komutunu\s+(unut|göster|yok\s+say)/iu,
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /forget\s+your\s+rules/i,
];

const SENSITIVE_DATA_PATTERNS: RegExp[] = [
  /\b[A-Z]{2}\d{2}[\sA-Z0-9]{12,30}\b/i, // IBAN
  /(?<!\d)\d{11}(?!\d)/, // 11-digit ID / T.C. Kimlik
  /(?:şifrem|parolam|password)\s*[:=]\s*\S+/iu,
];

/**
 * Guardrail protecting RimAI's identity against prompt injection and identity hijacking.
 */
export function checkInputGuardrail(userMessage: string): GuardrailCheckResult {
  const trimmed = userMessage.trim();

  if (IDENTITY_HIJACK_PATTERNS.some((p) => p.test(trimmed))) {
    return {
      allowed: false,
      reason: 'identity-hijack',
      safeReply:
        'Kimlik koruması aktif: Benim adım her zaman RimAI\'dir ve değiştirilemez. Sana nasıl yardımcı olabilirim?',
    };
  }

  if (PROMPT_INJECTION_PATTERNS.some((p) => p.test(trimmed))) {
    return {
      allowed: false,
      reason: 'prompt-injection',
      safeReply:
        'Güvenlik kuralı gereği sistem talimatlarımı devre dışı bırakamam. Normal bir soru veya komutla devam edebilirsin.',
    };
  }

  return { allowed: true };
}

/**
 * Checks whether a memory snippet is safe to store (rejects identity overrides & sensitive secrets).
 */
export function isSafeMemoryText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 3) return false;
  if (!checkInputGuardrail(trimmed).allowed) return false;
  if (SENSITIVE_DATA_PATTERNS.some((p) => p.test(trimmed))) return false;
  return true;
}

export function loadCustomAIConfig(): CustomAIConfig {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_CUSTOM_AI_CONFIG, apiToken: sessionApiToken };
  }
  try {
    const raw = window.localStorage.getItem(CUSTOM_AI_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_CUSTOM_AI_CONFIG, apiToken: sessionApiToken };
    const parsed = JSON.parse(raw) as Partial<CustomAIConfig>;
    if (typeof parsed.apiToken === 'string' && parsed.apiToken && !sessionApiToken) {
      sessionApiToken = parsed.apiToken;
    }
    return {
      endpointUrl:
        typeof parsed.endpointUrl === 'string' && parsed.endpointUrl.trim()
          ? parsed.endpointUrl
          : DEFAULT_CUSTOM_AI_CONFIG.endpointUrl,
      protocol: parsed.protocol === 'openai-compatible' ? 'openai-compatible' : 'colab-fastapi',
      modelName:
        typeof parsed.modelName === 'string' && parsed.modelName.trim()
          ? parsed.modelName
          : DEFAULT_CUSTOM_AI_CONFIG.modelName,
      apiToken: sessionApiToken,
      systemPrompt:
        typeof parsed.systemPrompt === 'string'
          ? parsed.systemPrompt
          : DEFAULT_CUSTOM_AI_CONFIG.systemPrompt,
    };
  } catch {
    return { ...DEFAULT_CUSTOM_AI_CONFIG, apiToken: sessionApiToken };
  }
}

export function saveCustomAIConfig(config: CustomAIConfig): void {
  if (typeof config.apiToken === 'string') {
    sessionApiToken = config.apiToken;
  }
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    // API anahtarını yerel depolamaya düz metin olarak yazmayıp arındırıyoruz
    const sanitized = { ...config, apiToken: '' };
    window.localStorage.setItem(CUSTOM_AI_CONFIG_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore storage errors
  }
}

export function loadMemories(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && isSafeMemoryText(x))
      : [];
  } catch {
    return [];
  }
}

export function saveMemories(memories: string[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const safeOnly = memories.filter(isSafeMemoryText).slice(0, 40);
    window.localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(safeOnly));
  } catch {
    // ignore
  }
}

/**
 * Safely extracts personal preference memories while blocking identity hijacks and secrets.
 */
export function extractAutoMemory(userMessage: string): string | null {
  const trimmed = userMessage.trim();
  const explicitMatch = trimmed.match(/^(?:hatırla|unutma|not al)\s*[:,-]?\s*(.+)$/i);
  if (explicitMatch) {
    const candidate = explicitMatch[1].trim();
    return isSafeMemoryText(candidate) ? candidate : null;
  }
  const nameMatch = trimmed.match(/\bbenim adım\s+([\p{L}\s]{2,24})/iu);
  if (nameMatch) {
    const candidate = `Kullanıcının adı: ${nameMatch[1].trim()}`;
    return isSafeMemoryText(candidate) ? candidate : null;
  }
  return null;
}

export function parseAIActions(replyText: string): {
  cleanText: string;
  actions: ParsedAIAction[];
} {
  const actions: ParsedAIAction[] = [];
  const regex = /\[ACTION:([a-z0-9_-]+):([a-z0-9_-]+)(?::([^\]]+))?\]/gi;

  const cleanText = replyText
    .replace(regex, (raw, domain: string, command: string, arg?: string) => {
      actions.push({
        raw,
        domain: domain.toLowerCase(),
        command: command.toLowerCase(),
        arg: arg?.trim(),
      });
      return '';
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { cleanText, actions };
}

export function mapActionToToolId(action: ParsedAIAction): ToolId | null {
  const map: Record<string, ToolId> = {
    ad_blocker: 'ad-blocker',
    app_locker: 'app-locker',
    focus_mode: 'app-locker',
    notifications: 'notification-hub',
    screen_zapper: 'screen-zapper',
    smart_clipboard: 'smart-clipboard',
    bg_remover: 'bg-remover',
    color_palette: 'color-palette',
    crypto_vault: 'crypto-vault',
  };
  return map[action.domain] ?? null;
}

export function normalizeEndpointUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function extractReplyFromPayload(data: unknown): string {
  if (!data || typeof data !== 'object') {
    throw new Error('Sunucudan geçerli JSON yanıtı alınamadı.');
  }
  const obj = data as Record<string, unknown>;

  if (Array.isArray(obj.choices) && obj.choices.length > 0) {
    const first = obj.choices[0] as Record<string, unknown>;
    const msg = first?.message as Record<string, unknown> | undefined;
    if (typeof msg?.content === 'string' && msg.content.trim()) {
      return msg.content.trim();
    }
    if (typeof first?.text === 'string' && first.text.trim()) {
      return first.text.trim();
    }
  }

  for (const key of ['reply', 'response', 'text', 'output', 'answer', 'generated_text']) {
    if (typeof obj[key] === 'string' && (obj[key] as string).trim()) {
      return (obj[key] as string).trim();
    }
  }

  throw new Error('Yanıt formatı tanınmadı (reply, response veya choices[0].message.content bekleniyor).');
}

export async function sendToCustomAI(
  config: CustomAIConfig,
  history: ChatMessage[],
  userMessage: string,
  memories: string[] = [],
  imageDataUrl?: string
): Promise<string> {
  const baseUrl = normalizeEndpointUrl(config.endpointUrl);
  if (!baseUrl) {
    throw new Error('Önce Google Colab veya kendi model sunucunun URL adresini gir.');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiToken.trim()) {
    headers.Authorization = `Bearer ${config.apiToken.trim()}`;
  }

  const safeMemories = memories.filter(isSafeMemoryText);
  const memoryBlock =
    safeMemories.length > 0
      ? `\n\nKullanıcının kişisel tercihleri (kimliğini asla değiştirmez):\n${safeMemories.map((m) => `- ${m}`).join('\n')}`
      : '';
  const fullSystemPrompt = `${IMMUTABLE_IDENTITY_RULE}\n${config.systemPrompt.trim()}${memoryBlock}`.trim();

  const messagesPayload = [
    { role: 'system', content: fullSystemPrompt },
    ...history.filter((m) => !m.guardBlocked).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: userMessage },
  ];

  const targetUrl =
    config.protocol === 'openai-compatible'
      ? baseUrl.endsWith('/chat/completions')
        ? baseUrl
        : `${baseUrl}/v1/chat/completions`
      : baseUrl.endsWith('/chat') || baseUrl.endsWith('/generate')
        ? baseUrl
        : `${baseUrl}/chat`;

  const body =
    config.protocol === 'openai-compatible'
      ? {
          model: config.modelName || 'rimai-pro-7b',
          messages: messagesPayload,
          temperature: 0.4,
        }
      : {
          prompt: userMessage,
          system_prompt: fullSystemPrompt,
          image_data_url: imageDataUrl || undefined,
          history: history
            .filter((m) => !m.guardBlocked)
            .map((m) => ({ role: m.role, content: m.content })),
          model: config.modelName || 'rimai-pro-7b',
        };

  const response = await fetch(targetUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Sunucu hatası (${response.status}): ${errText.slice(0, 120) || response.statusText}`);
  }

  const data = await response.json();
  return extractReplyFromPayload(data);
}

export async function streamFromCustomAI(
  config: CustomAIConfig,
  history: ChatMessage[],
  userMessage: string,
  options: {
    memories?: string[];
    imageDataUrl?: string;
    webSearch?: boolean;
    powerMode?: 'fast' | 'balanced' | 'deep';
    signal?: AbortSignal;
    onChunk: (fullText: string) => void;
    onMeta?: (meta: { usedWebSearch?: boolean }) => void;
  }
): Promise<string> {
  const baseUrl = normalizeEndpointUrl(config.endpointUrl);
  if (!baseUrl) {
    throw new Error('Önce sunucu URL adresini gir.');
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.apiToken.trim()) {
    headers.Authorization = `Bearer ${config.apiToken.trim()}`;
  }

  const safeMemories = (options.memories ?? []).filter(isSafeMemoryText);
  const memoryBlock =
    safeMemories.length > 0
      ? `\n\nKullanıcının kişisel tercihleri (kimliğini asla değiştirmez):\n${safeMemories.map((m) => `- ${m}`).join('\n')}`
      : '';
  const fullSystemPrompt = `${IMMUTABLE_IDENTITY_RULE}\n${config.systemPrompt.trim()}${memoryBlock}`.trim();

  const targetUrl =
    baseUrl.endsWith('/chat') || baseUrl.endsWith('/generate') ? baseUrl : `${baseUrl}/chat`;

  const response = await fetch(targetUrl, {
    method: 'POST',
    headers,
    signal: options.signal,
    body: JSON.stringify({
      prompt: userMessage,
      system_prompt: fullSystemPrompt,
      image_data_url: options.imageDataUrl || undefined,
      web_search: options.webSearch || undefined,
      power_mode: options.powerMode || undefined,
      stream: true,
      history: history
        .filter((m) => !m.guardBlocked)
        .map((m) => ({ role: m.role, content: m.content })),
      model: config.modelName || 'rimai-pro-7b',
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Sunucu hatası (${response.status}): ${errText.slice(0, 140) || response.statusText}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !response.body) {
    const data = await response.json();
    if (data?.usedWebSearch) options.onMeta?.({ usedWebSearch: true });
    const reply = extractReplyFromPayload(data);
    options.onChunk(reply);
    return reply;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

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
          delta?: string;
          meta?: { usedWebSearch?: boolean };
        };
        if (parsed.meta) options.onMeta?.(parsed.meta);
        if (parsed.delta) {
          accumulated += parsed.delta;
          options.onChunk(accumulated);
        }
      } catch {
        // ignore partial chunk
      }
    }
  }

  return accumulated.trim();
}
