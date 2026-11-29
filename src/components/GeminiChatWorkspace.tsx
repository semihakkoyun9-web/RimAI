import { useEffect, useRef, useState } from 'react';
import {
  Brain,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Sliders,
  Trash2,
  User,
  X,
  Zap,
} from 'lucide-react';
import { isAuthorizedAdminEmail } from '../core/appContext';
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
import {
  buildCustomizationPrompt,
  isUserAdmin,
  loadActiveUser,
  loadRimAICustomization,
  loginUser,
  logoutUser,
  registerUser,
  saveRimAICustomization,
  type RimAICustomization,
  type RimAIPowerMode,
  type RimAITone,
  type RimAIUser,
  type RimAIVerbosity,
} from '../core/userAuth';
import { RimAILogo } from './RimAILogo';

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

function threadsKeyFor(email?: string | null): string {
  return `rim_ai_threads_v1_${(email || 'guest').toLowerCase()}`;
}

function loadThreads(email?: string | null): ChatThread[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(threadsKeyFor(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

function saveThreads(threads: ChatThread[], email?: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(threadsKeyFor(email), JSON.stringify(threads.slice(0, 40)));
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
  adminEmail: string | null;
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
  adminEmail,
  onAdminSessionChange,
}: GeminiChatWorkspaceProps) {
  const [user, setUser] = useState<RimAIUser | null>(() => loadActiveUser());
  const [customization, setCustomization] = useState<RimAICustomization>(() =>
    loadRimAICustomization(loadActiveUser()?.email)
  );
  const [threads, setThreads] = useState<ChatThread[]>(() => {
    const saved = loadThreads(loadActiveUser()?.email);
    return saved.length > 0 ? saved : [createEmptyThread()];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    const saved = loadThreads(loadActiveUser()?.email);
    return saved.length > 0 ? saved[0].id : '';
  });

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0];

  const [config, setConfig] = useState<CustomAIConfig>(() => loadCustomAIConfig());
  const [memories, setMemories] = useState<string[]>(() => loadMemories());
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<'none' | 'profile' | 'settings'>('none');

  // Real Auth form state
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [nameDraft, setNameDraft] = useState('');
  const [emailDraft, setEmailDraft] = useState('');
  const [passwordDraft, setPasswordDraft] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [settingsSavedNote, setSettingsSavedNote] = useState<string | null>(null);

  const [overlayRunning, setOverlayRunning] = useState(() => {
    try {
      return Boolean(getRimAIHost()?.isOverlayRunning());
    } catch {
      return false;
    }
  });
  const [overlayNotice, setOverlayNotice] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const isAdmin = isUserAdmin(user) || Boolean(adminEmail && isAuthorizedAdminEmail(adminEmail));

  useEffect(() => {
    if (!activeThreadId && threads[0]) {
      setActiveThreadId(threads[0].id);
    }
  }, [activeThreadId, threads]);

  useEffect(() => {
    saveThreads(threads, user?.email);
  }, [threads, user?.email]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, isSending]);

  const switchUserContext = (nextUser: RimAIUser | null) => {
    setUser(nextUser);
    onAdminSessionChange(nextUser && isAuthorizedAdminEmail(nextUser.email) ? nextUser.email : null);
    setCustomization(loadRimAICustomization(nextUser?.email));
    const userThreads = loadThreads(nextUser?.email);
    const list = userThreads.length > 0 ? userThreads : [createEmptyThread()];
    setThreads(list);
    setActiveThreadId(list[0].id);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const result =
        authTab === 'register'
          ? await registerUser(nameDraft, emailDraft, passwordDraft)
          : await loginUser(emailDraft, passwordDraft);
      if (!result.ok) {
        setAuthError(result.error);
        return;
      }
      switchUserContext(result.user);
      setNameDraft('');
      setEmailDraft('');
      setPasswordDraft('');
      setActiveModal('none');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = () => {
    logoutUser();
    switchUserContext(null);
  };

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

    let updatedMemories = memories;
    if (customization.memoryEnabled) {
      const autoMem = extractAutoMemory(text);
      if (autoMem && !memories.includes(autoMem)) {
        updatedMemories = [autoMem, ...memories].slice(0, 40);
        setMemories(updatedMemories);
        saveMemories(updatedMemories);
      }
    }

    const customizationPrompt = buildCustomizationPrompt(customization, user?.name);
    const effectiveConfig: CustomAIConfig = {
      ...config,
      systemPrompt: `${config.systemPrompt}\n${customizationPrompt}`.trim(),
    };

    setIsSending(true);
    try {
      const rawReply = await sendToCustomAI(
        effectiveConfig,
        historySnapshot,
        text,
        customization.memoryEnabled ? updatedMemories : []
      );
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

  const updateCustomization = (patch: Partial<RimAICustomization>) => {
    setCustomization((prev) => {
      const next = { ...prev, ...patch };
      saveRimAICustomization(next, user?.email);
      return next;
    });
    setSettingsSavedNote('RimAI özelleştirmesi kaydedildi.');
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

  const powerBadgeLabel =
    customization.powerMode === 'deep'
      ? 'RimAI Derin Pro'
      : customization.powerMode === 'fast'
        ? 'RimAI Hızlı'
        : 'RimAI Pro';

  const sidebarContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#081226]/95 via-[#070f20]/95 to-[#050b18]/98 border-r border-sky-400/18 text-white">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="flex items-center gap-2.5">
          <RimAILogo className="h-8 w-8 drop-shadow-[0_0_12px_rgba(56,189,248,0.45)]" />
          <span className="text-[17px] font-extrabold tracking-[-0.02em]">
            Rim
            <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-400 bg-clip-text text-transparent">
              AI
            </span>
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

      <div className="flex-1 overflow-y-auto px-2.5 py-1">
        <div className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-sky-200/45">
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
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 text-sky-300/60" />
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
      <div className="border-t border-sky-400/15 p-3 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => {
            setAuthError(null);
            setActiveModal('profile');
            setMobileSidebarOpen(false);
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-white/85 transition-all hover:bg-sky-400/12"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400/30 to-blue-500/30 border border-sky-300/45 text-[11px] font-bold text-white">
            {user ? user.name.slice(0, 1).toUpperCase() : <User className="h-3.5 w-3.5 text-sky-200" />}
          </div>
          <div className="min-w-0 text-left">
            <div className="truncate font-semibold text-white">
              {user ? user.name : 'Giriş Yap / Kayıt Ol'}
            </div>
            <div className="truncate text-[10px] text-sky-200/55">
              {user ? (isAdmin ? 'Yönetici • ' : '') + user.email : 'Profilini oluştur'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSettingsSavedNote(null);
            setActiveModal('settings');
            setMobileSidebarOpen(false);
          }}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium text-white/80 transition-all hover:bg-sky-400/12 hover:text-white"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.06] border border-sky-300/20">
            <Settings className="h-3.5 w-3.5 text-sky-200" />
          </div>
          <span>RimAI Ayarları</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative flex h-dvh w-screen overflow-hidden bg-[#040915] text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(14,165,233,0.22),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(37,99,235,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(6,182,212,0.12),transparent_50%)]"
      />

      <aside className="hidden md:block w-[272px] shrink-0 z-20">{sidebarContent}</aside>

      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative z-50 w-[272px] max-w-[82vw] h-full">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Gemini-Style Chat Area */}
      <div className="relative z-10 flex flex-1 flex-col min-w-0 h-full">
        <header className="flex h-14 shrink-0 items-center justify-between px-4 md:px-6 border-b border-sky-400/12">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="md:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-sky-300/25 bg-sky-400/10 text-white"
              aria-label="Geçmiş menüsünü aç"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-[16px] font-bold tracking-[-0.02em]">
              Rim<span className="text-sky-300">AI</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setActiveModal('settings')}
            className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/30 bg-sky-400/12 px-3 py-1 text-[11px] font-semibold text-sky-100 hover:bg-sky-400/22 transition-all"
          >
            <Zap className="h-3.5 w-3.5 text-cyan-300" />
            <span>{powerBadgeLabel}</span>
          </button>
        </header>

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
                    {user ? `Merhaba ${user.name.split(' ')[0]}, ben ` : 'Merhaba, ben '}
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

      {/* REAL AUTH PROFILE MODAL (Sign Up / Sign In / Account) */}
      {activeModal === 'profile' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-sky-300/25 bg-[#081224] p-5 text-white shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h2 className="text-sm font-bold">RimAI Profil & Hesap</h2>
              <button
                type="button"
                onClick={() => setActiveModal('none')}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-white/75 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              {user ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3 rounded-2xl border border-sky-300/25 bg-sky-500/10 p-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 text-base font-bold text-slate-950">
                      {user.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-white">{user.name}</div>
                      <div className="truncate text-xs text-sky-200/75">{user.email}</div>
                      {isAdmin && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-400/20 border border-emerald-300/35 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                          <ShieldCheck className="h-3 w-3" />
                          Yönetici Hesabı
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-white/55">
                    Sohbet geçmişin ve RimAI özelleştirme ayarların bu hesaba özel olarak şifreli şekilde saklanır.
                  </p>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-300/35 bg-rose-500/15 py-2.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/25"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Hesaptan Çıkış Yap
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-3.5">
                  <div className="grid grid-cols-2 gap-1 rounded-full border border-white/12 bg-white/[0.04] p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('login');
                        setAuthError(null);
                      }}
                      className={`rounded-full py-1.5 text-xs font-semibold transition-all ${
                        authTab === 'login'
                          ? 'bg-sky-400/25 text-white border border-sky-300/35'
                          : 'text-white/60 hover:text-white'
                      }`}
                    >
                      Giriş Yap
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthTab('register');
                        setAuthError(null);
                      }}
                      className={`rounded-full py-1.5 text-xs font-semibold transition-all ${
                        authTab === 'register'
                          ? 'bg-sky-400/25 text-white border border-sky-300/35'
                          : 'text-white/60 hover:text-white'
                      }`}
                    >
                      Kayıt Ol
                    </button>
                  </div>

                  <form onSubmit={handleAuthSubmit} className="flex flex-col gap-2.5">
                    {authTab === 'register' && (
                      <input
                        type="text"
                        required
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        placeholder="Ad Soyad"
                        className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2.5 text-xs text-white placeholder:text-white/40 focus:border-sky-300/60 focus:outline-none"
                      />
                    )}
                    <input
                      type="email"
                      required
                      value={emailDraft}
                      onChange={(e) => setEmailDraft(e.target.value)}
                      placeholder="E-posta adresin"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2.5 text-xs text-white placeholder:text-white/40 focus:border-sky-300/60 focus:outline-none"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={passwordDraft}
                      onChange={(e) => setPasswordDraft(e.target.value)}
                      placeholder="Şifre (en az 6 karakter)"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2.5 text-xs text-white placeholder:text-white/40 focus:border-sky-300/60 focus:outline-none"
                    />
                    {authError && <p className="text-[11px] text-rose-300">{authError}</p>}
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="mt-1 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 py-2.5 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-50"
                    >
                      {authBusy
                        ? 'İşleniyor...'
                        : authTab === 'register'
                          ? 'Hesap Oluştur ve Giriş Yap'
                          : 'Giriş Yap'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* RIMAI CUSTOMIZATION & POWER SETTINGS MODAL (No Display Mode) */}
      {activeModal === 'settings' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[86dvh] overflow-y-auto rounded-3xl border border-sky-300/25 bg-[#081224] p-5 text-white shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-sky-300" />
                <h2 className="text-sm font-bold">RimAI Özelleştirme & Güçlendirme</h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal('none')}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-white/75 hover:bg-white/15"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 1. Power / Boost Mode */}
            <section className="rounded-2xl border border-sky-300/20 bg-sky-950/35 p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Zap className="h-3.5 w-3.5 text-cyan-300" />
                <span>Güçlendirme Modu</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'fast', label: 'Hızlı', desc: 'Seri & kısa' },
                    { id: 'balanced', label: 'Dengeli', desc: 'Akıcı standart' },
                    { id: 'deep', label: 'Derin Pro', desc: 'Kapsamlı analiz' },
                  ] as Array<{ id: RimAIPowerMode; label: string; desc: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updateCustomization({ powerMode: m.id })}
                    className={`rounded-xl border p-2.5 text-left transition-all ${
                      customization.powerMode === m.id
                        ? 'border-cyan-300/60 bg-sky-400/25 text-white'
                        : 'border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="text-xs font-bold">{m.label}</div>
                    <div className="text-[10px] text-sky-200/65">{m.desc}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* 2. Personality / Tone */}
            <section className="rounded-2xl border border-sky-300/20 bg-sky-950/35 p-3.5 flex flex-col gap-2.5">
              <div className="text-xs font-bold text-white">Konuşma Üslubu</div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'natural', label: 'Doğal' },
                    { id: 'friendly', label: 'Samimi' },
                    { id: 'professional', label: 'Profesyonel' },
                    { id: 'concise', label: 'Kısa & Net' },
                    { id: 'technical', label: 'Kod & Teknik' },
                  ] as Array<{ id: RimAITone; label: string }>
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updateCustomization({ tone: t.id })}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
                      customization.tone === t.id
                        ? 'border-cyan-300/60 bg-sky-400/25 text-white'
                        : 'border-white/12 bg-white/[0.04] text-white/70 hover:bg-white/[0.09]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </section>

            {/* 3. Response Length */}
            <section className="rounded-2xl border border-sky-300/20 bg-sky-950/35 p-3.5 flex flex-col gap-2">
              <div className="text-xs font-bold text-white">Yanıt Uzunluğu</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'short', label: 'Kısa' },
                    { id: 'medium', label: 'Orta' },
                    { id: 'detailed', label: 'Detaylı' },
                  ] as Array<{ id: RimAIVerbosity; label: string }>
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => updateCustomization({ verbosity: v.id })}
                    className={`rounded-xl border py-2 text-xs font-semibold transition-all ${
                      customization.verbosity === v.id
                        ? 'border-cyan-300/60 bg-sky-400/25 text-white'
                        : 'border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </section>

            {/* 4. Memory & Custom Instructions */}
            <section className="rounded-2xl border border-sky-300/20 bg-sky-950/35 p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Brain className="h-4 w-4 text-cyan-300" />
                  <div>
                    <div className="text-xs font-bold text-white">Kişisel Hafıza ({memories.length})</div>
                    <div className="text-[10px] text-sky-200/60">
                      RimAI tercihlerini hatırlayıp sana özel yanıt versin.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateCustomization({ memoryEnabled: !customization.memoryEnabled })
                  }
                  className={`rounded-full px-3 py-1 text-[11px] font-bold border ${
                    customization.memoryEnabled
                      ? 'border-emerald-300/45 bg-emerald-400/20 text-emerald-200'
                      : 'border-white/15 bg-white/[0.06] text-white/60'
                  }`}
                >
                  {customization.memoryEnabled ? 'Açık' : 'Kapalı'}
                </button>
              </div>

              {memories.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMemories([]);
                    saveMemories([]);
                    setSettingsSavedNote('Kayıtlı hafıza temizlendi.');
                  }}
                  className="self-start text-[11px] text-rose-300 hover:underline"
                >
                  Kayıtlı hafızayı temizle
                </button>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-white">Özel Talimat</label>
                <textarea
                  rows={2}
                  value={customization.customInstruction}
                  onChange={(e) =>
                    updateCustomization({ customInstruction: e.target.value })
                  }
                  placeholder="Örn: Cevapları her zaman maddeler halinde ve kısa örneklerle ver..."
                  className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-white placeholder:text-white/35 focus:border-sky-300/60 focus:outline-none"
                />
              </div>
            </section>

            {/* Android Native Overlay Toggle (APK only) */}
            {Boolean(getRimAIHost()) && (
              <section className="rounded-2xl border border-sky-300/30 bg-sky-400/10 p-3.5 flex flex-col gap-2">
                <div className="text-xs font-semibold text-white">Android Sistem Kenar Çubuğu</div>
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

            {/* Admin-Only Server Settings */}
            {isAdmin && (
              <section className="rounded-2xl border border-emerald-300/25 bg-emerald-400/[0.06] p-3.5 flex flex-col gap-2">
                <div className="text-xs font-bold text-emerald-200">
                  Sunucu Ayarları (Yönetici: semihakkoyun9@gmail.com)
                </div>
                <input
                  type="text"
                  value={config.endpointUrl}
                  onChange={(e) => setConfig((c) => ({ ...c, endpointUrl: e.target.value }))}
                  className="w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-white focus:border-sky-300/50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    saveCustomAIConfig(config);
                    setSettingsSavedNote('Yönetici sunucu adresi kaydedildi.');
                  }}
                  className="w-full rounded-xl border border-emerald-300/40 bg-emerald-400/25 py-2 text-xs font-semibold text-white hover:bg-emerald-400/35"
                >
                  Sunucu Adresini Kaydet
                </button>
              </section>
            )}

            {settingsSavedNote && (
              <p className="text-center text-[11px] font-medium text-cyan-200">
                {settingsSavedNote}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
