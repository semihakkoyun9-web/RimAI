export interface AdBlockState {
  enabled: boolean;
  blockAds: boolean;
  blockTrackers: boolean;
  blockMalware: boolean;
  customDomains: string[];
}

export interface LockedAppEntry {
  id: string;
  name: string;
  packageHint: string;
  locked: boolean;
}

export interface AppLockState {
  pinHash: string; // SHA-256 hex of PIN (empty = not set)
  focusModeMinutes: number | null;
  apps: LockedAppEntry[];
}

export interface NotificationRuleState {
  dndEnabled: boolean;
  blockPromoSpam: boolean;
  keepDeletedHistory: boolean;
  mutedKeywords: string[];
}

const ADBLOCK_KEY = 'rim_ai_adblock_v1';
const APPLOCK_KEY = 'rim_ai_applock_v1';
const NOTIF_KEY = 'rim_ai_notif_v1';

export const DEFAULT_ADBLOCK_STATE: AdBlockState = {
  enabled: true,
  blockAds: true,
  blockTrackers: true,
  blockMalware: true,
  customDomains: ['doubleclick.net', 'googlesyndication.com', 'graph.facebook.com'],
};

export const DEFAULT_APPLOCK_STATE: AppLockState = {
  pinHash: '',
  focusModeMinutes: null,
  apps: [
    { id: 'whatsapp', name: 'WhatsApp', packageHint: 'com.whatsapp', locked: false },
    { id: 'instagram', name: 'Instagram', packageHint: 'com.instagram.android', locked: false },
    { id: 'gallery', name: 'Galeri', packageHint: 'com.android.gallery3d', locked: false },
    { id: 'youtube', name: 'YouTube', packageHint: 'com.google.android.youtube', locked: false },
    { id: 'chrome', name: 'Tarayıcı', packageHint: 'com.android.chrome', locked: false },
    { id: 'bank', name: 'Bankacılık', packageHint: 'Mobil Banka', locked: false },
  ],
};

export const DEFAULT_NOTIF_STATE: NotificationRuleState = {
  dndEnabled: false,
  blockPromoSpam: true,
  keepDeletedHistory: true,
  mutedKeywords: ['kampanya', 'indirim', '%50', 'fırsat', 'reklam'],
};

export async function hashPin(pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(`rimai-pin:${pin.trim()}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateHostsExport(state: AdBlockState): string {
  const lines = [
    '# RimAI Sistem Geneli Reklam & Takipçi Engelleyici (Windows hosts / Android VPN DNS)',
    `# Durum: ${state.enabled ? 'Aktif' : 'Pasif'}`,
  ];
  if (state.blockAds) {
    lines.push('0.0.0.0 pagead2.googlesyndication.com');
    lines.push('0.0.0.0 adservice.google.com');
    lines.push('0.0.0.0 ads.youtube.com');
  }
  if (state.blockTrackers) {
    lines.push('0.0.0.0 google-analytics.com');
    lines.push('0.0.0.0 pixel.facebook.com');
    lines.push('0.0.0.0 app-measurement.com');
  }
  if (state.blockMalware) {
    lines.push('0.0.0.0 malware-test.rimai.invalid');
  }
  for (const domain of state.customDomains) {
    const clean = domain.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    if (clean) lines.push(`0.0.0.0 ${clean}`);
  }
  return lines.join('\n');
}

export function loadAdBlockState(): AdBlockState {
  if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_ADBLOCK_STATE };
  try {
    const raw = window.localStorage.getItem(ADBLOCK_KEY);
    if (!raw) return { ...DEFAULT_ADBLOCK_STATE };
    return { ...DEFAULT_ADBLOCK_STATE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_ADBLOCK_STATE };
  }
}

export function saveAdBlockState(state: AdBlockState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(ADBLOCK_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function loadAppLockState(): AppLockState {
  if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_APPLOCK_STATE };
  try {
    const raw = window.localStorage.getItem(APPLOCK_KEY);
    if (!raw) return { ...DEFAULT_APPLOCK_STATE };
    return { ...DEFAULT_APPLOCK_STATE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_APPLOCK_STATE };
  }
}

export function saveAppLockState(state: AppLockState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(APPLOCK_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function loadNotifState(): NotificationRuleState {
  if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_NOTIF_STATE };
  try {
    const raw = window.localStorage.getItem(NOTIF_KEY);
    if (!raw) return { ...DEFAULT_NOTIF_STATE };
    return { ...DEFAULT_NOTIF_STATE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_NOTIF_STATE };
  }
}

export function saveNotifState(state: NotificationRuleState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(NOTIF_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}
