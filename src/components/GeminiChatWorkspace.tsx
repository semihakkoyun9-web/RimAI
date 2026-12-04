import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  FileArchive,
  FileText,
  Globe,
  Headphones,
  Image as ImageIcon,
  ImagePlus,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Puzzle,
  Radar,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sliders,
  Smartphone,
  Square,
  SquarePen,
  Trash2,
  User,
  Video,
  Volume2,
  VolumeX,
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
  streamFromCustomAI,
  type ChatMessage,
  type CustomAIConfig,
} from '../core/customAiClient';
import type { EdgeSide } from '../core/drawerGesture';
import {
  firebaseGoogleLogin,
  firebaseLogin,
  firebaseLogout,
  firebaseRegister,
  isFirebaseConfigured,
  saveCloudUserData,
  subscribeCloudUserData,
  subscribeFirebaseAuth,
} from '../core/firebaseSync';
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
import {
  buildGeneratedImageUrl,
  parseChatAttachment,
  type ParsedAttachment,
} from '../core/fileAttachmentParser';
import { speakNaturalTurkish, stopNaturalSpeech } from '../core/naturalTts';
import { AmbientStarfield } from './AmbientStarfield';
import { ChatMessageRenderer } from './ChatMessageRenderer';
import { RimAILogo } from './RimAILogo';

interface ChatThread {
  id: string;
  title: string;
  updatedAt: number;
  pinned?: boolean;
  messages: ChatMessage[];
}

interface RimNote {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
}

function notesKeyFor(email?: string | null): string {
  return `rim_ai_notes_v1_${(email || 'guest').toLowerCase()}`;
}

function loadNotes(email?: string | null): RimNote[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(notesKeyFor(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 40) : [];
  } catch {
    return [];
  }
}

function saveNotes(notes: RimNote[], email?: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(notesKeyFor(email), JSON.stringify(notes.slice(0, 40)));
  } catch {
    // ignore storage errors
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const RIM_MODELS: Array<{
  id: RimAIPowerMode;
  name: string;
  shortName: string;
  tagline: string;
  accent: string;
}> = [
  {
    id: 'fast',
    name: 'Rim Spark',
    shortName: 'Spark',
    tagline: 'Hızlı & anlık yanıtlar',
    accent: 'text-amber-300',
  },
  {
    id: 'balanced',
    name: 'Rim Nova',
    shortName: 'Nova',
    tagline: 'Dengeli zeka, kod & sohbet',
    accent: 'text-cyan-300',
  },
  {
    id: 'deep',
    name: 'Rim Apex',
    shortName: 'Apex',
    tagline: 'Derin düşünme & pro analiz',
    accent: 'text-indigo-300',
  },
];

interface RimAIHostBridge {
  startOverlay: (side: string) => boolean;
  stopOverlay: () => void;
  isOverlayRunning: () => boolean;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getRimAIHost(): RimAIHostBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { RimAIHost?: RimAIHostBridge }).RimAIHost ?? null;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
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
    return Array.isArray(parsed) ? parsed.slice(0, 60) : [];
  } catch {
    return [];
  }
}

function saveThreads(threads: ChatThread[], email?: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(threadsKeyFor(email), JSON.stringify(threads.slice(0, 60)));
  } catch {
    // ignore storage errors
  }
}

function createEmptyThread(): ChatThread {
  return {
    id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'Yeni Sohbet',
    updatedAt: Date.now(),
    pinned: false,
    messages: [],
  };
}

function groupThreadsByDate(threads: ChatThread[]): Array<{ label: string; items: ChatThread[] }> {
  const pinned: ChatThread[] = [];
  const today: ChatThread[] = [];
  const yesterday: ChatThread[] = [];
  const week: ChatThread[] = [];
  const older: ChatThread[] = [];

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 7 * 86_400_000;

  const sorted = [...threads].sort((a, b) => b.updatedAt - a.updatedAt);

  for (const t of sorted) {
    if (t.pinned) {
      pinned.push(t);
    } else if (t.updatedAt >= startOfToday) {
      today.push(t);
    } else if (t.updatedAt >= startOfYesterday) {
      yesterday.push(t);
    } else if (t.updatedAt >= startOfWeek) {
      week.push(t);
    } else {
      older.push(t);
    }
  }

  return [
    { label: 'Sabitlenenler', items: pinned },
    { label: 'Bugün', items: today },
    { label: 'Dün', items: yesterday },
    { label: 'Son 7 Gün', items: week },
    { label: 'Daha Eski', items: older },
  ].filter((g) => g.items.length > 0);
}

interface GeminiChatWorkspaceProps {
  side: EdgeSide;
  adminEmail: string | null;
  onAdminSessionChange: (email: string | null) => void;
}

function getTurkishGreeting(userName?: string | null): string {
  const hour = new Date().getHours();
  const base =
    hour >= 5 && hour < 12
      ? 'Günaydın'
      : hour >= 12 && hour < 18
        ? 'İyi günler'
        : 'İyi akşamlar';
  const rawFirst = userName?.trim().split(/\s+/)[0];
  if (!rawFirst) return base;
  const formatted = rawFirst.charAt(0).toLocaleUpperCase('tr-TR') + rawFirst.slice(1);
  return `${base} ${formatted}`;
}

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

  const [historyQuery, setHistoryQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const [config, setConfig] = useState<CustomAIConfig>(() => loadCustomAIConfig());
  const [memories, setMemories] = useState<string[]>(() => loadMemories());
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [attachment, setAttachment] = useState<ParsedAttachment | null>(null);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [imageGenMode, setImageGenMode] = useState(false);
  const [webSearchMode, setWebSearchMode] = useState(false);
  const [liveVoiceMode, setLiveVoiceMode] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [deferredPwaPrompt, setDeferredPwaPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const liveVoiceRef = useRef(false);
  const cloudHydratedRef = useRef(false);
  const isApplyingRemoteRef = useRef(false);
  const lastRemoteUpdateRef = useRef(0);
  const threadsRef = useRef<ChatThread[]>(threads);
  const customizationRef = useRef<RimAICustomization>(customization);
  const memoriesRef = useRef<string[]>(memories);
  const [cloudStatus, setCloudStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [cloudError, setCloudError] = useState<string | null>(null);
  const firebaseEnabled = isFirebaseConfigured();

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeModal, setActiveModal] = useState<
    'none' | 'profile' | 'settings' | 'extension' | 'pwa' | 'notes' | 'gallery'
  >('none');
  const [workMode, setWorkMode] = useState<'chat' | 'research'>('chat');
  const [notes, setNotes] = useState<RimNote[]>(() => loadNotes(loadActiveUser()?.email));
  const [noteTitleDraft, setNoteTitleDraft] = useState('');
  const [noteBodyDraft, setNoteBodyDraft] = useState('');
  const [keyboardLiftPx, setKeyboardLiftPx] = useState(0);
  const historySearchRef = useRef<HTMLInputElement>(null);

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

  const chatScrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const isAdmin = isUserAdmin(user) || Boolean(adminEmail && isAuthorizedAdminEmail(adminEmail));

  useEffect(() => {
    if (!activeThreadId && threads[0]) {
      setActiveThreadId(threads[0].id);
    }
  }, [activeThreadId, threads]);

  useEffect(() => {
    liveVoiceRef.current = liveVoiceMode;
  }, [liveVoiceMode]);

  useEffect(() => {
    threadsRef.current = threads;
    customizationRef.current = customization;
    memoriesRef.current = memories;
  }, [threads, customization, memories]);

  useEffect(() => {
    saveThreads(threads, user?.email);
    // Skip writing if not hydrated yet OR if this state update just came from Firestore
    if (!firebaseEnabled || !user?.id || !cloudHydratedRef.current) return;
    if (isApplyingRemoteRef.current) {
      isApplyingRemoteRef.current = false;
      return;
    }
    const hasNonEmpty = threads.some((t) => t.messages.length > 0);
    if (!hasNonEmpty) return;

    const timer = window.setTimeout(async () => {
      setCloudStatus('syncing');
      const res = await saveCloudUserData(user.id, { threads, customization, memories });
      if (res.ok) {
        if (res.updatedAt) lastRemoteUpdateRef.current = res.updatedAt;
        setCloudStatus('synced');
        setCloudError(null);
      } else if (res.error) {
        setCloudStatus('error');
        setCloudError(res.error);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [threads, customization, memories, user?.id, user?.email, firebaseEnabled]);

  useEffect(() => {
    if (!firebaseEnabled) return;
    return subscribeFirebaseAuth((fbUser) => {
      if (fbUser) {
        setUser(fbUser);
        onAdminSessionChange(isAuthorizedAdminEmail(fbUser.email) ? fbUser.email : null);
      } else {
        cloudHydratedRef.current = false;
        lastRemoteUpdateRef.current = 0;
        setUser(null);
        onAdminSessionChange(null);
      }
    });
  }, [firebaseEnabled, onAdminSessionChange]);

  // Real-time Firestore listener so PC <-> Phone stay 100% live-synced
  useEffect(() => {
    if (!firebaseEnabled || !user?.id) {
      cloudHydratedRef.current = false;
      return;
    }
    cloudHydratedRef.current = false;
    lastRemoteUpdateRef.current = 0;

    return subscribeCloudUserData(
      user.id,
      (cloud) => {
        const localThreads = threadsRef.current;
        const localNonEmpty = localThreads.filter((t) => t.messages.length > 0);

        if (cloud && typeof cloud.updatedAt === 'number') {
          if (cloud.updatedAt > lastRemoteUpdateRef.current) {
            lastRemoteUpdateRef.current = cloud.updatedAt;
            if (Array.isArray(cloud.threads) && cloud.threads.length > 0) {
              const cloudThreads = cloud.threads as ChatThread[];
              // Merge any local non-empty threads not yet in cloud so nothing is ever lost on first login
              const mergedMap = new Map<string, ChatThread>();
              for (const ct of cloudThreads) mergedMap.set(ct.id, ct);
              let hadLocalOnly = false;
              for (const lt of localNonEmpty) {
                const existing = mergedMap.get(lt.id);
                if (!existing || lt.messages.length > existing.messages.length) {
                  mergedMap.set(lt.id, lt);
                  hadLocalOnly = true;
                }
              }
              const mergedList = Array.from(mergedMap.values()).sort(
                (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
              );

              isApplyingRemoteRef.current = !hadLocalOnly;
              setThreads(mergedList);
              setActiveThreadId((prev) =>
                mergedList.some((t) => t.id === prev) ? prev : mergedList[0].id
              );
            }
            if (cloud.customization) {
              isApplyingRemoteRef.current = true;
              setCustomization(cloud.customization);
              saveRimAICustomization(cloud.customization, user.email);
            }
            if (Array.isArray(cloud.memories) && cloud.memories.length > 0) {
              isApplyingRemoteRef.current = true;
              setMemories(cloud.memories);
              saveMemories(cloud.memories);
            }
          }
          cloudHydratedRef.current = true;
          setCloudStatus('synced');
          setCloudError(null);
        } else {
          // Brand-new Firestore document: immediately push existing local chats if any!
          cloudHydratedRef.current = true;
          if (localNonEmpty.length > 0) {
            setCloudStatus('syncing');
            void saveCloudUserData(user.id, {
              threads: localThreads,
              customization: customizationRef.current,
              memories: memoriesRef.current,
            }).then((res) => {
              if (res.ok) {
                if (res.updatedAt) lastRemoteUpdateRef.current = res.updatedAt;
                setCloudStatus('synced');
                setCloudError(null);
              } else if (res.error) {
                setCloudStatus('error');
                setCloudError(res.error);
              }
            });
          } else {
            setCloudStatus('synced');
            setCloudError(null);
          }
        }
      },
      (errMsg) => {
        cloudHydratedRef.current = true;
        setCloudStatus('error');
        setCloudError(errMsg);
      }
    );
  }, [firebaseEnabled, user?.id, user?.email]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeThread?.messages.length, isSending]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 150)}px`;
    }
  }, [input]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSidebarCollapsed(false);
        setMobileSidebarOpen(true);
        window.setTimeout(() => historySearchRef.current?.focus(), 60);
      }
    };
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPwaPrompt(e as BeforeInstallPromptEvent);
    };
    const onDocPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (plusMenuRef.current && target && !plusMenuRef.current.contains(target)) {
        setPlusMenuOpen(false);
      }
      if (modelMenuRef.current && target && !modelMenuRef.current.contains(target)) {
        setModelMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    document.addEventListener('mousedown', onDocPointerDown);

    // Keep mobile page & header pinned when virtual keyboard opens; lift only the chat composer
    const vv = window.visualViewport;
    const syncViewportForKeyboard = () => {
      if (!vv) return;
      if (window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
      const lift = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setKeyboardLiftPx(lift > 40 ? lift : 0);
    };
    vv?.addEventListener('resize', syncViewportForKeyboard);
    vv?.addEventListener('scroll', syncViewportForKeyboard);

    return () => {
      window.removeEventListener('keydown', onGlobalKey);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      document.removeEventListener('mousedown', onDocPointerDown);
      vv?.removeEventListener('resize', syncViewportForKeyboard);
      vv?.removeEventListener('scroll', syncViewportForKeyboard);
    };
  }, []);

  useEffect(() => {
    return () => {
      try {
        stopNaturalSpeech();
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  const filteredGroups = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    const matched = q
      ? threads.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.messages.some((m) => m.content.toLowerCase().includes(q))
        )
      : threads;
    return groupThreadsByDate(matched);
  }, [threads, historyQuery]);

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
      const result = firebaseEnabled
        ? authTab === 'register'
          ? await firebaseRegister(nameDraft, emailDraft, passwordDraft)
          : await firebaseLogin(emailDraft, passwordDraft)
        : authTab === 'register'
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

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const result = await firebaseGoogleLogin();
      if (!result.ok) {
        setAuthError(result.error);
        return;
      }
      switchUserContext(result.user);
      setActiveModal('none');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (firebaseEnabled) {
      await firebaseLogout();
    }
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

  const handleTogglePin = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setThreads((prev) =>
      prev.map((t) => (t.id === id ? { ...t, pinned: !t.pinned } : t))
    );
  };

  const handleStartRename = (thread: ChatThread, e: React.MouseEvent) => {
    e.stopPropagation();
    setRenamingId(thread.id);
    setRenameDraft(thread.title);
  };

  const handleCommitRename = (id: string) => {
    const clean = renameDraft.trim();
    if (clean) {
      setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, title: clean.slice(0, 50) } : t)));
    }
    setRenamingId(null);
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

  const handleExportThread = () => {
    if (!activeThread || activeThread.messages.length === 0) return;
    const lines = [
      `# ${activeThread.title}`,
      '',
      ...activeThread.messages.map(
        (m) => `### ${m.role === 'user' ? user?.name || 'Kullanıcı' : 'RimAI'} (${m.timestamp})\n${m.content}\n`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rimai-${activeThread.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-').slice(0, 28) || 'sohbet'}.md`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyMessage = (msg: ChatMessage) => {
    navigator.clipboard?.writeText(msg.content).catch(() => {});
    setCopiedMsgId(msg.id);
    window.setTimeout(() => setCopiedMsgId(null), 1500);
  };

  const handleSpeakMessage = (msg: ChatMessage) => {
    if (typeof window === 'undefined') return;
    if (speakingMsgId === msg.id) {
      stopNaturalSpeech();
      setSpeakingMsgId(null);
      return;
    }
    setSpeakingMsgId(msg.id);
    void speakNaturalTurkish(msg.content, {
      onEnd: () => setSpeakingMsgId(null),
      onError: () => setSpeakingMsgId(null),
    });
  };

  const startLiveListening = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg('Tarayıcın sesli konuşmayı desteklemiyor.');
      setLiveVoiceMode(false);
      return;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    const rec = new Ctor();
    rec.lang = 'tr-TR';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const spoken = e.results?.[0]?.[0]?.transcript?.trim();
      setIsListening(false);
      if (spoken) {
        if (liveVoiceRef.current) {
          handleSend(spoken);
        } else {
          setInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
        }
      }
    };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleToggleLiveVoice = () => {
    if (liveVoiceMode) {
      setLiveVoiceMode(false);
      liveVoiceRef.current = false;
      recognitionRef.current?.stop();
      stopNaturalSpeech();
      setIsListening(false);
    } else {
      setLiveVoiceMode(true);
      liveVoiceRef.current = true;
      startLiveListening();
    }
  };

  const handleToggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    startLiveListening();
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsSending(false);
  };

  const handleCaptureScreen = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorMsg('Bu cihazda ekran yakalama desteklenmiyor; ekran görüntüsü için 📎 butonunu kullanabilirsin.');
      return;
    }
    setErrorMsg(null);
    setIsParsingFile(true);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 1, max: 5 } },
        audio: false,
      });
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => setTimeout(r, 150));

      const maxDim = 1024;
      let width = video.videoWidth || 1280;
      let height = video.videoHeight || 720;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0, width, height);
      stream.getTracks().forEach((t) => t.stop());

      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      setAttachment({
        name: 'ekran-goruntusu.jpg',
        type: 'image',
        sizeLabel: `${width}×${height}`,
        imageDataUrl: dataUrl,
        summaryInfo: `Canlı ekran yakalandı (${width}×${height})`,
      });
      setImageGenMode(false);
    } catch {
      // User cancelled screen picker
    } finally {
      setIsParsingFile(false);
    }
  };

  useEffect(() => {
    if (!plusMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [plusMenuOpen]);

  const attachFileObject = async (file: File) => {
    setErrorMsg(null);
    setIsParsingFile(true);
    try {
      const parsed = await parseChatAttachment(file);
      setAttachment(parsed);
      setImageGenMode(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Dosya okunamadı.');
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await attachFileObject(file);
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const files = e.clipboardData?.files;
    if (files && files.length > 0) {
      e.preventDefault();
      await attachFileObject(files[0]);
      return;
    }
    const items = e.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            await attachFileObject(file);
            return;
          }
        }
      }
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      await attachFileObject(file);
    }
  };

  const runModelRequest = async (
    targetThreadId: string,
    historyBefore: ChatMessage[],
    userPrompt: string,
    imageDataUrl?: string,
    forceWebSearch = false
  ) => {
    let updatedMemories = memories;
    if (customization.memoryEnabled) {
      const autoMem = extractAutoMemory(userPrompt);
      if (autoMem && !memories.includes(autoMem)) {
        updatedMemories = [autoMem, ...memories].slice(0, 40);
        setMemories(updatedMemories);
        saveMemories(updatedMemories);
      }
    }

    const customizationPrompt = buildCustomizationPrompt(customization, user?.name);

    // Lightweight Notebook RAG: attach up to 3 relevant personal notes from RimAI Not Defteri
    const queryWords = userPrompt
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    const relevantNotes =
      notes.length > 0
        ? notes
            .map((n) => {
              const hay = `${n.title} ${n.content}`.toLowerCase();
              const hits = queryWords.reduce((acc, w) => (hay.includes(w) ? acc + 1 : acc), 0);
              return { note: n, hits };
            })
            .filter((x) => x.hits > 0 || /notlarım|not defter/i.test(userPrompt))
            .sort((a, b) => b.hits - a.hits)
            .slice(0, 3)
            .map((x) => `- ${x.note.title}: ${x.note.content.slice(0, 260)}`)
        : [];
    const notesBlock =
      relevantNotes.length > 0
        ? `\n\n[KULLANICININ NOT DEFTERİNDEN İLGİLİ NOTLAR]\n${relevantNotes.join('\n')}`
        : '';

    const effectiveConfig: CustomAIConfig = {
      ...config,
      systemPrompt: `${config.systemPrompt}\n${customizationPrompt}${notesBlock}`.trim(),
    };

    const replyId = `a-${Date.now()}`;
    const replyTimestamp = new Date().toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    let usedWeb = false;

    // Insert empty assistant bubble immediately for smooth word-by-word streaming
    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetThreadId
          ? {
              ...t,
              updatedAt: Date.now(),
              messages: [
                ...t.messages,
                { id: replyId, role: 'assistant', content: '', timestamp: replyTimestamp },
              ],
            }
          : t
      )
    );

    const controller = new AbortController();
    abortRef.current = controller;
    setIsSending(true);
    try {
      const rawReply = await streamFromCustomAI(effectiveConfig, historyBefore, userPrompt, {
        memories: customization.memoryEnabled ? updatedMemories : [],
        imageDataUrl,
        webSearch: forceWebSearch,
        powerMode: customization.powerMode,
        signal: controller.signal,
        onMeta: (meta) => {
          if (meta.usedWebSearch) usedWeb = true;
        },
        onChunk: (partial) => {
          const { cleanText } = parseAIActions(partial);
          setThreads((prev) =>
            prev.map((t) =>
              t.id === targetThreadId
                ? {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === replyId
                        ? { ...m, content: cleanText || partial, usedWebSearch: usedWeb }
                        : m
                    ),
                  }
                : t
            )
          );
        },
      });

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

      const finalContent = cleanText || rawReply || 'Yanıt tamamlandı.';
      setThreads((prev) =>
        prev.map((t) =>
          t.id === targetThreadId
            ? {
                ...t,
                updatedAt: Date.now(),
                messages: t.messages.map((m) =>
                  m.id === replyId ? { ...m, content: finalContent, usedWebSearch: usedWeb } : m
                ),
              }
            : t
        )
      );

      // In Live Voice Mode, speak the answer aloud with natural Turkish voice and resume listening
      if (liveVoiceRef.current) {
        void speakNaturalTurkish(finalContent, {
          onEnd: () => {
            if (liveVoiceRef.current) startLiveListening();
          },
          onError: () => {
            if (liveVoiceRef.current) startLiveListening();
          },
        });
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      // Remove empty placeholder bubble on error
      setThreads((prev) =>
        prev.map((t) =>
          t.id === targetThreadId
            ? { ...t, messages: t.messages.filter((m) => m.id !== replyId || m.content.trim()) }
            : t
        )
      );
      setErrorMsg(err instanceof Error ? err.message : 'RimAI sunucusuna ulaşılamadı.');
    } finally {
      abortRef.current = null;
      setIsSending(false);
    }
  };

  const handleSend = async (customText?: string) => {
    const rawText = (customText ?? input).trim();
    const currentAttachment = customText ? null : attachment;
    if ((!rawText && !currentAttachment) || isSending) return;

    const displayPrompt =
      rawText ||
      (currentAttachment?.type === 'image'
        ? 'Görseldeki içeriği/soruyu anla ve doğrudan net şekilde yanıtla.'
        : currentAttachment?.type === 'video'
          ? 'Bu videonun 4 ana karesini incele ve videoda neler olduğunu özetle.'
          : `Bu ${currentAttachment?.name} dosyasını kısaca özetle ve önemli noktaları çıkar.`);

    setInput('');
    setAttachment(null);
    setErrorMsg(null);

    const now = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: displayPrompt,
      timestamp: now,
      attachmentName: currentAttachment?.name,
      attachmentType: currentAttachment?.type,
      attachmentPreviewUrl: currentAttachment?.imageDataUrl,
    };

    const targetId = activeThread.id;
    const historySnapshot = activeThread.messages;

    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== targetId) return t;
        const title =
          t.messages.length === 0
            ? displayPrompt.slice(0, 38) + (displayPrompt.length > 38 ? '…' : '')
            : t.title;
        return {
          ...t,
          title,
          updatedAt: Date.now(),
          messages: [...t.messages, userMsg],
        };
      })
    );

    const guard = checkInputGuardrail(displayPrompt);
    if (!guard.allowed && guard.safeReply) {
      const blockedMsg: ChatMessage = {
        id: `g-${Date.now()}`,
        role: 'assistant',
        content: guard.safeReply,
        timestamp: now,
        guardBlocked: true,
      };
      setThreads((prev) =>
        prev.map((t) =>
          t.id === targetId
            ? { ...t, updatedAt: Date.now(), messages: [...t.messages, blockedMsg] }
            : t
        )
      );
      return;
    }

    // Image Generation Mode (either 🎨 toggle active OR explicit "görsel üret / resim çiz" prefix)
    const explicitImgMatch = displayPrompt.match(/^(?:görsel\s+üret|resim\s+çiz|görsel\s+oluştur|resim\s+üret)\s*[:,-]?\s*(.+)$/i);
    if (imageGenMode || explicitImgMatch) {
      const imageDescription = explicitImgMatch ? explicitImgMatch[1].trim() : displayPrompt;
      setImageGenMode(false);
      setIsSending(true);
      try {
        let generatedUrl = '';
        let imageError = '';
        // Primary: Server-side fast FLUX.1-schnell (Cloudflare / HF / Gemini) via /api/image
        try {
          const imgRes = await fetch('/api/image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: imageDescription }),
          });
          const imgData = (await imgRes.json().catch(() => ({}))) as {
            imageDataUrl?: string;
            error?: string;
          };
          if (imgRes.ok && imgData.imageDataUrl) {
            generatedUrl = imgData.imageDataUrl;
          } else if (imgData.error) {
            imageError = imgData.error;
          }
        } catch {
          imageError = 'Görsel servisine ulaşılamadı.';
        }

        // Only fall back to Pollinations if /api/image returned no key error (offline/local dev)
        if (!generatedUrl && !imageError) {
          generatedUrl = buildGeneratedImageUrl(imageDescription);
        }

        if (!generatedUrl) {
          setErrorMsg(
            imageError ||
              'Görsel üretilemedi. Vercel ortam değişkenlerine CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN veya HF_TOKEN ekle.'
          );
          return;
        }

        const imgMsg: ChatMessage = {
          id: `img-${Date.now()}`,
          role: 'assistant',
          content: `**Görsel oluşturuldu:** ${imageDescription}`,
          timestamp: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
          generatedImageUrl: generatedUrl,
        };
        setThreads((prev) =>
          prev.map((t) =>
            t.id === targetId
              ? { ...t, updatedAt: Date.now(), messages: [...t.messages, imgMsg] }
              : t
          )
        );
      } finally {
        setIsSending(false);
      }
      return;
    }

    // Build prompt with extracted PDF/ZIP/Text context if attached
    const basePrompt = currentAttachment?.extractedText
      ? `${displayPrompt}\n\n[Eklenen Dosya: ${currentAttachment.name} (${currentAttachment.summaryInfo})]\n${currentAttachment.extractedText}`
      : displayPrompt;
    const modelPrompt =
      workMode === 'research'
        ? `[DERİN ARAŞTIRMA MODU: Konuyu güncel kaynaklarla çok yönlü analiz et; Kısa Özet, Temel Bulgular, Detaylı İnceleme ve Sonuç başlıklarıyla kapsamlı, net ve güvenilir bir rapor halinde sun.]\n${basePrompt}`
        : basePrompt;

    const useWeb = webSearchMode || workMode === 'research';
    setWebSearchMode(false);
    await runModelRequest(targetId, historySnapshot, modelPrompt, currentAttachment?.imageDataUrl, useWeb);
  };

  const handleRegenerate = async (assistantMsgId: string) => {
    if (isSending) return;
    const idx = activeThread.messages.findIndex((m) => m.id === assistantMsgId);
    if (idx <= 0) return;

    // Find the preceding user message
    let userIdx = idx - 1;
    while (userIdx >= 0 && activeThread.messages[userIdx].role !== 'user') {
      userIdx -= 1;
    }
    if (userIdx < 0) return;

    const targetUserMsg = activeThread.messages[userIdx];
    const keptMessages = activeThread.messages.slice(0, userIdx + 1);
    const historyBefore = activeThread.messages.slice(0, userIdx);

    setErrorMsg(null);
    setThreads((prev) =>
      prev.map((t) => (t.id === activeThread.id ? { ...t, messages: keptMessages } : t))
    );

    await runModelRequest(activeThread.id, historyBefore, targetUserMsg.content);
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

  const activeRimModel =
    RIM_MODELS.find((m) => m.id === customization.powerMode) ?? RIM_MODELS[1];

  const generatedImages = useMemo(() => {
    const list: Array<{ id: string; url: string; prompt: string; timestamp: string }> = [];
    for (const t of threads) {
      for (const m of t.messages) {
        if (m.generatedImageUrl) {
          list.push({
            id: m.id,
            url: m.generatedImageUrl,
            prompt: m.content.replace(/^\*\*Görsel oluşturuldu:\*\*\s*/i, ''),
            timestamp: m.timestamp,
          });
        }
      }
    }
    return list;
  }, [threads]);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const title = noteTitleDraft.trim() || 'Başlıksız Not';
    const content = noteBodyDraft.trim();
    if (!content) return;
    const next: RimNote[] = [
      { id: `note-${Date.now()}`, title, content, updatedAt: Date.now() },
      ...notes,
    ];
    setNotes(next);
    saveNotes(next, user?.email);
    setNoteTitleDraft('');
    setNoteBodyDraft('');
  };

  const handleDeleteNote = (id: string) => {
    const next = notes.filter((n) => n.id !== id);
    setNotes(next);
    saveNotes(next, user?.email);
  };

  const handleInstallPwaClick = async () => {
    if (deferredPwaPrompt) {
      try {
        await deferredPwaPrompt.prompt();
        const choice = await deferredPwaPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          setDeferredPwaPrompt(null);
          return;
        }
      } catch {
        // fall through to manual guide modal
      }
    }
    setActiveModal('pwa');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-gradient-to-r from-[#050a15]/78 via-[#050a15]/68 to-[#050a15]/48 backdrop-blur-2xl shadow-[12px_0_36px_rgba(2,6,18,0.45)] text-white">
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5">
        <div className="flex items-center gap-2">
          <RimAILogo className="h-7 w-7 drop-shadow-[0_0_12px_rgba(56,189,248,0.5)]" />
          <span className="text-[16px] font-bold tracking-[-0.02em] text-white">
            Rim
            <span className="bg-gradient-to-r from-sky-300 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
              AI
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSidebarCollapsed(true)}
          title="Kenar çubuğunu daralt"
          aria-label="Kenar çubuğunu daralt"
          className="hidden md:flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.07] hover:text-white transition-colors"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(false)}
          className="md:hidden flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-sky-100"
          aria-label="Menüyü kapat"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Gemini-Grade Sleek Navigation Menu */}
      <nav className="px-2.5 pb-2.5 flex flex-col gap-0.5">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex w-full items-center gap-2.5 rounded-xl bg-white/[0.06] px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-white/[0.11]"
        >
          <SquarePen className="h-4 w-4 text-sky-300 shrink-0" />
          <span>Yeni sohbet</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveModal('notes');
            setMobileSidebarOpen(false);
          }}
          className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <span className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-slate-400 shrink-0" />
            <span>Not defteri</span>
          </span>
          {notes.length > 0 && (
            <span className="rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
              {notes.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveModal('gallery');
            setMobileSidebarOpen(false);
          }}
          className="flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <span className="flex items-center gap-2.5">
            <ImageIcon className="h-4 w-4 text-slate-400 shrink-0" />
            <span>Görseller</span>
          </span>
          {generatedImages.length > 0 && (
            <span className="rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
              {generatedImages.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setWorkMode((prev) => (prev === 'research' ? 'chat' : 'research'));
            setMobileSidebarOpen(false);
          }}
          className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
            workMode === 'research'
              ? 'bg-blue-500/20 text-sky-200'
              : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Radar className={`h-4 w-4 shrink-0 ${workMode === 'research' ? 'text-sky-300' : 'text-slate-400'}`} />
            <span>Derin araştırma</span>
          </span>
          {workMode === 'research' && (
            <span className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(56,189,248,0.9)]" />
          )}
        </button>
      </nav>

      {/* Distinct Framed History Container Box (soft seamless borders) */}
      <div className="mx-2.5 mb-2 flex-1 min-h-0 flex flex-col overflow-hidden rounded-2xl border border-white/[0.06] bg-[#040915]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        <div className="shrink-0 px-2.5 pt-2.5 pb-2 flex flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold tracking-wide text-sky-100/85">
              Sohbet Geçmişi
            </span>
            <span className="rounded-full bg-sky-400/15 border border-sky-300/25 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
              {threads.length}
            </span>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sky-200/45" />
            <input
              ref={historySearchRef}
              type="search"
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder="Geçmişte ara... (Ctrl+K)"
              className="w-full rounded-xl border border-white/10 bg-white/[0.05] pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-sky-200/40 focus:border-sky-300/45 focus:outline-none"
            />
          </div>
        </div>

        {/* Grouped History List */}
        <div className="no-scrollbar flex-1 overflow-y-auto px-2 py-2 flex flex-col gap-3">
        {filteredGroups.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-white/40">
            Aramaya uygun sohbet bulunamadı.
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-sky-200/45">
                {group.label}
              </div>
              {group.items.map((thread) => {
                const isActive = thread.id === activeThread?.id;
                const isRenaming = renamingId === thread.id;
                return (
                  <div
                    key={thread.id}
                    onClick={() => {
                      if (!isRenaming) {
                        setActiveThreadId(thread.id);
                        setMobileSidebarOpen(false);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !isRenaming) {
                        setActiveThreadId(thread.id);
                        setMobileSidebarOpen(false);
                      }
                    }}
                    className={`group flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-xs transition-all cursor-pointer ${
                      isActive
                        ? 'bg-sky-400/18 text-white border border-sky-300/30 font-semibold'
                        : 'text-white/75 hover:bg-white/[0.06] hover:text-white border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {thread.pinned ? (
                        <Pin className="h-3 w-3 shrink-0 text-cyan-300" />
                      ) : (
                        <MessageSquare className="h-3.5 w-3.5 shrink-0 text-sky-300/55" />
                      )}
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => handleCommitRename(thread.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleCommitRename(thread.id);
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="w-full rounded bg-white/10 px-1.5 py-0.5 text-xs text-white focus:outline-none"
                        />
                      ) : (
                        <span className="truncate">{thread.title}</span>
                      )}
                    </div>

                    {!isRenaming && (
                      <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleTogglePin(thread.id, e)}
                          title={thread.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
                          className={`flex h-6 w-6 items-center justify-center rounded-lg hover:bg-white/10 ${
                            thread.pinned ? 'text-cyan-300' : 'text-white/55 hover:text-cyan-300'
                          }`}
                        >
                          <Pin className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleStartRename(thread, e)}
                          title="Yeniden adlandır"
                          className="flex h-6 w-6 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-sky-200"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteThread(thread.id, e)}
                          title="Sohbeti sil"
                          className="flex h-6 w-6 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
        </div>
      </div>

      {/* Gemini-Style Compact Single-Row Profile & Settings Footer */}
      <div className="px-2.5 py-2.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setAuthError(null);
            setActiveModal('profile');
            setMobileSidebarOpen(false);
          }}
          className="flex flex-1 min-w-0 items-center gap-2.5 rounded-xl px-2 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/[0.07]"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-400/40 to-blue-600/50 border border-sky-300/40 text-[11px] font-bold text-white">
            {user ? user.name.slice(0, 1).toUpperCase() : <User className="h-3.5 w-3.5 text-sky-200" />}
          </div>
          <div className="min-w-0 text-left">
            <div className="truncate text-[12px] font-semibold text-white leading-tight">
              {user ? user.name : 'Giriş Yap'}
            </div>
            <div className="truncate text-[10px] text-slate-400 leading-tight mt-0.5">
              {user ? activeRimModel.name : 'Hesabını eşitle'}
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
          title="RimAI Ayarları"
          aria-label="RimAI Ayarları"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 flex h-dvh w-screen overflow-hidden bg-[#030712] text-white">
      <AmbientStarfield />

      {/* Desktop Collapsible Left Sidebar (Spring Animated Width) */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarCollapsed ? 68 : 280 }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="hidden md:block shrink-0 z-20 overflow-hidden"
      >
        {sidebarCollapsed ? (
          <div className="flex h-full flex-col items-center justify-between bg-[#050a15]/45 backdrop-blur-xl py-4">
            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                title="Menüyü genişlet"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-300/25 bg-sky-400/10 text-sky-200 hover:bg-sky-400/20"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleNewChat}
                title="Yeni Sohbet"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/35 bg-blue-500/20 text-cyan-300 hover:bg-blue-500/30"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSidebarCollapsed(false);
                  window.setTimeout(() => historySearchRef.current?.focus(), 80);
                }}
                title="Geçmişte Ara (Ctrl+K)"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-sky-200/75 hover:bg-white/10"
              >
                <Search className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveModal('profile')}
                title={user ? user.name : 'Profil'}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-sky-300/40 bg-sky-400/20 text-xs font-bold text-white"
              >
                {user ? user.name.slice(0, 1).toUpperCase() : <User className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('settings')}
                title="RimAI Ayarları"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-sky-200 hover:bg-white/15"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          sidebarContent
        )}
      </motion.aside>

      <AnimatePresence>
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-40 flex md:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: -290 }}
              animate={{ x: 0 }}
              exit={{ x: -290 }}
              transition={{ type: 'spring', stiffness: 340, damping: 32 }}
              className="relative z-50 w-[280px] max-w-[84vw] h-full shadow-2xl"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Gemini-Style Chat Area */}
      <div className="relative z-10 flex flex-1 flex-col min-w-0 h-full">
        <header className="flex h-14 shrink-0 items-center justify-between px-4 md:px-6 bg-gradient-to-b from-[#020612]/55 to-transparent">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="md:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-300/25 bg-sky-400/10 text-white"
              aria-label="Geçmiş menüsünü aç"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="md:hidden text-[16px] font-bold tracking-[-0.02em] shrink-0">
              Rim<span className="text-sky-300">AI</span>
            </span>
            {sidebarCollapsed && (
              <span className="hidden md:inline-block text-[16px] font-bold tracking-[-0.02em] shrink-0">
                Rim<span className="text-sky-300">AI</span>
              </span>
            )}
            {activeThread.messages.length > 0 && (
              <span className="hidden sm:inline-block truncate text-xs font-medium text-sky-100/70">
                {activeThread.title}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* Desktop: Sleek Luminous Glass Extension Install Button */}
            <button
              type="button"
              onClick={() => setActiveModal('extension')}
              title="RimAI Chrome / Edge / Brave eklentisini ekle"
              className="group relative hidden md:inline-flex items-center gap-2 overflow-hidden rounded-full border border-sky-300/35 bg-gradient-to-r from-sky-500/20 via-blue-500/22 to-indigo-500/20 px-3.5 py-1.5 text-[11.5px] font-semibold tracking-[-0.01em] text-sky-50 shadow-[inset_0_1px_0_rgba(224,242,254,0.34),0_4px_18px_rgba(37,99,235,0.26)] backdrop-blur-md transition-all duration-200 hover:-translate-y-[1px] hover:border-sky-300/60 hover:from-sky-400/30 hover:via-blue-500/32 hover:to-indigo-500/28 hover:shadow-[inset_0_1px_0_rgba(224,242,254,0.5),0_6px_24px_rgba(56,189,248,0.36)] active:translate-y-0"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-400/20 text-sky-200 transition-colors group-hover:bg-sky-300/30 group-hover:text-white">
                <Puzzle className="h-3 w-3" />
              </span>
              <span>Eklentiyi Ekle</span>
            </button>

            {/* Mobile: Sleek Luminous Glass PWA Install Button */}
            <button
              type="button"
              onClick={handleInstallPwaClick}
              title="RimAI uygulamasını ana ekrana kur (PWA)"
              className="group relative inline-flex md:hidden items-center gap-1.5 overflow-hidden rounded-full border border-sky-300/35 bg-gradient-to-r from-sky-500/22 via-blue-500/24 to-indigo-500/20 pl-2 pr-3 py-1 text-[11px] font-semibold tracking-[-0.01em] text-sky-50 shadow-[inset_0_1px_0_rgba(224,242,254,0.34),0_4px_16px_rgba(37,99,235,0.28)] backdrop-blur-md transition-all active:scale-95"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sky-400/20 text-sky-200">
                <Smartphone className="h-3 w-3" />
              </span>
              <span>Uygulamayı Kur</span>
            </button>

            {/* Icon-only Live Voice Button */}
            <button
              type="button"
              onClick={handleToggleLiveVoice}
              title={liveVoiceMode ? 'Canlı sesli sohbeti kapat' : 'Canlı Sesli Sohbet'}
              aria-label="Canlı Sesli Sohbet"
              className={`flex h-9 w-9 items-center justify-center rounded-full border transition-all ${
                liveVoiceMode
                  ? 'border-emerald-300/65 bg-emerald-500/25 text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.45)] animate-pulse'
                  : 'border-white/14 bg-white/[0.06] text-sky-100/85 hover:bg-sky-400/18 hover:border-cyan-300/40 hover:text-white'
              }`}
            >
              <Headphones className="h-4 w-4" />
            </button>

            {activeThread.messages.length > 0 && (
              <button
                type="button"
                onClick={handleExportThread}
                title="Sohbeti Markdown (.md) olarak indir"
                aria-label="Sohbeti dışa aktar"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.05] text-sky-100/80 hover:bg-white/12 hover:text-white transition-all"
              >
                <Download className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>

        <div
          className={`flex-1 flex flex-col min-h-0 ${
            activeThread.messages.length === 0 ? 'justify-center pb-10 md:pb-20' : ''
          }`}
        >
          {activeThread.messages.length === 0 ? (
            <div className="px-4 pb-6 md:pb-7 flex flex-col items-center justify-center text-center gap-4 animate-msg-enter">
              <div className="relative">
                <div className="absolute -inset-4 rounded-full bg-blue-500/30 blur-2xl" />
                <RimAILogo className="relative h-16 w-16 drop-shadow-[0_0_26px_rgba(56,189,248,0.65)]" />
              </div>
              <div>
                <h1 className="text-2xl md:text-4xl font-extrabold tracking-[-0.03em] text-white">
                  {getTurkishGreeting(user?.name)}, ben{' '}
                  <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-500 bg-clip-text text-transparent">
                    RimAI
                  </span>
                </h1>
                <p className="mt-2 text-sm text-sky-100/60">
                  Nasıl yardımcı olayım?
                </p>
              </div>
            </div>
          ) : (
            <div
              ref={chatScrollRef}
              className="no-scrollbar [overflow-anchor:none] flex-1 overflow-y-auto px-4 pr-7 py-6"
            >
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
                {activeThread.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`animate-msg-enter flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'assistant' && (
                      <RimAILogo className="h-8 w-8 shrink-0 mt-0.5 drop-shadow-[0_0_10px_rgba(56,189,248,0.4)]" />
                    )}
                    <div className={`max-w-[86%] flex flex-col gap-1.5 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`w-full rounded-2xl px-4 py-3 ${
                          msg.role === 'user'
                            ? 'bg-gradient-to-br from-blue-500/45 to-cyan-600/45 border border-sky-300/45 text-white text-sm leading-relaxed whitespace-pre-wrap shadow-[0_6px_24px_rgba(37,99,235,0.22)]'
                            : 'bg-slate-900/45 border border-sky-300/22 text-white/95'
                        }`}
                      >
                        {msg.attachmentPreviewUrl && (
                          <img
                            src={msg.attachmentPreviewUrl}
                            alt={msg.attachmentName || 'Eklenen görsel'}
                            className="mb-2 max-h-56 rounded-xl border border-white/15 object-contain"
                          />
                        )}
                        {msg.attachmentName && !msg.attachmentPreviewUrl && (
                          <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-black/25 px-2.5 py-1 text-[11px] font-medium text-sky-100">
                            {msg.attachmentType === 'zip' ? (
                              <FileArchive className="h-3.5 w-3.5 text-amber-300" />
                            ) : (
                              <FileText className="h-3.5 w-3.5 text-cyan-300" />
                            )}
                            <span>{msg.attachmentName}</span>
                          </div>
                        )}
                        {msg.usedWebSearch && (
                          <div className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-emerald-300/35 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                            <Globe className="h-3 w-3" />
                            <span>Canlı İnternet</span>
                          </div>
                        )}
                        {msg.role === 'assistant' ? (
                          msg.content ? (
                            <div>
                              <ChatMessageRenderer content={msg.content} />
                              {isSending &&
                                msg.id === activeThread.messages[activeThread.messages.length - 1]?.id && (
                                  <span
                                    aria-hidden="true"
                                    className="animate-typing-cursor inline-block ml-1 h-4 w-1.5 rounded-sm bg-cyan-300 align-middle"
                                  />
                                )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs text-sky-200/80">
                              <span>RimAI yazıyor</span>
                              <span className="animate-typing-cursor inline-block h-3.5 w-1.5 rounded-sm bg-cyan-300" />
                            </span>
                          )
                        ) : (
                          <div>{msg.content}</div>
                        )}
                        {msg.generatedImageUrl && (
                          <div className="mt-3 flex flex-col gap-2">
                            <img
                              src={msg.generatedImageUrl}
                              alt="RimAI tarafından üretilen görsel"
                              className="w-full max-w-md rounded-2xl border border-sky-300/30 bg-black/30 object-cover shadow-lg"
                            />
                            <a
                              href={msg.generatedImageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              download="rimai-gorsel.png"
                              className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-sky-300/35 bg-sky-400/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-400/30"
                            >
                              <Download className="h-3.5 w-3.5" />
                              Görseli Aç / İndir
                            </a>
                          </div>
                        )}
                        <div className="mt-1.5 text-[10px] text-sky-200/50 text-right">
                          {msg.timestamp}
                        </div>
                      </div>

                      {msg.role === 'assistant' && !msg.guardBlocked && Boolean(msg.content) && (
                        <div className="flex items-center gap-1 px-1">
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-sky-200/65 hover:bg-white/[0.08] hover:text-white transition-colors"
                          >
                            {copiedMsgId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-300" />
                                <span>Kopyalandı</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Kopyala</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRegenerate(msg.id)}
                            disabled={isSending}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-sky-200/65 hover:bg-white/[0.08] hover:text-white transition-colors disabled:opacity-40"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Yeniden Üret</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSpeakMessage(msg)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-sky-200/65 hover:bg-white/[0.08] hover:text-white transition-colors"
                          >
                            {speakingMsgId === msg.id ? (
                              <>
                                <VolumeX className="h-3 w-3 text-rose-300" />
                                <span>Sustur</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3 w-3" />
                                <span>Dinle</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {isSending && activeThread.messages[activeThread.messages.length - 1]?.role !== 'assistant' && (
                  <div className="flex items-center gap-3">
                    <RimAILogo className="h-8 w-8 shrink-0 animate-pulse" />
                    <div className="rounded-2xl border border-sky-300/25 bg-slate-900/40 px-4 py-3 text-xs text-sky-200/80">
                      RimAI hazırlıyor...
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
          )}

          {/* Smart Multi-line Input + Orbiting Beam + Floating Sparkles + Rim Model Picker */}
          <div
            style={keyboardLiftPx > 0 ? { paddingBottom: `${keyboardLiftPx + 14}px` } : undefined}
            className="shrink-0 px-2.5 sm:px-4 pb-4 md:pb-5 pt-1 transition-[padding] duration-200 ease-out"
          >
            <div className="mx-auto w-full max-w-3xl flex flex-col gap-2">
              {activeThread.messages.length === 0 && errorMsg && (
                <div className="rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-100">
                  {errorMsg}
                </div>
              )}
            {/* Active Attachment Preview Chip, Web Search, or Image Gen Banner */}
            {(attachment || isParsingFile || imageGenMode || webSearchMode) && (
              <div className="flex flex-wrap items-center gap-2 px-1">
                {webSearchMode && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/45 bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-100">
                    <Globe className="h-3.5 w-3.5" />
                    <span>Canlı İnternet Araması Aktif</span>
                    <button
                      type="button"
                      onClick={() => setWebSearchMode(false)}
                      className="ml-1 hover:text-white"
                      aria-label="Web aramasını kapat"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
                {isParsingFile && (
                  <div className="inline-flex items-center gap-2 rounded-2xl border border-sky-300/30 bg-slate-900/60 px-3 py-1.5 text-xs text-sky-100">
                    Dosya okunuyor...
                  </div>
                )}
                {attachment && (
                  <div className="inline-flex items-center gap-2 rounded-2xl border border-sky-300/35 bg-slate-900/75 px-3 py-1.5 text-xs text-white">
                    {attachment.imageDataUrl ? (
                      <img
                        src={attachment.imageDataUrl}
                        alt={attachment.name}
                        className="h-7 w-7 rounded-lg object-cover border border-white/20"
                      />
                    ) : attachment.type === 'zip' ? (
                      <FileArchive className="h-4 w-4 text-amber-300" />
                    ) : (
                      <FileText className="h-4 w-4 text-cyan-300" />
                    )}
                    <div className="min-w-0">
                      <div className="max-w-[200px] truncate font-semibold">{attachment.name}</div>
                      <div className="text-[10px] text-sky-200/65">{attachment.summaryInfo}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAttachment(null)}
                      className="ml-1 flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-white/75 hover:bg-white/20"
                      aria-label="Eki kaldır"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
                {imageGenMode && (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-fuchsia-300/45 bg-fuchsia-500/20 px-3 py-1 text-[11px] font-semibold text-fuchsia-100">
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>Görsel Üretme Modu Aktif</span>
                    <button
                      type="button"
                      onClick={() => setImageGenMode(false)}
                      className="ml-1 hover:text-white"
                      aria-label="Görsel modunu kapat"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="relative w-full">
              {/* Flowing multi-layer luminous wave aura */}
              <div
                aria-hidden="true"
                className={`rim-wave-aura pointer-events-none absolute -inset-2 rounded-[30px] blur-xl transition-opacity duration-500 ${
                  isSending ? 'opacity-95' : 'opacity-65'
                }`}
              />

              {/* Rotating conic energy beam tracing around the chat bubble perimeter */}
              <div
                aria-hidden="true"
                className={`rim-orbit-beam pointer-events-none absolute -inset-[1.5px] rounded-[26px] opacity-90 ${
                  isSending ? 'rim-orbit-beam-fast opacity-100' : ''
                }`}
              />

              {/* Floating animated 4-point sparkles & cosmic particles around the chat bubble */}
              <div aria-hidden="true" className="pointer-events-none absolute -inset-5 overflow-visible">
                <span
                  className="animate-sparkle-float absolute -top-1 left-[8%] text-[11px] text-cyan-200 drop-shadow-[0_0_8px_rgba(103,232,249,0.95)]"
                  style={{ '--spark-dur': '3.8s', '--spark-delay': '0s' } as React.CSSProperties}
                >
                  ✦
                </span>
                <span
                  className="animate-sparkle-float-alt absolute -top-2 right-[14%] text-[13px] text-white/95 drop-shadow-[0_0_10px_rgba(186,230,253,0.95)]"
                  style={{ '--spark-dur': '4.6s', '--spark-delay': '0.9s' } as React.CSSProperties}
                >
                  ✦
                </span>
                <span
                  className="animate-sparkle-float absolute top-1/2 -left-1.5 h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(56,189,248,0.95)]"
                  style={{ '--spark-dur': '3.4s', '--spark-delay': '0.4s' } as React.CSSProperties}
                />
                <span
                  className="animate-sparkle-float-alt absolute top-1/3 -right-1.5 h-2 w-2 rounded-full bg-sky-200 shadow-[0_0_12px_rgba(186,230,253,0.95)]"
                  style={{ '--spark-dur': '4.3s', '--spark-delay': '1.4s' } as React.CSSProperties}
                />
                <span
                  className="animate-sparkle-float absolute -bottom-1.5 left-[26%] text-[10px] text-sky-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.9)]"
                  style={{ '--spark-dur': '5.0s', '--spark-delay': '1.8s' } as React.CSSProperties}
                >
                  ✦
                </span>
                <span
                  className="animate-sparkle-float-alt absolute -bottom-1 right-[24%] h-1.5 w-1.5 rounded-full bg-white/90 shadow-[0_0_10px_rgba(255,255,255,0.9)]"
                  style={{ '--spark-dur': '3.9s', '--spark-delay': '0.7s' } as React.CSSProperties}
                />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
                className={`relative flex w-full items-center gap-2 rounded-[26px] sm:rounded-3xl border px-3.5 py-2.5 sm:px-3 sm:py-2 min-h-[58px] sm:min-h-0 shadow-[0_12px_40px_rgba(37,99,235,0.22),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all ${
                  isDragOver
                    ? 'border-cyan-300 bg-blue-950/75 shadow-[0_0_28px_rgba(56,189,248,0.45)]'
                    : 'border-sky-200/18 bg-[#070e1d]/94 focus-within:border-cyan-200/65'
                }`}
              >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*,.pdf,.zip,.txt,.md,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,.csv,.xml,.yaml,.yml,.sql,.java"
                onChange={handleFileSelect}
                className="hidden"
              />

              {/* Single Clean '+' Menu Button on Far Left */}
              <div ref={plusMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setPlusMenuOpen((prev) => !prev)}
                  title="Dosya/video ekle, internette ara, görsel üret veya ekranı göster"
                  aria-label="Ekleme menüsü"
                  aria-expanded={plusMenuOpen}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border transition-all ${
                    plusMenuOpen || imageGenMode || webSearchMode
                      ? 'border-cyan-300/60 bg-sky-400/25 text-white rotate-45'
                      : 'border-white/15 bg-white/[0.06] text-sky-200 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  <Plus className="h-4 w-4" />
                </button>

                <AnimatePresence>
                  {plusMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.94 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="absolute bottom-12 left-0 z-50 w-64 rounded-2xl border border-sky-300/30 bg-[#081124]/95 p-1.5 shadow-[0_16px_44px_rgba(0,0,0,0.65)] backdrop-blur-xl flex flex-col gap-1"
                    >
                    <button
                      type="button"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-white/90 hover:bg-sky-400/18 transition-colors"
                    >
                      <Paperclip className="h-4 w-4 text-cyan-300 shrink-0" />
                      <div>
                        <div className="font-semibold">Dosya, Görsel veya Video</div>
                        <div className="text-[10px] text-sky-200/55">Fotoğraf, MP4, PDF, ZIP, Kod</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        setWebSearchMode((prev) => !prev);
                      }}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-white/90 hover:bg-emerald-400/18 transition-colors"
                    >
                      <Globe className="h-4 w-4 text-emerald-300 shrink-0" />
                      <div>
                        <div className="font-semibold">
                          {webSearchMode ? 'İnternet Aramasını Kapat' : 'Canlı İnternette Ara'}
                        </div>
                        <div className="text-[10px] text-sky-200/55">Güncel haber, döviz, bilgi</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        setImageGenMode((prev) => !prev);
                        setAttachment(null);
                      }}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-white/90 hover:bg-fuchsia-400/18 transition-colors"
                    >
                      <ImagePlus className="h-4 w-4 text-fuchsia-300 shrink-0" />
                      <div>
                        <div className="font-semibold">
                          {imageGenMode ? 'Görsel Modunu Kapat' : 'Görsel Üret'}
                        </div>
                        <div className="text-[10px] text-sky-200/55">Yazıdan ücretsiz AI görsel</div>
                      </div>
                    </button>

                    {typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia) && (
                      <button
                        type="button"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          handleCaptureScreen();
                        }}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium text-white/90 hover:bg-sky-400/18 transition-colors"
                      >
                        <Monitor className="h-4 w-4 text-sky-300 shrink-0" />
                        <div>
                          <div className="font-semibold">Ekranı Yakala & Göster</div>
                          <div className="text-[10px] text-sky-200/55">Açık pencereyi RimAI'ye göster</div>
                        </div>
                      </button>
                    )}
                  </motion.div>
                )}
                </AnimatePresence>
              </div>

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPaste={handlePaste}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={
                  imageGenMode
                    ? 'Üretmek istediğin görseli tarif et...'
                    : "RimAI'ye sor..."
                }
                className="flex-1 resize-none bg-transparent py-1.5 text-[15px] sm:text-sm text-white placeholder:text-sky-200/45 focus:outline-none max-h-[150px]"
              />
              {/* RimAI Model Picker (Rim Spark / Rim Nova / Rim Apex) — Clean Text Only */}
              <div ref={modelMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setModelMenuOpen((prev) => !prev)}
                  title={`Aktif model: ${activeRimModel.name}`}
                  aria-expanded={modelMenuOpen}
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-sky-300/25 bg-sky-400/10 px-3 text-xs font-semibold text-sky-100 hover:bg-sky-400/20 hover:border-cyan-300/45 transition-all"
                >
                  <span className="hidden sm:inline">{activeRimModel.name}</span>
                  <span className="sm:hidden">{activeRimModel.shortName}</span>
                  <ChevronDown className={`h-3 w-3 text-sky-200/70 transition-transform ${modelMenuOpen ? 'rotate-180' : ''}`} />
                </button>

                <AnimatePresence>
                  {modelMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.94 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="absolute bottom-12 right-0 z-50 w-56 rounded-2xl border border-sky-300/30 bg-[#081124]/95 p-1.5 shadow-[0_16px_44px_rgba(0,0,0,0.7)] backdrop-blur-xl flex flex-col gap-1"
                    >
                      <div className="px-2.5 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-sky-200/50">
                        RimAI Model Seçimi
                      </div>
                      {RIM_MODELS.map((m) => {
                        const selected = customization.powerMode === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              updateCustomization({ powerMode: m.id });
                              setModelMenuOpen(false);
                            }}
                            className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-all ${
                              selected
                                ? 'bg-sky-400/22 border border-cyan-300/40 text-white'
                                : 'border border-transparent text-white/85 hover:bg-white/[0.07]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold leading-tight">{m.name}</div>
                              <div className="text-[10px] text-sky-200/60 truncate">{m.tagline}</div>
                            </div>
                            {selected && <Check className="h-3.5 w-3.5 text-cyan-300 shrink-0" />}
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {customization.micButtonEnabled && (
                <button
                  type="button"
                  onClick={handleToggleVoiceInput}
                  title={isListening ? 'Dinlemeyi durdur' : 'Sesle yaz (Türkçe)'}
                  aria-label="Sesle yaz"
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all ${
                    isListening
                      ? 'border-rose-300/60 bg-rose-500/30 text-rose-100 animate-pulse'
                      : 'border-white/12 bg-white/[0.06] text-sky-200/80 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </button>
              )}
              {isSending ? (
                <button
                  type="button"
                  onClick={handleStopStreaming}
                  title="Yanıtı durdur"
                  aria-label="Yanıtı durdur"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-rose-300/50 bg-rose-500/30 text-white hover:bg-rose-500/45 transition-all"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={(!input.trim() && !attachment) || isParsingFile}
                  aria-label="Gönder"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-cyan-400 to-blue-500 text-slate-950 shadow-[0_0_18px_rgba(56,189,248,0.5)] transition-all hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Send className="h-4 w-4" />
                </button>
              )}
            </form>
            </div>

            {/* Sleek Mode Switcher (Sohbet | Araştırma) */}
            {activeThread.messages.length === 0 && (
              <div className="mt-2.5 flex items-center justify-center">
                <div className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#070f20]/80 p-1 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => setWorkMode('chat')}
                    className={`rounded-full px-4 py-1 text-xs font-medium transition-all ${
                      workMode === 'chat'
                        ? 'bg-white/[0.12] text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Sohbet
                  </button>
                  <button
                    type="button"
                    onClick={() => setWorkMode('research')}
                    className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1 text-xs font-medium transition-all ${
                      workMode === 'research'
                        ? 'bg-blue-500/28 text-sky-100 shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Radar className="h-3 w-3 text-sky-300" />
                    <span>Araştırma</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        </div>
      </div>

      {/* LIVE VOICE ORB OVERLAY */}
      <AnimatePresence>
        {liveVoiceMode && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#030712]/92 backdrop-blur-2xl p-6"
          >
            <motion.div
              initial={{ scale: 0.9, y: 16 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 12 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              className="flex flex-col items-center gap-8 text-center"
            >
            <div className="relative flex h-44 w-44 items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-cyan-400 via-blue-500 to-cyan-600 opacity-30 blur-2xl animate-pulse" />
              <div className="animate-orb-breathe relative flex h-36 w-36 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400/40 via-blue-500/45 to-blue-700/60 border border-cyan-200/50">
                <RimAILogo className="h-16 w-16 drop-shadow-[0_0_24px_rgba(103,232,249,0.85)]" />
              </div>
            </div>

            <div>
              <div className="text-xl font-bold text-white">
                {isListening
                  ? 'Dinliyorum...'
                  : isSending
                    ? 'RimAI düşünüyor...'
                    : 'RimAI Canlı Ses'}
              </div>
              <p className="mt-1.5 text-xs text-sky-200/65">
                Doğal şekilde konuş — RimAI sesli yanıtlayıp seni tekrar dinleyecek.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={startLiveListening}
                className="inline-flex items-center gap-2 rounded-full border border-cyan-300/45 bg-sky-400/20 px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-400/30"
              >
                <Mic className="h-4 w-4 text-cyan-300" />
                Tekrar Dinle
              </button>
              <button
                type="button"
                onClick={handleToggleLiveVoice}
                className="inline-flex items-center gap-2 rounded-full border border-rose-300/45 bg-rose-500/25 px-5 py-2.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/35"
              >
                <X className="h-4 w-4" />
                Canlı Sesi Kapat
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* REAL AUTH PROFILE PANEL — Gemini-Style Left-Anchored Floating Popover */}
      <AnimatePresence>
        {activeModal === 'profile' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setActiveModal('none')}
            className="fixed inset-0 z-50 flex items-end justify-start p-3 pb-16 sm:p-4 sm:pb-16 bg-black/45 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ opacity: 0, x: -18, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: -14, y: 14, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="no-scrollbar w-[86vw] max-w-[356px] max-h-[82dvh] overflow-y-auto rounded-[28px] border border-sky-300/20 bg-[#081122]/94 backdrop-blur-2xl p-5 text-white shadow-[0_24px_64px_rgba(0,0,0,0.72)]"
            >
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
                  <div className="flex items-center gap-3 rounded-2xl border border-sky-300/25 bg-blue-500/10 p-4">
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
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 flex flex-col gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] text-sky-200/85">
                      <Cloud className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
                      <span>
                        {cloudStatus === 'error'
                          ? `Bulut eşitleme hatası: ${cloudError}`
                          : cloudStatus === 'syncing'
                            ? 'Bulutla eşitleniyor...'
                            : cloudStatus === 'synced'
                              ? 'Firebase Bulut Senkronizasyonu aktif — PC ve telefonun canlı eşitleniyor.'
                              : 'Firebase bulut bağlantısı hazır.'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!user?.id) return;
                        setCloudStatus('syncing');
                        const res = await saveCloudUserData(user.id, { threads, customization, memories });
                        if (res.ok) {
                          if (res.updatedAt) lastRemoteUpdateRef.current = res.updatedAt;
                          setCloudStatus('synced');
                          setCloudError(null);
                        } else {
                          setCloudStatus('error');
                          setCloudError(res.error || 'Eşitleme başarısız');
                        }
                      }}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-sky-300/30 bg-sky-400/15 py-1.5 text-[11px] font-semibold text-sky-100 hover:bg-sky-400/25 transition-colors"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Şimdi Buluta Eşitle</span>
                    </button>
                  </div>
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
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={handleGoogleSignIn}
                    className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-white/25 bg-white text-slate-900 py-2.5 text-xs font-bold shadow-md hover:bg-teal-50 transition-all disabled:opacity-50"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
                      <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"/>
                      <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"/>
                      <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
                    </svg>
                    <span>Google ile Devam Et</span>
                  </button>

                  <div className="flex items-center gap-2 text-[10px] text-white/40">
                    <div className="h-px flex-1 bg-white/12" />
                    <span>veya e-posta ile</span>
                    <div className="h-px flex-1 bg-white/12" />
                  </div>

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
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* RIMAI CUSTOMIZATION & POWER SETTINGS — Gemini-Style Left-Anchored Floating Popover */}
      <AnimatePresence>
        {activeModal === 'settings' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setActiveModal('none')}
            className="fixed inset-0 z-50 flex items-end justify-start p-3 pb-16 sm:p-4 sm:pb-16 bg-black/45 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ opacity: 0, x: -18, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: -14, y: 14, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="no-scrollbar w-[86vw] max-w-[380px] max-h-[82dvh] overflow-y-auto rounded-[28px] border border-sky-300/20 bg-[#081122]/94 backdrop-blur-2xl p-4 sm:p-5 text-white shadow-[0_24px_64px_rgba(0,0,0,0.72)] flex flex-col gap-3.5"
            >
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

            <section className="rounded-2xl border border-sky-300/20 bg-slate-900/35 p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                <Zap className="h-3.5 w-3.5 text-cyan-300" />
                <span>Güçlendirme Modu</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {RIM_MODELS.map((m) => (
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
                    <div className="text-xs font-bold">{m.name}</div>
                    <div className="text-[10px] text-sky-200/65">{m.tagline}</div>
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-sky-300/20 bg-slate-900/35 p-3.5 flex flex-col gap-2.5">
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

            <section className="rounded-2xl border border-sky-300/20 bg-slate-900/35 p-3.5 flex flex-col gap-2">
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

            <section className="rounded-2xl border border-sky-300/20 bg-slate-900/35 p-3.5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Mic className="h-4 w-4 text-cyan-300" />
                  <div>
                    <div className="text-xs font-bold text-white">Sohbet Mikrofon Butonu</div>
                    <div className="text-[10px] text-sky-200/60">
                      Sohbet çubuğunda sesle yazma mikrofonunu göster.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateCustomization({ micButtonEnabled: !customization.micButtonEnabled })
                  }
                  className={`rounded-full px-3 py-1 text-[11px] font-bold border ${
                    customization.micButtonEnabled
                      ? 'border-emerald-300/45 bg-emerald-400/20 text-emerald-200'
                      : 'border-white/15 bg-white/[0.06] text-white/60'
                  }`}
                >
                  {customization.micButtonEnabled ? 'Açık' : 'Kapalı'}
                </button>
              </div>
            </section>

            <section className="rounded-2xl border border-sky-300/20 bg-slate-900/35 p-3.5 flex flex-col gap-3">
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
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DESKTOP BROWSER EXTENSION INSTALL MODAL */}
      <AnimatePresence>
        {activeModal === 'extension' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setActiveModal('none')}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 14 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl border border-sky-300/28 bg-[#070e1d] p-5 text-white shadow-2xl flex flex-col gap-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <Puzzle className="h-4 w-4 text-cyan-300" />
                  <h2 className="text-sm font-bold">RimAI Tarayıcı Eklentisi</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('none')}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-white/75 hover:bg-white/15"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="text-xs leading-relaxed text-sky-100/80">
                RimAI&apos;yi tüm web sitelerinin üzerinde (YouTube, haber siteleri, sosyal medya) cam yan panel olarak kullanmak için Chrome, Edge veya Brave&apos;e tek adımda ekle.
              </p>

              <a
                href="/rimai-extension.zip"
                download="rimai-extension.zip"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 py-2.5 text-xs font-bold text-slate-950 shadow-[0_6px_22px_rgba(56,189,248,0.4)] hover:brightness-110 transition-all"
              >
                <Download className="h-4 w-4" />
                <span>RimAI Eklentisini İndir (.zip)</span>
              </a>

              <div className="rounded-2xl border border-sky-300/18 bg-slate-900/35 p-3.5 text-[11px] text-sky-100/80 flex flex-col gap-2">
                <div className="font-bold text-white">30 Saniyede Kurulum:</div>
                <div>1. İndirdiğin <span className="font-mono text-cyan-200">rimai-extension.zip</span> dosyasını bir klasöre çıkar.</div>
                <div>2. Tarayıcıda <span className="font-mono text-cyan-200">chrome://extensions</span> (veya <span className="font-mono text-cyan-200">edge://extensions</span>) adresini aç.</div>
                <div>3. Sağ üstten <strong>Geliştirici Modu</strong>&apos;nu aç → <strong>Paketlenmemiş öğe yükle</strong> butonuna basıp çıkardığın klasörü seç.</div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MOBILE PWA INSTALL MODAL */}
      <AnimatePresence>
        {activeModal === 'pwa' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setActiveModal('none')}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 14 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-sky-300/28 bg-[#070e1d] p-5 text-white shadow-2xl flex flex-col gap-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-cyan-300" />
                  <h2 className="text-sm font-bold">RimAI Uygulamasını Kur (PWA)</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('none')}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-white/75 hover:bg-white/15"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="text-xs leading-relaxed text-sky-100/80">
                RimAI&apos;yi telefonunun ana ekranına tam ekran uygulama olarak ekleyip tek dokunuşla açabilirsin.
              </p>

              <div className="rounded-2xl border border-sky-300/18 bg-slate-900/35 p-3.5 text-[11px] text-sky-100/85 flex flex-col gap-2.5">
                <div>
                  <div className="font-bold text-cyan-200">Android (Chrome / Edge):</div>
                  <div>Sağ üstteki <strong>⋮</strong> menüsüne dokun → <strong>Uygulamayı yükle</strong> veya <strong>Ana ekrana ekle</strong> seç.</div>
                </div>
                <div className="border-t border-white/10 pt-2">
                  <div className="font-bold text-cyan-200">iPhone / iPad (Safari):</div>
                  <div>Alt ortadaki <strong>Paylaş</strong> ikonuna dokun → <strong>Ana Ekrana Ekle</strong> seç.</div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* RIMAI NOT DEFTERİ (NOTEBOOK) MODAL */}
      <AnimatePresence>
        {activeModal === 'notes' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setActiveModal('none')}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 14 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[85dvh] flex flex-col rounded-3xl border border-sky-300/25 bg-[#070e1d] p-5 text-white shadow-2xl gap-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-sky-300" />
                  <h2 className="text-sm font-bold">RimAI Not Defteri</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('none')}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-white/75 hover:bg-white/15"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleAddNote} className="flex flex-col gap-2">
                <input
                  type="text"
                  value={noteTitleDraft}
                  onChange={(e) => setNoteTitleDraft(e.target.value)}
                  placeholder="Not başlığı..."
                  className="w-full rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-sky-300/50 focus:outline-none"
                />
                <textarea
                  rows={3}
                  value={noteBodyDraft}
                  onChange={(e) => setNoteBodyDraft(e.target.value)}
                  placeholder="Fikirlerini, kod parçalarını veya görevlerini not al..."
                  className="w-full resize-none rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-sky-300/50 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!noteBodyDraft.trim()}
                  className="self-end rounded-xl bg-gradient-to-r from-sky-400 to-blue-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-40"
                >
                  Notu Kaydet
                </button>
              </form>

              <div className="no-scrollbar flex-1 overflow-y-auto flex flex-col gap-2.5 pr-1">
                {notes.length === 0 ? (
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-6 text-center text-xs text-slate-400">
                    Henüz kayıtlı notun yok. Yukarıdan ilk notunu ekleyebilirsin.
                  </div>
                ) : (
                  notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-bold text-white">{n.title}</div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setInput(`Şu notumu incele ve geliştir:\n\n**${n.title}**\n${n.content}`);
                              setActiveModal('none');
                              textareaRef.current?.focus();
                            }}
                            className="rounded-lg border border-sky-300/30 bg-sky-400/15 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-400/25"
                          >
                            RimAI&apos;ye Gönder
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteNote(n.id)}
                            aria-label="Notu sil"
                            className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                        {n.content}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* RIMAI GÖRSEL GALERİSİ (IMAGES) MODAL */}
      <AnimatePresence>
        {activeModal === 'gallery' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setActiveModal('none')}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 14 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[85dvh] flex flex-col rounded-3xl border border-sky-300/25 bg-[#070e1d] p-5 text-white shadow-2xl gap-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-4 w-4 text-sky-300" />
                  <h2 className="text-sm font-bold">Görsel Stüdyosu ({generatedImages.length})</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setImageGenMode(true);
                      setActiveModal('none');
                      textareaRef.current?.focus();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-sky-400 to-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:brightness-110"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    Yeni Görsel Üret
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveModal('none')}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.07] text-white/75 hover:bg-white/15"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="no-scrollbar flex-1 overflow-y-auto">
                {generatedImages.length === 0 ? (
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-8 text-center flex flex-col items-center gap-3">
                    <ImagePlus className="h-8 w-8 text-sky-300/70" />
                    <div className="text-xs text-slate-300">
                      Henüz yapay zeka ile üretilmiş görselin yok.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setImageGenMode(true);
                        setActiveModal('none');
                        textareaRef.current?.focus();
                      }}
                      className="rounded-xl border border-sky-300/35 bg-sky-400/15 px-4 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-400/25"
                    >
                      İlk Görselini Oluştur
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {generatedImages.map((img) => (
                      <div
                        key={img.id}
                        className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] flex flex-col"
                      >
                        <img
                          src={img.url}
                          alt={img.prompt}
                          className="h-48 w-full object-cover bg-black/40"
                        />
                        <div className="p-3 flex items-center justify-between gap-2">
                          <p className="truncate text-[11px] text-slate-300">{img.prompt}</p>
                          <a
                            href={img.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            download="rimai-gorsel.png"
                            className="shrink-0 rounded-lg border border-sky-300/30 bg-sky-400/15 p-1.5 text-sky-200 hover:bg-sky-400/25"
                            title="İndir"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
