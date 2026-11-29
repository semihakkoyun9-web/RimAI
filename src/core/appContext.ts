import { clampHandleTopPercent, type EdgeSide } from './drawerGesture';
import type { ToolId } from './toolsRegistry';

export type AppContextId =
  | 'general'
  | 'messaging'
  | 'gallery'
  | 'browser'
  | 'video'
  | 'gaming';

export type DisplayMode = 'fullscreen' | 'drawer';

export const ADMIN_EMAIL = 'semihakkoyun9@gmail.com';

export interface AppContextProfile {
  id: AppContextId;
  name: string;
  shortName: string;
  examples: string;
  contextHint: string;
  activeToolIds: ToolId[];
  accentBadgeClass: string;
  backdropTint: string;
}

export const APP_CONTEXT_PROFILES: AppContextProfile[] = [
  {
    id: 'general',
    name: 'Genel Mod',
    shortName: 'Genel',
    examples: 'Ana Ekran & Tüm Uygulamalar',
    contextHint: 'Tüm 17 özel sistem ve gizlilik aracı aktif.',
    activeToolIds: [
      'ad-blocker',
      'app-locker',
      'link-cleaner',
      'smart-clipboard',
      'notification-hub',
      'screen-zapper',
      'screen-recorder',
      'photo-blur',
      'exif-cleaner',
      'bg-remover',
      'image-converter',
      'color-palette',
      'voice-memo',
      'text-diff',
      'file-hash',
      'password-generator',
      'crypto-vault',
    ],
    accentBadgeClass: 'border-sky-300/30 bg-sky-400/15 text-sky-100',
    backdropTint: 'rgba(56, 189, 248, 0.35)',
  },
  {
    id: 'messaging',
    name: 'Mesajlaşma',
    shortName: 'Sohbet',
    examples: 'WhatsApp, Telegram, Instagram DM',
    contextHint: 'Bilgi Sansürle, EXIF Temizle, Şifreli Kasa, Sesli Not ve ortak kalkanlar aktif.',
    activeToolIds: [
      'photo-blur',
      'exif-cleaner',
      'crypto-vault',
      'voice-memo',
      'notification-hub',
      'password-generator',
    ],
    accentBadgeClass: 'border-emerald-300/35 bg-emerald-400/15 text-emerald-100',
    backdropTint: 'rgba(16, 185, 129, 0.34)',
  },
  {
    id: 'gallery',
    name: 'Galeri & Tasarım',
    shortName: 'Galeri',
    examples: 'Fotoğraflar, Kamera, Canva',
    contextHint: 'Arka Plan, Bilgi Sansürle, EXIF Temizle, Görsel Sıkıştır ve Renk Paleti aktif.',
    activeToolIds: ['bg-remover', 'photo-blur', 'exif-cleaner', 'image-converter', 'color-palette'],
    accentBadgeClass: 'border-cyan-300/35 bg-cyan-400/15 text-cyan-100',
    backdropTint: 'rgba(34, 211, 238, 0.36)',
  },
  {
    id: 'browser',
    name: 'Tarayıcı & Okuma',
    shortName: 'Tarayıcı',
    examples: 'Chrome, PDF, E-Posta, X',
    contextHint: 'Ekrandan Sil, Dosya Doğrula, Metin Farkı, Parola ve ortak kalkanlar aktif.',
    activeToolIds: [
      'screen-zapper',
      'file-hash',
      'text-diff',
      'password-generator',
      'crypto-vault',
      'screen-recorder',
    ],
    accentBadgeClass: 'border-indigo-300/35 bg-indigo-400/15 text-indigo-100',
    backdropTint: 'rgba(129, 140, 248, 0.38)',
  },
  {
    id: 'video',
    name: 'Video & Sosyal',
    shortName: 'Video',
    examples: 'YouTube, Reels, TikTok',
    contextHint: 'Ekrandan Sil, Ekran Kaydı, Bildirim Kalkanı ve Arka Plan aktif.',
    activeToolIds: ['screen-zapper', 'screen-recorder', 'notification-hub', 'bg-remover'],
    accentBadgeClass: 'border-rose-300/35 bg-rose-400/15 text-rose-100',
    backdropTint: 'rgba(251, 113, 133, 0.34)',
  },
  {
    id: 'gaming',
    name: 'Oyun Modu',
    shortName: 'Oyun',
    examples: 'Mobil Oyunlar & Rehberler',
    contextHint: 'Ekran Kaydı, Bildirim Kalkanı, Dosya Doğrula, Ekrandan Sil ve Şifreli Kasa aktif.',
    activeToolIds: ['screen-recorder', 'notification-hub', 'file-hash', 'screen-zapper', 'crypto-vault'],
    accentBadgeClass: 'border-amber-300/35 bg-amber-400/15 text-amber-100',
    backdropTint: 'rgba(251, 191, 36, 0.30)',
  },
];

export function getAppContextProfile(id: AppContextId): AppContextProfile {
  return APP_CONTEXT_PROFILES.find((p) => p.id === id) ?? APP_CONTEXT_PROFILES[0];
}

/**
 * Detects Apple mobile devices (iPhone, iPad, iPod) where Edge Drawer overlay is disabled.
 */
export function isAppleMobileDevice(
  userAgent?: string,
  maxTouchPoints?: number
): boolean {
  const ua =
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const touchPoints =
    maxTouchPoints ?? (typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0);

  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS 13+ reports Macintosh with touch points > 1
  if (/Macintosh/i.test(ua) && touchPoints > 1) return true;
  return false;
}

/**
 * Apple mobile devices are always locked to 'fullscreen'.
 * Android and Web/Desktop support both 'fullscreen' and 'drawer'.
 */
export function resolveEffectiveDisplayMode(
  preferred: DisplayMode,
  isAppleMobile: boolean
): DisplayMode {
  if (isAppleMobile) return 'fullscreen';
  return preferred;
}

export function isAuthorizedAdminEmail(email: string): boolean {
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

export interface EdgePreferences {
  side: EdgeSide;
  handleTopPercent: number;
  activeAppId: AppContextId;
  displayMode: DisplayMode;
}

const EDGE_PREFS_STORAGE_KEY = 'rim_ai_edge_prefs_v1';
const ADMIN_SESSION_KEY = 'rim_ai_admin_session_v1';

function isStandaloneOrNativeMobile(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  const isCapacitorOrOverlay =
    host === 'localhost' ||
    host === 'appassets.androidplatform.net' ||
    Boolean((window as unknown as { RimAIHost?: unknown }).RimAIHost);
  const isStandalonePwa =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const isMobileViewport = window.innerWidth <= 768;
  return (isCapacitorOrOverlay || isStandalonePwa) && isMobileViewport;
}

function createDefaultEdgePrefs(): EdgePreferences {
  const apple = isAppleMobileDevice();
  const preferFullscreen = apple || isStandaloneOrNativeMobile();
  return {
    side: 'right',
    handleTopPercent: 50,
    activeAppId: 'general',
    displayMode: preferFullscreen ? 'fullscreen' : 'drawer',
  };
}

export function loadEdgePreferences(): EdgePreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultEdgePrefs();
  }
  try {
    const raw = window.localStorage.getItem(EDGE_PREFS_STORAGE_KEY);
    if (!raw) return createDefaultEdgePrefs();
    const parsed = JSON.parse(raw) as Partial<EdgePreferences>;
    const side: EdgeSide = parsed.side === 'left' ? 'left' : 'right';
    const handleTopPercent = clampHandleTopPercent(
      typeof parsed.handleTopPercent === 'number' ? parsed.handleTopPercent : 50
    );
    const validApp = APP_CONTEXT_PROFILES.some((p) => p.id === parsed.activeAppId);
    const activeAppId: AppContextId = validApp
      ? (parsed.activeAppId as AppContextId)
      : 'general';
    const rawMode: DisplayMode =
      parsed.displayMode === 'fullscreen' || parsed.displayMode === 'drawer'
        ? parsed.displayMode
        : 'drawer';
    const displayMode = resolveEffectiveDisplayMode(rawMode, isAppleMobileDevice());

    return { side, handleTopPercent, activeAppId, displayMode };
  } catch {
    return createDefaultEdgePrefs();
  }
}

export function saveEdgePreferences(prefs: EdgePreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(EDGE_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function loadAdminEmailSession(): string | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const email = window.localStorage.getItem(ADMIN_SESSION_KEY);
    return email && isAuthorizedAdminEmail(email) ? email : null;
  } catch {
    return null;
  }
}

export function saveAdminEmailSession(email: string | null): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (email && isAuthorizedAdminEmail(email)) {
      window.localStorage.setItem(ADMIN_SESSION_KEY, ADMIN_EMAIL);
    } else {
      window.localStorage.removeItem(ADMIN_SESSION_KEY);
    }
  } catch {
    // ignore
  }
}
