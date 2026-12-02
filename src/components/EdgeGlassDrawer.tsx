import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellOff,
  Bot,
  ChevronLeft,
  ClipboardList,
  Eraser,
  EyeOff,
  FileCheck2,
  FileDiff,
  ImageDown,
  KeyRound,
  Link2Off,
  Lock,
  LogOut,
  MapPinOff,
  Maximize2,
  Mic,
  Palette,
  PanelLeft,
  PanelRight,
  Scissors,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  UserCheck,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import {
  getEngineSnapshot,
  subscribeEngineState,
  type AIEngineSnapshot,
} from '../core/aiEngine';
import {
  getAppContextProfile,
  isAuthorizedAdminEmail,
  type AppContextId,
  type DisplayMode,
} from '../core/appContext';
import {
  clampHandleTopPercent,
  computeDragTranslateX,
  computeOpenProgress,
  computePanelWidth,
  getClosedTranslateX,
  shouldDrawerSnapOpen,
  type EdgeSide,
} from '../core/drawerGesture';
import {
  getContextualTools,
  TOOLS_REGISTRY,
  type ToolDefinition,
  type ToolId,
} from '../core/toolsRegistry';
import { CustomAITab } from './CustomAITab';
import { AdBlockerTool } from './tools/AdBlockerTool';
import { AppLockerTool } from './tools/AppLockerTool';
import { BackgroundRemoverTool } from './tools/BackgroundRemoverTool';
import { ColorPaletteTool } from './tools/ColorPaletteTool';
import { CryptoVaultTool } from './tools/CryptoVaultTool';
import { ExifCleanerTool } from './tools/ExifCleanerTool';
import { FileHashTool } from './tools/FileHashTool';
import { ImageConverterTool } from './tools/ImageConverterTool';
import { LinkCleanerTool } from './tools/LinkCleanerTool';
import { NotificationHubTool } from './tools/NotificationHubTool';
import { PasswordGeneratorTool } from './tools/PasswordGeneratorTool';
import { PhotoBlurTool } from './tools/PhotoBlurTool';
import { ScreenRecorderTool } from './tools/ScreenRecorderTool';
import { ScreenZapperTool } from './tools/ScreenZapperTool';
import { SmartClipboardTool } from './tools/SmartClipboardTool';
import { TextDiffTool } from './tools/TextDiffTool';
import { VoiceMemoTool } from './tools/VoiceMemoTool';

type DrawerMainTab = 'tools' | 'ai';

interface RimAIHostBridge {
  isOverlaySupported: () => boolean;
  hasOverlayPermission: () => boolean;
  requestOverlayPermission: () => void;
  startOverlay: (side: string) => boolean;
  stopOverlay: () => void;
  isOverlayRunning: () => boolean;
}

interface RimAIOverlayBridge {
  hidePanel: () => void;
}

function getRimAIHost(): RimAIHostBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { RimAIHost?: RimAIHostBridge }).RimAIHost ?? null;
}

function getRimAIOverlay(): RimAIOverlayBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { RimAIOverlay?: RimAIOverlayBridge }).RimAIOverlay ?? null;
}

interface EdgeGlassDrawerProps {
  side: EdgeSide;
  handleTopPercent: number;
  activeAppId: AppContextId;
  displayMode: DisplayMode;
  isAppleMobile: boolean;
  isNativeOverlay?: boolean;
  toolsOnly?: boolean;
  adminEmail: string | null;
  onChangeSide: (side: EdgeSide) => void;
  onChangeHandleTopPercent: (percent: number) => void;
  onChangeActiveApp: (appId: AppContextId) => void;
  onChangeDisplayMode: (mode: DisplayMode) => void;
  onAdminSessionChange: (email: string | null) => void;
}

function renderToolIcon(id: ToolId) {
  const cls = 'h-5 w-5';
  switch (id) {
    case 'ad-blocker':
      return <Shield className={`${cls} text-emerald-300`} />;
    case 'app-locker':
      return <KeyRound className={`${cls} text-amber-300`} />;
    case 'link-cleaner':
      return <Link2Off className={`${cls} text-teal-300`} />;
    case 'smart-clipboard':
      return <ClipboardList className={`${cls} text-teal-200`} />;
    case 'notification-hub':
      return <BellOff className={`${cls} text-violet-300`} />;
    case 'screen-zapper':
      return <Eraser className={`${cls} text-rose-300`} />;
    case 'screen-recorder':
      return <Video className={`${cls} text-rose-200`} />;
    case 'photo-blur':
      return <EyeOff className={`${cls} text-amber-200`} />;
    case 'exif-cleaner':
      return <MapPinOff className={`${cls} text-emerald-300`} />;
    case 'bg-remover':
      return <Scissors className={`${cls} text-sky-200`} />;
    case 'image-converter':
      return <ImageDown className={`${cls} text-emerald-200`} />;
    case 'color-palette':
      return <Palette className={`${cls} text-cyan-200`} />;
    case 'voice-memo':
      return <Mic className={`${cls} text-teal-300`} />;
    case 'text-diff':
      return <FileDiff className={`${cls} text-indigo-200`} />;
    case 'file-hash':
      return <FileCheck2 className={`${cls} text-sky-200`} />;
    case 'password-generator':
      return <ShieldCheck className={`${cls} text-emerald-300`} />;
    case 'crypto-vault':
      return <Lock className={`${cls} text-amber-200`} />;
  }
}

interface DragSession {
  pointerId: number;
  startX: number;
  startY: number;
  deltaX: number;
  startTopPercent: number;
  isOpenAtStart: boolean;
  startedOnHandle: boolean;
  axisLocked: 'none' | 'horizontal' | 'vertical';
}

export function EdgeGlassDrawer({
  side,
  handleTopPercent,
  activeAppId,
  displayMode,
  isAppleMobile,
  isNativeOverlay = false,
  toolsOnly = false,
  adminEmail,
  onChangeSide,
  onChangeHandleTopPercent,
  onChangeDisplayMode,
  onAdminSessionChange,
}: EdgeGlassDrawerProps) {
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [viewportHeight, setViewportHeight] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerHeight : 800
  );

  const isFullScreen = displayMode === 'fullscreen' || isAppleMobile;
  const isAdmin = Boolean(adminEmail && isAuthorizedAdminEmail(adminEmail));

  const panelWidth = useMemo(() => computePanelWidth(viewportWidth), [viewportWidth]);
  const closedX = useMemo(() => getClosedTranslateX(panelWidth, side), [panelWidth, side]);

  const [isOpen, setIsOpen] = useState(() => isNativeOverlay);
  const [overlayRunning, setOverlayRunning] = useState(() => {
    try {
      return Boolean(getRimAIHost()?.isOverlayRunning());
    } catch {
      return false;
    }
  });
  const [overlayNotice, setOverlayNotice] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isRepositioningHandle, setIsRepositioningHandle] = useState(false);
  const [dragTranslateX, setDragTranslateX] = useState<number | null>(null);

  const [mainTab, setMainTab] = useState<DrawerMainTab>('tools');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [emailDraft, setEmailDraft] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeToolId, setActiveToolId] = useState<ToolId | null>(null);
  const [mountedTools, setMountedTools] = useState<Partial<Record<ToolId, boolean>>>({});
  const [engineState, setEngineState] = useState<AIEngineSnapshot>(() => getEngineSnapshot());

  const dragRef = useRef<DragSession | null>(null);
  const suppressNextClickRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return subscribeEngineState(setEngineState);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      setViewportWidth(window.innerWidth);
      setViewportHeight(window.innerHeight);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (isSearchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [isSearchOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (isOpen || isFullScreen)) {
        if (isSettingsOpen) {
          setIsSettingsOpen(false);
        } else if (activeToolId) {
          setActiveToolId(null);
        } else if (!isFullScreen) {
          setIsOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isFullScreen, isSettingsOpen, activeToolId]);

  const openTool = useCallback((id: ToolId) => {
    setMountedTools((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
    setIsSettingsOpen(false);
    setActiveToolId(id);
  }, []);

  const effectiveOpen = isFullScreen ? true : isOpen;
  const currentTranslateX = isFullScreen
    ? 0
    : dragTranslateX !== null
      ? dragTranslateX
      : isOpen
        ? 0
        : closedX;
  const openProgress = isFullScreen
    ? 1
    : computeOpenProgress(currentTranslateX, panelWidth, side);

  const beginDrag = useCallback(
    (clientX: number, clientY: number, startedOnHandle: boolean, pointerId: number) => {
      if (isFullScreen) return;
      dragRef.current = {
        pointerId,
        startX: clientX,
        startY: clientY,
        deltaX: 0,
        startTopPercent: handleTopPercent,
        isOpenAtStart: isOpen,
        startedOnHandle,
        axisLocked: 'none',
      };
    },
    [isOpen, handleTopPercent, isFullScreen]
  );

  const updateDrag = useCallback(
    (clientX: number, clientY: number) => {
      const session = dragRef.current;
      if (!session) return;

      const dx = clientX - session.startX;
      const dy = clientY - session.startY;

      if (session.axisLocked === 'none') {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;

        if (Math.abs(dy) > Math.abs(dx)) {
          session.axisLocked = 'vertical';
          if (session.startedOnHandle && !session.isOpenAtStart) {
            setIsRepositioningHandle(true);
          }
          return;
        }

        if (session.isOpenAtStart) {
          const swipingToClose = side === 'left' ? dx < 0 : dx > 0;
          if (!swipingToClose) return;
        }

        session.axisLocked = 'horizontal';
        setIsDragging(true);
        setDragTranslateX(session.isOpenAtStart ? 0 : closedX);
      }

      if (session.axisLocked === 'vertical') {
        if (session.startedOnHandle && !session.isOpenAtStart && viewportHeight > 0) {
          const deltaPercent = (dy / viewportHeight) * 100;
          onChangeHandleTopPercent(clampHandleTopPercent(session.startTopPercent + deltaPercent));
        }
        return;
      }

      session.deltaX = dx;
      const nextX = computeDragTranslateX({
        isOpenAtStart: session.isOpenAtStart,
        deltaX: dx,
        panelWidth,
        side,
      });
      setDragTranslateX(nextX);
    },
    [panelWidth, side, closedX, viewportHeight, onChangeHandleTopPercent]
  );

  const endDrag = useCallback(() => {
    const session = dragRef.current;
    if (!session) return;
    dragRef.current = null;

    if (session.axisLocked === 'horizontal') {
      const shouldOpen = shouldDrawerSnapOpen({
        isOpenAtStart: session.isOpenAtStart,
        deltaX: session.deltaX,
        isTapOnHandle: session.startedOnHandle,
        side,
      });
      setIsOpen(shouldOpen);
      if (session.startedOnHandle) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 120);
      }
    } else if (session.axisLocked === 'vertical' && session.startedOnHandle) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 120);
    }

    setIsDragging(false);
    setIsRepositioningHandle(false);
    setDragTranslateX(null);
  }, [side]);

  useEffect(() => {
    const onWindowPointerMove = (e: PointerEvent) => {
      if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
      updateDrag(e.clientX, e.clientY);
    };
    const onWindowPointerUp = (e: PointerEvent) => {
      if (!dragRef.current || dragRef.current.pointerId !== e.pointerId) return;
      endDrag();
    };
    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
    };
  }, [updateDrag, endDrag]);

  const handleEdgePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    beginDrag(e.clientX, e.clientY, true, e.pointerId);
  };

  const handleEdgeClick = () => {
    if (suppressNextClickRef.current) return;
    setIsOpen(true);
  };

  const handleDrawerPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!isOpen || isFullScreen) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'CANVAS') return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    beginDrag(e.clientX, e.clientY, false, e.pointerId);
  };

  const contextualTools = useMemo(
    () => getContextualTools(searchQuery, activeAppId),
    [searchQuery, activeAppId]
  );

  const activeAppProfile = useMemo(() => getAppContextProfile(activeAppId), [activeAppId]);

  const activeTool: ToolDefinition | null = useMemo(
    () => TOOLS_REGISTRY.find((t) => t.id === activeToolId) ?? null,
    [activeToolId]
  );

  const handleCloseDrawer = () => {
    if (isNativeOverlay) {
      getRimAIOverlay()?.hidePanel();
      return;
    }
    if (!isFullScreen) setIsOpen(false);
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
        setOverlayNotice('Sistem kenar çubuğu aktif! Artık ana ekranda ve tüm uygulamalarda kullanabilirsin.');
      } else {
        setOverlayNotice('Önce açılan ekrandan "Diğer uygulamaların üzerinde göster" iznini aç, sonra tekrar bas.');
      }
    }
  };

  const handleToggleSearch = () => {
    if (isSearchOpen) {
      setIsSearchOpen(false);
      setSearchQuery('');
    } else {
      setIsSettingsOpen(false);
      setMainTab('tools');
      setActiveToolId(null);
      setIsSearchOpen(true);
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

  const isLeft = side === 'left';

  return (
    <>
      {/* 1. IDLE EDGE HANDLE (Only in Web/Desktop Kenar Çubuğu mode) */}
      {!isFullScreen && !isNativeOverlay && (
        <button
          type="button"
          data-rimai-protected="true"
          aria-label="RimAI Araç Kutusunu Aç"
          aria-expanded={isOpen}
          aria-controls="edge-glass-drawer-panel"
          data-testid="edge-handle"
          onPointerDown={handleEdgePointerDown}
          onClick={handleEdgeClick}
          style={{
            top: `${handleTopPercent}%`,
            opacity: openProgress > 0.15 && !isDragging ? 0 : 1,
            pointerEvents: openProgress > 0.15 && !isDragging ? 'none' : 'auto',
          }}
          className={`fixed -translate-y-1/2 z-50 flex w-[11px] h-[96px] items-center justify-center bg-white/12 backdrop-blur-2xl shadow-[0_6px_24px_rgba(0,0,0,0.45),inset_0_1px_1px_rgba(255,255,255,0.45)] transition-opacity duration-200 cursor-grab active:cursor-grabbing touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
            isLeft
              ? "left-0 rounded-r-full border-y border-r border-white/25 before:absolute before:-right-4 before:-inset-y-2 before:left-0 before:content-['']"
              : "right-0 rounded-l-full border-y border-l border-white/25 before:absolute before:-left-4 before:-inset-y-2 before:right-0 before:content-['']"
          } ${isRepositioningHandle ? 'scale-110 bg-sky-300/35 border-sky-200/70' : ''}`}
        >
          <span
            aria-hidden="true"
            className={`${isOpen || isRepositioningHandle ? '' : 'animate-handle-breathe'} block w-[2px] h-[34px] rounded-full bg-white/75`}
          />
        </button>
      )}

      {/* 2. BACKDROP OVERLAY (Only in Web/Desktop Kenar Çubuğu mode — never darken Android screen) */}
      {!isFullScreen && !isNativeOverlay && (
        <div
          data-testid="drawer-backdrop"
          data-rimai-protected="true"
          aria-hidden={!isOpen}
          onClick={handleCloseDrawer}
          style={{
            opacity: openProgress,
            pointerEvents: isOpen || openProgress > 0.08 ? 'auto' : 'none',
            transition: isDragging ? 'none' : 'opacity 360ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="fixed inset-0 z-40 bg-black/35"
        />
      )}

      {/* 3. OBSIDIAN LIQUID GLASS PANEL */}
      <div
        data-rimai-protected="true"
        className={
          isFullScreen || isNativeOverlay
            ? 'fixed inset-0 z-50 flex'
            : `fixed inset-y-0 z-50 flex items-center pointer-events-none ${
                isLeft ? 'left-0' : 'right-0'
              }`
        }
        aria-hidden={!effectiveOpen && !isDragging}
        inert={!effectiveOpen && !isDragging ? true : undefined}
      >
        <aside
          id="edge-glass-drawer-panel"
          role="dialog"
          aria-modal={!isFullScreen}
          aria-label="RimAI"
          data-testid="glass-drawer"
          data-open={effectiveOpen ? 'true' : 'false'}
          data-side={side}
          onPointerDown={handleDrawerPointerDown}
          style={{
            transform: isNativeOverlay ? 'translate3d(0, 0, 0)' : `translate3d(${currentTranslateX}px, 0, 0)`,
            transition:
              isDragging || isFullScreen || isNativeOverlay
                ? 'none'
                : 'transform 460ms cubic-bezier(0.22, 1.12, 0.36, 1)',
            pointerEvents: effectiveOpen || isDragging || isNativeOverlay ? 'auto' : 'none',
          }}
          className={`glass-obsidian relative flex flex-col overflow-hidden text-white ${
            isFullScreen
              ? 'h-dvh w-screen rounded-none border-0'
              : isNativeOverlay
                ? 'h-full w-full rounded-[28px] border border-white/18'
                : `w-[88vw] max-w-[404px] h-[93dvh] my-auto rounded-[32px] border border-white/18 ${
                    isLeft ? 'ml-2.5' : 'mr-2.5'
                  }`
          }`}
        >
          {/* VisionOS top specular edge highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />

          {/* HEADER (Clean — no "Hazır" badge) */}
          <header className="flex h-14 shrink-0 items-center justify-between gap-2 px-4 border-b border-white/[0.08]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[16px] font-semibold tracking-[-0.02em] text-white shrink-0">
                Rim<span className="text-teal-300">AI</span>
                {toolsOnly && (
                  <span className="ml-1.5 text-xs font-medium text-white/55">Araçlar</span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isSettingsOpen && mainTab === 'tools' && (
                <button
                  type="button"
                  onClick={handleToggleSearch}
                  aria-label={isSearchOpen ? 'Aramayı kapat' : 'Araçlarda ara'}
                  aria-expanded={isSearchOpen}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border transition-all active:scale-95 ${
                    isSearchOpen
                      ? 'border-white/30 bg-white/20 text-white'
                      : 'border-white/12 bg-white/[0.06] text-white/75 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              )}

              {!toolsOnly && (
                <button
                  type="button"
                  onClick={() => {
                    setIsSettingsOpen((prev) => !prev);
                    setIsSearchOpen(false);
                  }}
                  title="Ayarlar"
                  aria-label="Ayarlar menüsü"
                  aria-expanded={isSettingsOpen}
                  className={`flex h-8 w-8 items-center justify-center rounded-full border transition-all active:scale-95 ${
                    isSettingsOpen
                      ? 'border-teal-300/45 bg-teal-400/25 text-white'
                      : 'border-white/12 bg-white/[0.06] text-white/75 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  <Settings className="h-3.5 w-3.5" />
                </button>
              )}

              {!isFullScreen && (
                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  aria-label="Paneli kapat"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/75 transition-all hover:bg-white/15 hover:text-white active:scale-95"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </header>

          {/* SETTINGS VIEW (Full clean Obsidian settings panel) */}
          {isSettingsOpen ? (
            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4 max-w-xl w-full mx-auto">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Ayarlar</h2>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-xs text-white/85 hover:bg-white/15"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Geri
                </button>
              </div>

              {/* 0. Native Android System-Wide Edge Overlay (APK only) */}
              {Boolean(getRimAIHost()) && (
                <section className="rounded-2xl border border-teal-300/30 bg-teal-400/12 p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        Android Sistem Kenar Çubuğu
                      </div>
                      <p className="mt-0.5 text-[11px] text-white/65">
                        Ana ekranda ve tüm uygulamaların üzerinde yüzen kenar çubuğunu aç/kapat.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleNativeOverlay}
                    className={`w-full rounded-xl py-2.5 text-xs font-semibold transition-all active:scale-[0.98] ${
                      overlayRunning
                        ? 'border border-rose-300/35 bg-rose-400/20 text-rose-100'
                        : 'border border-teal-300/45 bg-teal-400/25 text-white'
                    }`}
                  >
                    {overlayRunning
                      ? 'Sistem Kenar Çubuğunu Durdur'
                      : 'Sistem Kenar Çubuğunu Başlat'}
                  </button>
                  {overlayNotice && (
                    <p className="text-[11px] text-sky-200">{overlayNotice}</p>
                  )}
                </section>
              )}

              {/* 1. Display Mode (Tam Ekran vs Kenar Çubuğu) */}
              <section className="rounded-2xl border border-white/12 bg-white/[0.05] p-3.5 flex flex-col gap-3">
                <div>
                  <div className="text-xs font-semibold text-white">Görünüm Modu</div>
                  <p className="mt-0.5 text-[11px] text-white/55">
                    {isAppleMobile
                      ? 'Apple (iOS) cihazlarda sistem kısıtı nedeniyle yalnızca Tam Ekran desteklenir.'
                      : 'Android ve Web cihazlarda Tam Ekran veya Kenar Çubuğu arasında geçiş yapabilirsin.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeDisplayMode('fullscreen')}
                    className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-xs font-semibold transition-all ${
                      isFullScreen
                        ? 'border-teal-300/45 bg-teal-400/20 text-white'
                        : 'border-white/12 bg-white/[0.04] text-white/70 hover:bg-white/10'
                    }`}
                  >
                    <Maximize2 className="h-4 w-4 text-teal-300" />
                    <span>Tam Ekran</span>
                  </button>

                  <button
                    type="button"
                    disabled={isAppleMobile}
                    onClick={() => {
                      if (!isAppleMobile) {
                        onChangeDisplayMode('drawer');
                        setIsOpen(true);
                      }
                    }}
                    className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-xs font-semibold transition-all ${
                      isAppleMobile
                        ? 'border-white/[0.06] bg-white/[0.02] text-white/30 cursor-not-allowed'
                        : !isFullScreen
                          ? 'border-teal-300/45 bg-teal-400/20 text-white'
                          : 'border-white/12 bg-white/[0.04] text-white/70 hover:bg-white/10'
                    }`}
                  >
                    <PanelRight className="h-4 w-4 text-teal-300" />
                    <span>Kenar Çubuğu</span>
                    {isAppleMobile && (
                      <span className="text-[9px] font-normal text-white/40">Apple&apos;da pasif</span>
                    )}
                  </button>
                </div>

                {/* Edge Side Selector (Only when Kenar Çubuğu is active) */}
                {!isFullScreen && !isAppleMobile && (
                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
                    <span className="text-xs text-white/75">Kenar Konumu</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onChangeSide('left')}
                        className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-medium ${
                          isLeft
                            ? 'border-teal-300/45 bg-teal-400/20 text-white'
                            : 'border-white/12 bg-white/[0.05] text-white/65 hover:text-white'
                        }`}
                      >
                        <PanelLeft className="h-3.5 w-3.5" />
                        Sol
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeSide('right')}
                        className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-medium ${
                          !isLeft
                            ? 'border-teal-300/45 bg-teal-400/20 text-white'
                            : 'border-white/12 bg-white/[0.05] text-white/65 hover:text-white'
                        }`}
                      >
                        <PanelRight className="h-3.5 w-3.5" />
                        Sağ
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* 2. Yönetici Girişi (AI Ayarları Kilidi) */}
              <section className="rounded-2xl border border-white/12 bg-white/[0.05] p-3.5 flex flex-col gap-3">
                <div>
                  <div className="text-xs font-semibold text-white">Yönetici Girişi (RimAI Ayarları)</div>
                  <p className="mt-0.5 text-[11px] text-white/55">
                    Yapay zeka sunucu ayarlarını yalnızca yetkili yönetici hesabı düzenleyebilir.
                  </p>
                </div>

                {isAdmin ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300/35 bg-emerald-500/15 px-3 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <UserCheck className="h-4 w-4 shrink-0 text-emerald-300" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-emerald-100">
                          {adminEmail}
                        </div>
                        <div className="text-[10px] text-emerald-200/75">
                          RimAI sunucu ayarları aktif
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAdminSessionChange(null)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] text-white hover:bg-white/20"
                    >
                      <LogOut className="h-3 w-3" />
                      Çıkış
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleAdminLogin} className="flex flex-col gap-2">
                    <input
                      type="email"
                      value={emailDraft}
                      onChange={(e) => {
                        setEmailDraft(e.target.value);
                        setAuthError(null);
                      }}
                      placeholder="Yönetici e-posta adresi..."
                      aria-label="Yönetici e-posta adresi"
                      className="w-full rounded-xl border border-white/15 bg-white/[0.07] px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/35 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-[38px] w-full rounded-xl border border-teal-300/40 bg-teal-400/20 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-400/30"
                    >
                      Yönetici Girişi Yap
                    </button>
                    {authError && (
                      <p role="alert" className="text-[11px] text-rose-200">
                        {authError}
                      </p>
                    )}
                  </form>
                )}
              </section>
            </div>
          ) : (
            <>
              {/* TOP 2 MAIN TABS (Araçlar | RimAI) — hidden in toolsOnly sidebar */}
              {!toolsOnly && (
                <div className="shrink-0 px-4 pt-3 pb-1 max-w-xl w-full mx-auto">
                  <div
                    role="tablist"
                    aria-label="RimAI ana sekmeler"
                    className="grid grid-cols-2 gap-1 rounded-full border border-white/12 bg-white/[0.05] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mainTab === 'tools'}
                      onClick={() => setMainTab('tools')}
                      className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                        mainTab === 'tools'
                          ? 'bg-white/18 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                          : 'text-white/55 hover:text-white/85'
                      }`}
                    >
                      <Wrench className="h-3.5 w-3.5" />
                      Araçlar
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={mainTab === 'ai'}
                      onClick={() => {
                        setMainTab('ai');
                        setIsSearchOpen(false);
                      }}
                      className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                        mainTab === 'ai'
                          ? 'bg-teal-400/25 text-white border border-teal-300/30 shadow-[inset_0_1px_0_rgba(186,230,253,0.35)]'
                          : 'text-white/55 hover:text-white/85'
                      }`}
                    >
                      <Bot className="h-3.5 w-3.5" />
                      RimAI
                    </button>
                  </div>
                </div>
              )}

              {/* Expandable Mini Search Field */}
              {mainTab === 'tools' && isSearchOpen && !activeTool && (
                <div className="px-4 pt-2 max-w-xl w-full mx-auto">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/45" />
                    <input
                      ref={searchInputRef}
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Araç ara..."
                      aria-label="Araç ara"
                      className="w-full rounded-full border border-white/15 bg-white/[0.06] py-1.5 pl-9 pr-8 text-xs text-white placeholder:text-white/40 focus:border-white/30 focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Aramayı temizle"
                        className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-white/60 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* TAB CONTENT */}
              <div className="relative flex-1 overflow-hidden max-w-xl w-full mx-auto">
                {/* TAB 1: ARAÇLAR (Compact 3-Column VisionOS Icon Grid) */}
                <div className={mainTab === 'tools' ? 'h-full' : 'hidden'}>
                  <div
                    className="flex h-full w-[200%] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      transform: activeTool ? 'translate3d(-50%, 0, 0)' : 'translate3d(0, 0, 0)',
                    }}
                  >
                    {/* 3-COLUMN COMPACT ICON GRID (Left 50%) */}
                    <div
                      aria-hidden={Boolean(activeTool)}
                      className="h-full w-1/2 overflow-y-auto px-4 pb-6 pt-2.5"
                    >
                      {contextualTools.length === 0 ? (
                        <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-10 text-center">
                          <p className="text-xs font-medium text-white/85">Eşleşen araç bulunamadı</p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          {contextualTools.map(({ tool, isActive }) => {
                            const isBgDownloading =
                              tool.id === 'bg-remover' && engineState.bgRemover.status === 'downloading';

                            return (
                              <button
                                key={tool.id}
                                type="button"
                                disabled={!isActive}
                                onClick={() => isActive && openTool(tool.id)}
                                tabIndex={activeTool || !isActive ? -1 : 0}
                                aria-disabled={!isActive}
                                title={
                                  isActive
                                    ? `${tool.fullTitle} — ${tool.shortDescription}`
                                    : `${tool.fullTitle} (${activeAppProfile.name} için pasif)`
                                }
                                className={`glass-tile group relative flex flex-col items-center justify-center gap-2 rounded-[20px] border px-2 py-3.5 text-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 ${
                                  isActive
                                    ? 'border-white/14 active:scale-[0.95]'
                                    : 'border-white/[0.06] opacity-30 grayscale cursor-not-allowed'
                                }`}
                              >
                                <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/12 bg-white/[0.07] transition-transform duration-200 group-hover:scale-105">
                                  {renderToolIcon(tool.id)}
                                </div>

                                <span className="w-full truncate text-[11px] font-medium tracking-[-0.01em] text-white/92">
                                  {tool.cardTitle}
                                </span>

                                {isActive && isBgDownloading && (
                                  <div className="absolute bottom-1.5 inset-x-3 h-0.5 overflow-hidden rounded-full bg-white/15">
                                    <div
                                      className="h-full rounded-full bg-sky-300 transition-all"
                                      style={{ width: `${Math.max(8, engineState.bgRemover.progress)}%` }}
                                    />
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* TOOL WORKSPACE VIEW (Right 50%) */}
                    <div
                      aria-hidden={!activeTool}
                      className="flex h-full w-1/2 flex-col overflow-hidden"
                    >
                      {activeTool && (
                        <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-2.5 border-b border-white/[0.08]">
                          <button
                            type="button"
                            onClick={() => setActiveToolId(null)}
                            className="min-h-[32px] inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-xs font-medium text-white transition-all hover:bg-white/15 active:scale-95 whitespace-nowrap"
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                            Geri
                          </button>
                          <h2 className="truncate text-xs font-semibold tracking-[0.01em] text-white/95">
                            {activeTool.fullTitle}
                          </h2>
                          <div className="w-[54px] shrink-0" aria-hidden="true" />
                        </div>
                      )}

                      <div className="rim-tool-surface flex-1 overflow-y-auto px-4 py-3.5">
                        {mountedTools['ad-blocker'] && (
                          <div className={activeToolId === 'ad-blocker' ? 'block' : 'hidden'}>
                            <AdBlockerTool />
                          </div>
                        )}
                        {mountedTools['app-locker'] && (
                          <div className={activeToolId === 'app-locker' ? 'block' : 'hidden'}>
                            <AppLockerTool />
                          </div>
                        )}
                        {mountedTools['notification-hub'] && (
                          <div className={activeToolId === 'notification-hub' ? 'block' : 'hidden'}>
                            <NotificationHubTool />
                          </div>
                        )}
                        {mountedTools['link-cleaner'] && (
                          <div className={activeToolId === 'link-cleaner' ? 'block' : 'hidden'}>
                            <LinkCleanerTool />
                          </div>
                        )}
                        {mountedTools['smart-clipboard'] && (
                          <div className={activeToolId === 'smart-clipboard' ? 'block' : 'hidden'}>
                            <SmartClipboardTool />
                          </div>
                        )}
                        {mountedTools['screen-zapper'] && (
                          <div className={activeToolId === 'screen-zapper' ? 'block' : 'hidden'}>
                            <ScreenZapperTool
                              onMinimizeDrawer={() => setIsOpen(false)}
                              onRestoreDrawer={() => setIsOpen(true)}
                            />
                          </div>
                        )}
                        {mountedTools['screen-recorder'] && (
                          <div className={activeToolId === 'screen-recorder' ? 'block' : 'hidden'}>
                            <ScreenRecorderTool />
                          </div>
                        )}
                        {mountedTools['photo-blur'] && (
                          <div className={activeToolId === 'photo-blur' ? 'block' : 'hidden'}>
                            <PhotoBlurTool />
                          </div>
                        )}
                        {mountedTools['exif-cleaner'] && (
                          <div className={activeToolId === 'exif-cleaner' ? 'block' : 'hidden'}>
                            <ExifCleanerTool />
                          </div>
                        )}
                        {mountedTools['voice-memo'] && (
                          <div className={activeToolId === 'voice-memo' ? 'block' : 'hidden'}>
                            <VoiceMemoTool />
                          </div>
                        )}
                        {mountedTools['bg-remover'] && (
                          <div className={activeToolId === 'bg-remover' ? 'block' : 'hidden'}>
                            <BackgroundRemoverTool modelProgress={engineState.bgRemover} />
                          </div>
                        )}
                        {mountedTools['image-converter'] && (
                          <div className={activeToolId === 'image-converter' ? 'block' : 'hidden'}>
                            <ImageConverterTool />
                          </div>
                        )}
                        {mountedTools['color-palette'] && (
                          <div className={activeToolId === 'color-palette' ? 'block' : 'hidden'}>
                            <ColorPaletteTool />
                          </div>
                        )}
                        {mountedTools['text-diff'] && (
                          <div className={activeToolId === 'text-diff' ? 'block' : 'hidden'}>
                            <TextDiffTool />
                          </div>
                        )}
                        {mountedTools['file-hash'] && (
                          <div className={activeToolId === 'file-hash' ? 'block' : 'hidden'}>
                            <FileHashTool />
                          </div>
                        )}
                        {mountedTools['password-generator'] && (
                          <div className={activeToolId === 'password-generator' ? 'block' : 'hidden'}>
                            <PasswordGeneratorTool />
                          </div>
                        )}
                        {mountedTools['crypto-vault'] && (
                          <div className={activeToolId === 'crypto-vault' ? 'block' : 'hidden'}>
                            <CryptoVaultTool />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* TAB 2: RimAI */}
                <div className={mainTab === 'ai' ? 'h-full' : 'hidden'}>
                  <CustomAITab
                    isAdmin={isAdmin}
                    onOpenTool={(toolId) => {
                      setMainTab('tools');
                      openTool(toolId);
                    }}
                  />
                </div>
              </div>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
