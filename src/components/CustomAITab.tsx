import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Brain,
  Check,
  Loader2,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {
  checkInputGuardrail,
  extractAutoMemory,
  isSafeMemoryText,
  loadCustomAIConfig,
  loadMemories,
  mapActionToToolId,
  normalizeEndpointUrl,
  parseAIActions,
  saveCustomAIConfig,
  saveMemories,
  sendToCustomAI,
  type ChatMessage,
  type CustomAIConfig,
  type ParsedAIAction,
} from '../core/customAiClient';
import {
  loadAdBlockState,
  loadAppLockState,
  loadNotifState,
  saveAdBlockState,
  saveAppLockState,
  saveNotifState,
} from '../core/systemShield';
import type { ToolId } from '../core/toolsRegistry';

interface CustomAITabProps {
  isAdmin: boolean;
  onOpenTool: (toolId: ToolId) => void;
}

function executeRimAIAction(
  action: ParsedAIAction,
  onOpenTool: (toolId: ToolId) => void
): string | null {
  if (action.domain === 'ad_blocker') {
    const st = loadAdBlockState();
    if (action.command === 'enable') {
      saveAdBlockState({ ...st, enabled: true });
      return 'Reklam Kalkanı açıldı';
    }
    if (action.command === 'disable') {
      saveAdBlockState({ ...st, enabled: false });
      return 'Reklam Kalkanı kapatıldı';
    }
    if (action.command === 'block_domain' && action.arg) {
      const clean = action.arg.toLowerCase();
      if (!st.customDomains.includes(clean)) {
        saveAdBlockState({ ...st, customDomains: [clean, ...st.customDomains] });
      }
      return `${clean} engellendi`;
    }
  }

  if (action.domain === 'app_locker' && action.arg) {
    const st = loadAppLockState();
    const targets = action.arg.split(',').map((s) => s.trim().toLowerCase());
    const locking = action.command !== 'unlock';
    const nextApps = st.apps.map((app) =>
      targets.includes(app.id) || targets.includes(app.name.toLowerCase())
        ? { ...app, locked: locking }
        : app
    );
    saveAppLockState({ ...st, apps: nextApps });
    return locking ? `Kilitlendi: ${action.arg}` : `Kilit açıldı: ${action.arg}`;
  }

  if (action.domain === 'focus_mode') {
    const st = loadAppLockState();
    if (action.command === 'stop') {
      saveAppLockState({ ...st, focusModeMinutes: null });
      return 'Odak modu durduruldu';
    }
    const mins = Number(action.arg) || 25;
    saveAppLockState({ ...st, focusModeMinutes: mins });
    return `${mins} dk Odak Kilidi başlatıldı`;
  }

  if (action.domain === 'notifications') {
    const st = loadNotifState();
    if (action.command === 'dnd_on') {
      saveNotifState({ ...st, dndEnabled: true });
      return 'Rahatsız Etme açıldı';
    }
    if (action.command === 'dnd_off') {
      saveNotifState({ ...st, dndEnabled: false });
      return 'Bildirimler açıldı';
    }
    if (action.command === 'spam_filter_on') {
      saveNotifState({ ...st, blockPromoSpam: true });
      return 'Spam filtresi açıldı';
    }
  }

  if (action.domain === 'open_youtube' && action.arg) {
    window.open(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(action.arg)}`,
      '_blank',
      'noopener,noreferrer'
    );
    return `YouTube açıldı: ${action.arg}`;
  }

  const toolId = mapActionToToolId(action);
  if (toolId && (action.command === 'open' || action.command === 'start')) {
    onOpenTool(toolId);
    return `Araç açıldı (${toolId})`;
  }

  return null;
}

export function CustomAITab({ isAdmin, onOpenTool }: CustomAITabProps) {
  const [config, setConfig] = useState<CustomAIConfig>(() => loadCustomAIConfig());
  const [memories, setMemories] = useState<string[]>(() => loadMemories());

  const [showSettings, setShowSettings] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [memoryDraft, setMemoryDraft] = useState('');
  const [memoryWarning, setMemoryWarning] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isAdmin && showSettings) {
      setShowSettings(false);
    }
  }, [isAdmin, showSettings]);

  useEffect(() => {
    saveMemories(memories);
  }, [memories]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  const isConfigured = normalizeEndpointUrl(config.endpointUrl).length > 0;

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    saveCustomAIConfig(config);
    setSavedNotice(true);
    setError(null);
    window.setTimeout(() => {
      setSavedNotice(false);
      if (normalizeEndpointUrl(config.endpointUrl)) {
        setShowSettings(false);
      }
    }, 700);
  };

  const handleAddMemory = (e: React.FormEvent) => {
    e.preventDefault();
    setMemoryWarning(null);
    const clean = memoryDraft.trim();
    if (!clean) return;
    if (!isSafeMemoryText(clean)) {
      setMemoryWarning('Güvenlik filtresi: Kimlik değişikliği veya hassas veri (IBAN/şifre) hafızaya eklenemez.');
      return;
    }
    if (!memories.includes(clean)) {
      setMemories((prev) => [clean, ...prev]);
    }
    setMemoryDraft('');
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || busy) return;

    setError(null);
    const now = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: now,
    };

    // 1. Run permanent Identity & Prompt Injection Guardrail BEFORE sending to model
    const guard = checkInputGuardrail(trimmed);
    if (!guard.allowed && guard.safeReply) {
      const blockedReply: ChatMessage = {
        id: `g-${Date.now()}`,
        role: 'assistant',
        content: guard.safeReply,
        timestamp: now,
        guardBlocked: true,
      };
      setMessages((prev) => [...prev, userMsg, blockedReply]);
      setInput('');
      return;
    }

    // 2. Safely store personal preference cues ("Hatırla: ...", "Benim adım ...")
    const autoMem = extractAutoMemory(trimmed);
    let activeMemories = memories;
    if (autoMem && !memories.includes(autoMem)) {
      activeMemories = [autoMem, ...memories];
      setMemories(activeMemories);
    }

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setBusy(true);

    try {
      const rawReply = await sendToCustomAI(config, messages, trimmed, activeMemories);
      const { cleanText, actions } = parseAIActions(rawReply);

      const executedLabels: string[] = [];
      for (const act of actions) {
        const label = executeRimAIAction(act, onOpenTool);
        if (label) executedLabels.push(label);
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: cleanText || rawReply,
        timestamp: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
        actionsExecuted: executedLabels.length > 0 ? executedLabels : undefined,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Colab modeline bağlanılamadı.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-2.5 px-4 pb-4 pt-3 overflow-hidden">
      {/* Connection Status & Personal Memory / Settings */}
      <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          {isConfigured ? (
            <Wifi className="h-4 w-4 shrink-0 text-emerald-300" />
          ) : (
            <WifiOff className="h-4 w-4 shrink-0 text-amber-300" />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-white">
                {isConfigured ? config.modelName || 'RimAI Modeli' : 'Model Bağlı Değil'}
              </span>
              <span
                title="Kimlik ve Prompt Injection Koruması Aktif"
                className="inline-flex items-center gap-0.5 rounded-full border border-emerald-300/35 bg-emerald-400/15 px-1.5 py-0.5 text-[9px] font-medium text-emerald-100"
              >
                <ShieldCheck className="h-2.5 w-2.5" />
                Korumalı
              </span>
            </div>
            <div className="truncate text-[10px] text-white/55 font-mono">
              {isConfigured
                ? isAdmin
                  ? normalizeEndpointUrl(config.endpointUrl)
                  : 'RimAI sunucusu bağlı'
                : isAdmin
                  ? 'Ayarlardan sunucu URL\'si ekleyin'
                  : 'Sunucu bağlantısı bekleniyor'}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setShowMemory((prev) => !prev);
              setShowSettings(false);
            }}
            title="Kişisel Cihaz Hafızası"
            aria-label="Kişisel hafıza paneli"
            className={`relative flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
              showMemory
                ? 'border-emerald-300/45 bg-emerald-400/20 text-emerald-100'
                : 'border-white/15 bg-white/10 text-white/80 hover:bg-white/20'
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            {memories.length > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-400 px-1 text-[9px] font-bold text-slate-950">
                {memories.length}
              </span>
            )}
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Sohbeti temizle"
              aria-label="Sohbet geçmişini temizle"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/70 hover:bg-white/20 hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setShowSettings((prev) => !prev);
                setShowMemory(false);
              }}
              title="Yönetici: Model bağlantı ayarları"
              aria-label="Model bağlantı ayarları"
              className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                showSettings
                  ? 'border-sky-300/45 bg-sky-400/20 text-sky-100'
                  : 'border-white/15 bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Sandboxed Personal Memory Panel */}
      {showMemory && (
        <div className="shrink-0 flex flex-col gap-2 rounded-2xl border border-emerald-300/25 bg-emerald-500/10 p-3 max-h-[50%] overflow-y-auto">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-100">
              <Brain className="h-3.5 w-3.5 text-emerald-300" />
              Kişisel Cihaz Hafızası ({memories.length})
            </span>
            <span className="text-[10px] text-white/55">Ana modeli değiştirmez</span>
          </div>

          <form onSubmit={handleAddMemory} className="flex items-center gap-1.5">
            <input
              type="text"
              value={memoryDraft}
              onChange={(e) => setMemoryDraft(e.target.value)}
              placeholder="Tercih ekle (ör. Adım Semih, kısa yanıt ver)"
              className="min-w-0 flex-1 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs text-white placeholder:text-white/40 focus:outline-none"
            />
            <button
              type="submit"
              className="h-8 shrink-0 rounded-xl border border-emerald-300/40 bg-emerald-400/25 px-3 text-xs font-semibold text-white hover:bg-emerald-400/35"
            >
              Ekle
            </button>
          </form>

          {memoryWarning && (
            <p className="text-[10px] text-rose-200">{memoryWarning}</p>
          )}

          {memories.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {memories.map((mem) => (
                <span
                  key={mem}
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] text-white/90"
                >
                  {mem}
                  <button
                    type="button"
                    onClick={() => setMemories((prev) => prev.filter((m) => m !== mem))}
                    aria-label="Hafızadan sil"
                    className="text-white/55 hover:text-rose-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Colab / Custom Model Connection Settings (Admin Only) */}
      {isAdmin && showSettings && (
        <form
          onSubmit={handleSaveConfig}
          className="shrink-0 flex flex-col gap-2.5 rounded-2xl border border-white/15 bg-white/10 p-3 overflow-y-auto max-h-[55%]"
        >
          <span className="text-xs font-semibold text-white">Colab / Özel Model Bağlantısı</span>

          <div>
            <label htmlFor="custom-ai-url" className="mb-1 block text-[11px] text-white/70">
              Endpoint URL (Colab trycloudflare / Ollama / Local)
            </label>
            <input
              id="custom-ai-url"
              type="url"
              value={config.endpointUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, endpointUrl: e.target.value }))}
              placeholder="https://xxxx.trycloudflare.com"
              className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="custom-ai-protocol" className="mb-1 block text-[11px] text-white/70">
                API Formatı
              </label>
              <select
                id="custom-ai-protocol"
                value={config.protocol}
                onChange={(e) =>
                  setConfig((prev) => ({
                    ...prev,
                    protocol: e.target.value as CustomAIConfig['protocol'],
                  }))
                }
                className="w-full rounded-xl border border-white/20 bg-slate-900/90 px-2.5 py-2 text-xs text-white focus:border-white/40 focus:outline-none"
              >
                <option value="colab-fastapi">Colab FastAPI (/chat)</option>
                <option value="openai-compatible">OpenAI Uyumlu (/v1)</option>
              </select>
            </div>
            <div>
              <label htmlFor="custom-ai-model" className="mb-1 block text-[11px] text-white/70">
                Model Adı
              </label>
              <input
                id="custom-ai-model"
                type="text"
                value={config.modelName}
                onChange={(e) => setConfig((prev) => ({ ...prev, modelName: e.target.value }))}
                placeholder="rimai-pro-7b"
                className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            className="min-h-[38px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-300/40 bg-sky-400/20 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-400/30"
          >
            {savedNotice ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-300" />
                Kaydedildi
              </>
            ) : (
              'Bağlantıyı Kaydet'
            )}
          </button>
        </form>
      )}

      {/* Live Chat Stream */}
      <div className="flex-1 overflow-y-auto rounded-2xl border border-white/15 bg-black/20 p-3 flex flex-col gap-2.5">
        {messages.length === 0 ? (
          <div className="my-auto flex flex-col items-center justify-center px-3 py-6 text-center">
            <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl border border-sky-300/25 bg-sky-400/15">
              <Bot className="h-5 w-5 text-sky-300" />
            </div>
            <p className="text-xs font-semibold text-white">Korumalı RimAI Asistanı</p>
            <p className="mt-1 text-[11px] leading-relaxed text-white/60">
              {isConfigured
                ? 'Model bağlı ve Kimlik Kalkanı aktif! Soru sorabilir veya sistem komutları verebilirsin ("Reklamları engelle", "WhatsApp\'ı kilitle").'
                : 'Google Colab\'da eğittiğin modeli yukarıdaki ayarlardan bağladığında gerçek yanıtlar burada görünecek.'}
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col max-w-[90%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'self-end border border-sky-300/35 bg-sky-400/20 text-white'
                  : msg.guardBlocked
                    ? 'self-start border border-amber-300/35 bg-amber-500/15 text-amber-50'
                    : 'self-start border border-white/15 bg-white/10 text-white/95'
              }`}
            >
              <p className="whitespace-pre-wrap">{msg.content}</p>

              {msg.actionsExecuted && msg.actionsExecuted.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {msg.actionsExecuted.map((label) => (
                    <span
                      key={label}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-300/40 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-100"
                    >
                      <Zap className="h-2.5 w-2.5 text-emerald-300" />
                      {label}
                    </span>
                  ))}
                </div>
              )}

              <span className="mt-1 self-end text-[9px] font-mono text-white/45">
                {msg.timestamp}
              </span>
            </div>
          ))
        )}

        {busy && (
          <div className="self-start inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-white/80">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
            Model yanıt üretiyor...
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {error && (
        <div
          role="alert"
          className="shrink-0 rounded-2xl border border-rose-300/35 bg-rose-500/15 px-3 py-2 text-[11px] text-rose-100"
        >
          {error}
        </div>
      )}

      {/* Prompt Input */}
      <form onSubmit={handleSend} className="flex shrink-0 items-center gap-1.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!isConfigured || busy}
          placeholder={
            isConfigured
              ? 'RimAI\'ye sor veya komut ver...'
              : 'Önce yukarıdan Colab URL\'si ekleyin...'
          }
          aria-label="Yapay zeka mesajı"
          className="min-w-0 flex-1 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!isConfigured || busy || !input.trim()}
          aria-label="Gönder"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-sky-300/35 bg-sky-400/25 text-white transition-all hover:bg-sky-400/35 active:scale-95 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
