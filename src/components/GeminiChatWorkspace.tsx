import { useEffect, useRef, useState } from 'react';
import {
  LogOut,
  Maximize2,
  Menu,
  MessageSquare,
  PanelLeft,
  PanelRight,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { RimAILogo } from './RimAILogo';
import {
  isAuthorizedAdminEmail,
  type DisplayMode,
} from '../core/appContext';
import {
  checkInputGuardrail,
  extractAutoMemory,
  loadCustomAIConfig,
  loadMemories,
  parseAIActions,
  saveCustomAIConfig,
  saveMemories,
  sendToCustomAI,
  type ChatMessage,
  type CustomAIConfig,
} from '../core/customAiClient';
import type { EdgeSide } from '../core/drawerGesture';

interface ChatThread {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

interface RimAIHostBridge {
  startOverlay: (side: string) => boolean;
  stopOverlay: () => void;
  isOverlayRunning: () => boolean;
}

function getRimAIHost(): RimAIHostBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { RimAIHost?: RimAIHostBridge }).RimAIHost ?? null;
}

const THREADS_STORAGE_KEY = 'rim_ai_threads_v1';

function loadThreads(): ChatThread[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(THREADS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

function saveThreads(threads: ChatThread[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(THREADS_STORAGE_KEY, JSON.stringify(threads.slice(0, 40)));
  } catch {
    // ignore storage errors
  }
}

function createEmptyThread(): ChatThread {
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'Yeni Sohbet',
    updatedAt: Date.now(),
    messages: [],
  };
}

interface GeminiChatWorkspaceProps {
  side: EdgeSide;
  isAppleMobile: boolean;
  adminEmail: string | null;
  onChangeSide: (side: EdgeSide) => void;
  onChangeDisplayMode: (mode: DisplayMode) => void;
  onAdminSessionChange: (email: string | null) => void;
}

const QUICK_PROMPTS = [
  'Bana bugün için verimli bir çalışma planı hazırla',
  'Karmaşık bir konuyu 3 basit maddede açıkla',
  'Kısa ve etkileyici bir proje açıklaması yaz',
  'Kod yazarken hızlanmak için en iyi ipuçları neler?',
];

export function GeminiChatWorkspace({
  side,
  isAppleMobile,
  adminEmail,
  onChangeSide,
  onChangeDisplayMode,
  onAdminSessionChange,
}: GeminiChatWorkspaceProps) {
  const [threads, setThreads] = useState<ChatThread[]>(() => {
    const saved = loadThreads();
    return saved.length > 0 ? saved : [createEmptyThread()];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    const saved = loadThreads();
    return saved.length > 0 ? saved[0].id : '';
  });

  // Ensure activeThreadId always points to an existing thread
  const activeThread =
    threads.find((t) => t.id === activeThreadId) ?? threads[0];

  const [config, setConfig] = useState<CustomAIConfig>(() => loadCustomAIConfig());
  const [memories, setMemories] = useState<string[]>(() => loadMemories());
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<'none' | 'profile' | 'settings'>('none');
  const [emailDraft, setEmailDraft] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [configSavedNote, setConfigSavedNote] = useState<string | null>(null);

  const [overlayRunning, setOverlayRunning] = useState(() => {
    try {
      return Boolean(getRimAIHost()?.isOverlayRunning());
    } catch {
      return false;
    }
  });
  const [overlayNotice, setOverlayNotice] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const isAdmin = Boolean(adminEmail && isAuthorizedAdminEmail(adminEmail));

  useEffect(() => {
    if (!activeThreadId && threads[0]) {
      setActiveThreadId(threads[0].id);
    }
  }, [activeThreadId, threads]);

  useEffect(() => {
    saveThreads(threads);
  }, [threads]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, isSending]);

  const handleNewChat = () => {
    const existingEmpty = threads.find((t) => t.messages.length === 0);
    if (existingEmpty) {
      setActiveThreadId(existingEmpty.id);
    } else {
      const fresh = createEmptyThread();
      setThreads((prev) => [fresh, ...prev]);
      setActiveThreadId(fresh.id);
    }
    setErrorMsg(null);
    setMobileSidebarOpen(false);
  };

  const handleDeleteThread = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh = createEmptyThread();
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThread?.id === id) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  };

  const appendMessageToActive = (msg: ChatMessage, autoTitle?: string) => {
    const targetId = activeThread.id;
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== targetId) return t;
        const title =
          t.messages.length === 0 && autoTitle
            ? autoTitle.slice(0, 36) + (autoTitle.length > 36 ? '…' : '')
            : t.title;
        return {
          ...t,
          title,
          updatedAt: Date.now(),
          messages: [...t.messages, msg],
        };
      })
    );
  };

  const handleSend = async (customText?: string) => {
    const text = (customText ?? input).trim();
    if (!text || isSending) return;

    setInput('');
    setErrorMsg(null);

    const now = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: now,
    };

    const historySnapshot = activeThread.messages;
    appendMessageToActive(userMsg, text);

    // Guardrail check
    const guard = checkInputGuardrail(text);
    if (!guard.allowed && guard.safeReply) {
      appendMessageToActive({
        id: `g-${Date.now()}`,
        role: 'assistant',
        content: guard.safeReply,
        timestamp: now,
        guardBlocked: true,
      });
      return;
    }

    // Auto memory extraction
    const autoMem = extractAutoMemory(text);
    let updatedMemories = memories;
    if (autoMem && !memories.includes(autoMem)) {
      updatedMemories = [autoMem, ...memories].slice(0, 40);
      setMemories(updatedMemories);
      saveMemories(updatedMemories);
    }

    setIsSending(true);
    try {
      const rawReply = await sendToCustomAI(config, historySnapshot, text, updatedMemories);
      const { cleanText, actions } = parseAIActions(rawReply);

      for (const act of actions) {
        if (act.domain === 'open_youtube') {
          const q = encodeURIComponent(act.arg || act.command || '');
          window.open(
            q ? `https://www.youtube.com/results?search_query=${q}` : 'https://www.youtube.com',
            '_blank',
            'noopener,noreferrer'
          );
        }
      }

      appendMessageToActive({
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: cleanText || rawReply,
        timestamp: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'RimAI sunucusuna ulaşılamadı.');
    } finally {
      setIsSending(false);
    }
  };

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!isAuthorizedAdminEmail(emailDraft)) {
      setAuthError('Yetkisiz hesap. Yapay zeka ayarları yalnızca yöneticiye açıktır.');
      return;
    }
    onAdminSessionChange(emailDraft.trim().toLowerCase());
    setEmailDraft('');
  };

  const handleToggleNativeOverlay = () => {
    const host = getRimAIHost();
    if (!host) return;
    setOverlayNotice(null);
    if (overlayRunning) {
      host.stopOverlay();
      setOverlayRunning(false);
      setOverlayNotice('Sistem kenar çubuğu durduruldu.');
    } else {
      const started = host.startOverlay(side);
      if (started) {
        setOverlayRunning(true);
        setOverlayNotice('Sistem kenar çubuğu aktif! Artık tüm uygulamaların üzerinde kullanabilirsin.');
      } else {
        setOverlayNotice('Önce açılan ekrandan "Diğer uygulamaların üzerinde göster" iznini aç, sonra tekrar bas.');
      }
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#081226]/95 via-[#070f20]/95 to-[#050b18]/98 border-r border-sky-400/18 text-white">
      {/* Top: Custom RimAI Logo + Brand */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="flex items-center gap-2.5">
          <RimAILogo className="h-8 w-8 drop-shadow-[0_0_12px_rgba(56,189,248,0.45)]" />
          <span className="text-[17px] font-extrabold tracking-[-0.02em]">
            Rim<span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-400 bg-clip-text text-transparent">AI</span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          className="md:hidden flex h-8 w-8 items-center justify-center rounded-full border border-sky-300/25 bg-sky-400/10 text-sky-100"
          aria-label="Menüyü kapat"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex w-full items-center gap-2.5 rounded-2xl border border-sky-400/35 bg-gradient-to-r from-sky-500/25 to-blue-600/25 px-3.5 py-2.5 text-xs font-semibold text-white shadow-[0_6px_20px_rgba(14,165,233,0.18)] transition-all hover:from-sky-500/35 hover:to-blue-600/35 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4 text-cyan-300" />
          <span>Yeni Sohbet</span>
        </button>
      </div>

      {/* Middle: Chat History */}
      <div className="flex-1 overflow-y-auto px-2.5 py-1">
        <div className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/40">
          Geçmiş
        </div>
        <div className="flex flex-col gap-1">
          {threads.map((thread) => {
            const isActive = thread.id === activeThread?.id;
            return (
              <div
                key={thread.id}
                onClick={() => {
                  setActiveThreadId(thread.id);
                  setMobileSidebarOpen(false);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setActiveThreadId(thread.id);
                    setMobileSidebarOpen(false);
                  }
                }}
                className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-all cursor-pointer ${
                  isActive
                    ? 'bg-sky-400/18 text-white border border-sky-300/30 font-semibold'
                    : 'text-white/70 hover:bg-white/[0.06] hover:text-white border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 text-white/45" />
                  <span className="truncate">{thread.title}</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDeleteThread(thread.id, e)}
                  title="Sohbeti sil"
                  aria-label="Sohbeti sil"
                  className="opacity-0 group-hover:opacity-100 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white/50 hover:bg-white/10 hover:text-rose-300 transition-opacity"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Pinned: Profile & Settings */}
      <div className="border-t border-white/[0.08] p-3 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => {
            setActiveModal('profile');
            setMobileSidebarOpen(false);
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-white/85 transition-all hover:bg-white/[0.08]"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-400/20 border border-sky-300/35">
            <User className="h-3.5 w-3.5 text-sky-200" />
          </div>
          <div className="min-w-0 text-left">
            <div className="truncate font-semibold text-white">
              {isAdmin ? 'Semih Akkoyun' : 'Profil'}
            </div>
            <div className="truncate text-[10px] text-white/45">
              {isAdmin ? 'Yönetici Aktif' : 'Hesap & Yönetici Girişi'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveModal('settings');
            setMobileSidebarOpen(false);
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-white/80 transition-all hover:bg-white/[0.08] hover:text-white"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.06] border border-white/12">
            <Settings className="h-3.5 w-3.5 text-white/80" />
          </div>
          <span>Ayarlar</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative flex h-dvh w-screen overflow-hidden bg-[#040915] text-white">
      {/* Vibrant Electric Blue / Cyan / Cobalt Ambient Aurora */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(14,165,233,0.22),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(37,99,235,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(6,182,212,0.12),transparent_50%)]"
      />

      {/* Desktop Always-Open Left Sidebar */}
      <aside className="hidden md:block w-[272px] shrink-0 z-20">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative z-50 w-[272px] max-w-[82vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Gemini-Style Chat Area */}
      <div className="relative z-10 flex flex-1 flex-col min-w-0 h-full">
        {/* Minimal Top Header */}
        <header className="flex h-14 shrink-0 items-center justify-between px-4 md:px-6 border-b border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="md:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-white/85"
              aria-label="Geçmiş menüsünü aç"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-[16px] font-bold tracking-[-0.02em]">
              Rim<span className="text-sky-300">AI</span>
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 text-[11px] font-medium text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>RimAI Pro</span>
          </div>
        </header>

        {/* Chat Stream */}
        <div className="flex-1 overflow-y-auto px-4 py-6">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            {activeThread.messages.length === 0 ? (
              <div className="mt-12 md:mt-20 flex flex-col items-center text-center gap-6">
                <div className="relative">
                  <div className="absolute -inset-3 rounded-full bg-sky-500/25 blur-2xl" />
                  <RimAILogo className="relative h-16 w-16 drop-shadow-[0_0_24px_rgba(56,189,248,0.55)]" />
                </div>
                <div>
                  <h1 className="text-2xl md:text-4xl font-extrabold tracking-[-0.03em] text-white">
                    Merhaba, ben{' '}
                    <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-500 bg-clip-text text-transparent">
                      RimAI
                    </span>
                  </h1>
                  <p className="mt-2 text-sm text-sky-100/70">
                    Bugün sana nasıl yardımcı olabilirim?
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl mt-2">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSend(q)}
                      className="rounded-2xl border border-sky-400/22 bg-sky-950/35 px-4 py-3.5 text-left text-xs font-medium text-sky-50/90 shadow-[0_6px_20px_rgba(2,132,199,0.10)] transition-all hover:bg-sky-500/20 hover:border-sky-300/45 hover:text-white active:scale-[0.99]"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeThread.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'assistant' && (
                    <RimAILogo className="h-8 w-8 shrink-0 mt-0.5 drop-shadow-[0_0_10px_rgba(56,189,248,0.4)]" />
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-gradient-to-br from-sky-500/45 to-blue-600/45 border border-sky-300/45 text-white shadow-[0_6px_24px_rgba(14,165,233,0.22)]'
                        : 'bg-sky-950/40 border border-sky-300/20 text-white/95'
                    }`}
                  >
                    <div>{msg.content}</div>
                    <div className="mt-1.5 text-[10px] text-sky-200/50 text-right">
                      {msg.timestamp}
                    </div>
                  </div>
                </div>
              ))
            )}

            {isSending && (
              <div className="flex items-center gap-3">
                <RimAILogo className="h-8 w-8 shrink-0 animate-pulse" />
                <div className="rounded-2xl border border-sky-300/25 bg-sky-950/40 px-4 py-3 text-xs text-sky-200/80">
                  RimAI yanıtlıyor...
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-100">
                {errorMsg}
              </div>
            )}
            <div ref={endRef} />
          </div>
        </div>

        {/* Bottom Gemini-Style Floating Input Pill */}
        <div className="shrink-0 px-4 pb-5 pt-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="mx-auto flex w-full max-w-3xl items-center gap-2 rounded-3xl border border-sky-400/30 bg-[#081326]/90 px-4 py-2.5 shadow-[0_12px_40px_rgba(14,165,233,0.18)] focus-within:border-cyan-300/65 focus-within:shadow-[0_12px_44px_rgba(14,165,233,0.32)] transition-all"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="RimAI'ye bir şey sor..."
              className="flex-1 bg-transparent text-sm text-white placeholder:text-sky-200/45 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || isSending}
              aria-label="Gönder"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 shadow-[0_0_18px_rgba(56,189,248,0.5)] transition-all hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>

      {/* PROFILE MODAL */}
      {activeModal === 'profile' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#0b101d] p-5 text-white shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h2 className="text-sm font-bold">Profil & Yönetici Hesabı</h2>
              <button
                type="button"
                onClick={() => setActiveModal('none')}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-white/75 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3">
              {isAdmin ? (
                <div className="rounded-2xl border border-emerald-300/30 bg-emerald-400/10 p-3.5">
                  <div className="text-xs font-semibold text-emerald-200">Yönetici Girişi Aktif</div>
                  <div className="mt-1 text-xs text-white/80">{adminEmail}</div>
                  <p className="mt-1.5 text-[11px] text-white/60">
                    Yapay zeka sunucu ayarları Ayarlar menüsünde senin için açık.
                  </p>
                  <button
                    type="button"
                    onClick={() => onAdminSessionChange(null)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Çıkış Yap
                  </button>
                </div>
              ) : (
                <form onSubmit={handleAdminLogin} className="flex flex-col gap-2.5">
                  <p className="text-xs text-white/65">
                    Yapay zeka ayarları kilitlidir. Yalnızca yetkili yönetici hesabı ile açılır.
                  </p>
                  <input
                    type="email"
                    value={emailDraft}
                    onChange={(e) => setEmailDraft(e.target.value)}
                    placeholder="Yönetici e-posta adresi..."
                    className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-xs text-white placeholder:text-white/40 focus:border-sky-300/50 focus:outline-none"
                  />
                  {authError && <p className="text-[11px] text-rose-300">{authError}</p>}
                  <button
                    type="submit"
                    className="w-full rounded-xl border border-sky-300/40 bg-sky-400/25 py-2.5 text-xs font-semibold text-white hover:bg-sky-400/35"
                  >
                    Giriş Yap
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL */}
      {activeModal === 'settings' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-3xl border border-white/15 bg-[#0b101d] p-5 text-white shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h2 className="text-sm font-bold">Ayarlar</h2>
              <button
                type="button"
                onClick={() => {
                  setActiveModal('none');
                  setConfigSavedNote(null);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-white/75 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Android Native Overlay Toggle (APK only) */}
            {Boolean(getRimAIHost()) && (
              <section className="rounded-2xl border border-sky-300/30 bg-sky-400/10 p-3.5 flex flex-col gap-2">
                <div className="text-xs font-semibold text-white">Android Sistem Kenar Çubuğu</div>
                <p className="text-[11px] text-white/65">
                  Diğer uygulamaların üzerinde yüzen kenar çubuğunu başlat/durdur.
                </p>
                <button
                  type="button"
                  onClick={handleToggleNativeOverlay}
                  className={`w-full rounded-xl py-2.5 text-xs font-semibold ${
                    overlayRunning
                      ? 'border border-rose-300/35 bg-rose-500/25 text-rose-100'
                      : 'border border-sky-300/45 bg-sky-400/25 text-white'
                  }`}
                >
                  {overlayRunning ? 'Sistem Kenar Çubuğunu Durdur' : 'Sistem Kenar Çubuğunu Başlat'}
                </button>
                {overlayNotice && <p className="text-[11px] text-sky-200">{overlayNotice}</p>}
              </section>
            )}

            {/* Display Mode */}
            <section className="rounded-2xl border border-white/12 bg-white/[0.04] p-3.5 flex flex-col gap-2.5">
              <div className="text-xs font-semibold text-white">Görünüm Modu</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeDisplayMode('fullscreen')}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-300/45 bg-sky-400/20 py-2.5 text-xs font-semibold text-white"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Tam Ekran
                </button>
                <button
                  type="button"
                  disabled={isAppleMobile}
                  onClick={() => {
                    if (!isAppleMobile) {
                      onChangeDisplayMode('drawer');
                      setActiveModal('none');
                    }
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold ${
                    isAppleMobile
                      ? 'border-white/5 bg-white/[0.02] text-white/30 cursor-not-allowed'
                      : 'border-white/15 bg-white/[0.05] text-white/80 hover:bg-white/10'
                  }`}
                >
                  {side === 'left' ? <PanelLeft className="h-3.5 w-3.5" /> : <PanelRight className="h-3.5 w-3.5" />}
                  Kenar Çubuğu
                </button>
              </div>
              {!isAppleMobile && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onChangeSide('left')}
                    className={`rounded-xl border py-1.5 text-[11px] font-medium ${
                      side === 'left'
                        ? 'border-sky-300/40 bg-sky-400/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-white/65'
                    }`}
                  >
                    Sol Kenar
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSide('right')}
                    className={`rounded-xl border py-1.5 text-[11px] font-medium ${
                      side === 'right'
                        ? 'border-sky-300/40 bg-sky-400/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-white/65'
                    }`}
                  >
                    Sağ Kenar
                  </button>
                </div>
              )}
            </section>

            {/* Admin-Only AI Server & Prompt Settings */}
            {isAdmin && (
              <section className="rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.06] p-3.5 flex flex-col gap-2.5">
                <div className="text-xs font-semibold text-emerald-200">
                  Yapay Zeka Ayarları (Yönetici)
                </div>
                <label className="text-[11px] text-white/65">Sunucu URL</label>
                <input
                  type="text"
                  value={config.endpointUrl}
                  onChange={(e) => setConfig((c) => ({ ...c, endpointUrl: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-white focus:border-sky-300/50 focus:outline-none"
                />
                <label className="text-[11px] text-white/65">Sistem Talimatı (Üslup / Kurallar)</label>
                <textarea
                  rows={3}
                  value={config.systemPrompt}
                  onChange={(e) => setConfig((c) => ({ ...c, systemPrompt: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-white focus:border-sky-300/50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    saveCustomAIConfig(config);
                    setConfigSavedNote('Yapay zeka ayarları kaydedildi.');
                  }}
                  className="w-full rounded-xl border border-emerald-300/40 bg-emerald-400/25 py-2 text-xs font-semibold text-white hover:bg-emerald-400/35"
                >
                  Ayarları Kaydet
                </button>
                {configSavedNote && (
                  <p className="text-[11px] text-emerald-200">{configSavedNote}</p>
                )}
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
