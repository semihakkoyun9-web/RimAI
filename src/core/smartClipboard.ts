export type ClipboardCategory = 'iban' | 'url' | 'email' | 'phone' | 'code' | 'note';

export interface SmartClipboardItem {
  id: string;
  content: string;
  category: ClipboardCategory;
  pinned: boolean;
  createdAt: string;
}

const CLIPBOARD_STORAGE_KEY = 'rim_ai_clipboard_v1';
export const MAX_CLIPBOARD_ITEMS = 30;

export const CLIPBOARD_CATEGORY_LABELS: Record<ClipboardCategory | 'all', string> = {
  all: 'Tümü',
  iban: 'IBAN',
  url: 'Link',
  email: 'E-Posta',
  phone: 'Telefon',
  code: 'Kod',
  note: 'Not',
};

/**
 * Automatically classifies copied text into smart mobile categories.
 */
export function detectClipboardCategory(text: string): ClipboardCategory {
  const trimmed = text.trim();
  const compact = trimmed.replace(/\s+/g, '');

  // Turkish or international IBAN (e.g. TR33 0006 1005 1978 6457 8413 26)
  if (/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/i.test(compact) && compact.length >= 15) {
    return 'iban';
  }

  // URL / Link
  if (/^(https?:\/\/|www\.)[^\s]+$/i.test(trimmed)) {
    return 'url';
  }

  // Email
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(trimmed)) {
    return 'email';
  }

  // Phone number (Turkish or international)
  if (/^\+?[\d\s\-()]{10,18}$/.test(trimmed) && trimmed.replace(/\D/g, '').length >= 10) {
    return 'phone';
  }

  // Code / OTP / Promo / JSON / API snippet
  if (
    /^\d{4,8}$/.test(trimmed) ||
    /^(?:[A-Z0-9]{3,6}-){1,4}[A-Z0-9]{3,6}$/.test(trimmed) ||
    /[{};=>]/.test(trimmed) ||
    trimmed.includes('```')
  ) {
    return 'code';
  }

  return 'note';
}

export function createClipboardItem(content: string): SmartClipboardItem {
  const trimmed = content.trim();
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    content: trimmed,
    category: detectClipboardCategory(trimmed),
    pinned: false,
    createdAt: new Date().toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

export function addClipboardItem(
  items: SmartClipboardItem[],
  content: string
): SmartClipboardItem[] {
  const trimmed = content.trim();
  if (!trimmed) return items;

  const existing = items.find((item) => item.content === trimmed);
  if (existing) {
    const updated: SmartClipboardItem = {
      ...existing,
      createdAt: new Date().toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    return [updated, ...items.filter((i) => i.id !== existing.id)];
  }

  const next = [createClipboardItem(trimmed), ...items];
  // Keep pinned items + most recent unpinned items up to MAX_CLIPBOARD_ITEMS
  const pinned = next.filter((i) => i.pinned);
  const unpinned = next.filter((i) => !i.pinned).slice(0, Math.max(0, MAX_CLIPBOARD_ITEMS - pinned.length));
  return [...pinned, ...unpinned];
}

export function loadClipboardItems(): SmartClipboardItem[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(CLIPBOARD_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SmartClipboardItem =>
        item &&
        typeof item.id === 'string' &&
        typeof item.content === 'string' &&
        typeof item.category === 'string' &&
        typeof item.pinned === 'boolean'
    );
  } catch {
    return [];
  }
}

export function saveClipboardItems(items: SmartClipboardItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CLIPBOARD_STORAGE_KEY, JSON.stringify(items.slice(0, MAX_CLIPBOARD_ITEMS)));
  } catch {
    // ignore quota errors
  }
}
