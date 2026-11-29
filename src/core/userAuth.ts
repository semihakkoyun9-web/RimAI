import { isAuthorizedAdminEmail } from './appContext';

export interface RimAIUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

interface StoredUserRecord extends RimAIUser {
  salt: string;
  passwordHash: string;
}

export type RimAIPowerMode = 'fast' | 'balanced' | 'deep';
export type RimAITone = 'natural' | 'professional' | 'friendly' | 'concise' | 'technical';
export type RimAIVerbosity = 'short' | 'medium' | 'detailed';

export interface RimAICustomization {
  powerMode: RimAIPowerMode;
  tone: RimAITone;
  verbosity: RimAIVerbosity;
  memoryEnabled: boolean;
  micButtonEnabled: boolean;
  customInstruction: string;
}

export const DEFAULT_RIMAI_CUSTOMIZATION: RimAICustomization = {
  powerMode: 'balanced',
  tone: 'natural',
  verbosity: 'medium',
  memoryEnabled: true,
  micButtonEnabled: false,
  customInstruction: '',
};

const USERS_DB_KEY = 'rim_ai_users_db_v1';
const ACTIVE_USER_KEY = 'rim_ai_active_user_v1';
const CUSTOMIZATION_PREFIX = 'rim_ai_custom_prefs_v1_';

async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}:rimai-auth-v1`);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSalt(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function loadUsersDb(): StoredUserRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(USERS_DB_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveUsersDb(users: StoredUserRecord[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(USERS_DB_KEY, JSON.stringify(users));
  } catch {
    // ignore storage quota errors
  }
}

export function loadActiveUser(): RimAIUser | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RimAIUser>;
    if (typeof parsed.email === 'string' && typeof parsed.name === 'string' && typeof parsed.id === 'string') {
      return {
        id: parsed.id,
        name: parsed.name,
        email: parsed.email,
        createdAt: parsed.createdAt || new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function logoutUser(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(ACTIVE_USER_KEY);
  } catch {
    // ignore
  }
}

export async function registerUser(
  name: string,
  email: string,
  password: string
): Promise<{ ok: true; user: RimAIUser } | { ok: false; error: string }> {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (cleanName.length < 2) {
    return { ok: false, error: 'Ad Soyad en az 2 karakter olmalıdır.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Geçerli bir e-posta adresi gir.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Şifre en az 6 karakter olmalıdır.' };
  }

  const db = loadUsersDb();
  if (db.some((u) => u.email === cleanEmail)) {
    return { ok: false, error: 'Bu e-posta zaten kayıtlı. Giriş Yap sekmesini kullan.' };
  }

  const salt = generateSalt();
  const passwordHash = await hashPassword(password, salt);
  const record: StoredUserRecord = {
    id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    email: cleanEmail,
    createdAt: new Date().toISOString(),
    salt,
    passwordHash,
  };

  saveUsersDb([...db, record]);
  const publicUser: RimAIUser = {
    id: record.id,
    name: record.name,
    email: record.email,
    createdAt: record.createdAt,
  };
  window.localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(publicUser));
  return { ok: true, user: publicUser };
}

export async function loginUser(
  email: string,
  password: string
): Promise<{ ok: true; user: RimAIUser } | { ok: false; error: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !password) {
    return { ok: false, error: 'E-posta ve şifreni gir.' };
  }

  const db = loadUsersDb();
  const found = db.find((u) => u.email === cleanEmail);
  if (!found) {
    return { ok: false, error: 'Bu e-posta ile kayıtlı hesap bulunamadı. Önce Kayıt Ol.' };
  }

  const computedHash = await hashPassword(password, found.salt);
  if (computedHash !== found.passwordHash) {
    return { ok: false, error: 'Şifre hatalı. Tekrar dene.' };
  }

  const publicUser: RimAIUser = {
    id: found.id,
    name: found.name,
    email: found.email,
    createdAt: found.createdAt,
  };
  window.localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(publicUser));
  return { ok: true, user: publicUser };
}

export function isUserAdmin(user: RimAIUser | null): boolean {
  return Boolean(user && isAuthorizedAdminEmail(user.email));
}

export function loadRimAICustomization(userEmail?: string | null): RimAICustomization {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_RIMAI_CUSTOMIZATION };
  }
  const key = `${CUSTOMIZATION_PREFIX}${(userEmail || 'guest').toLowerCase()}`;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return { ...DEFAULT_RIMAI_CUSTOMIZATION };
    const parsed = JSON.parse(raw) as Partial<RimAICustomization>;
    return {
      powerMode:
        parsed.powerMode === 'fast' || parsed.powerMode === 'deep' ? parsed.powerMode : 'balanced',
      tone:
        parsed.tone === 'professional' ||
        parsed.tone === 'friendly' ||
        parsed.tone === 'concise' ||
        parsed.tone === 'technical'
          ? parsed.tone
          : 'natural',
      verbosity:
        parsed.verbosity === 'short' || parsed.verbosity === 'detailed'
          ? parsed.verbosity
          : 'medium',
      memoryEnabled: typeof parsed.memoryEnabled === 'boolean' ? parsed.memoryEnabled : true,
      micButtonEnabled: typeof parsed.micButtonEnabled === 'boolean' ? parsed.micButtonEnabled : false,
      customInstruction:
        typeof parsed.customInstruction === 'string' ? parsed.customInstruction.slice(0, 600) : '',
    };
  } catch {
    return { ...DEFAULT_RIMAI_CUSTOMIZATION };
  }
}

export function saveRimAICustomization(
  prefs: RimAICustomization,
  userEmail?: string | null
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const key = `${CUSTOMIZATION_PREFIX}${(userEmail || 'guest').toLowerCase()}`;
  try {
    window.localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function buildCustomizationPrompt(
  prefs: RimAICustomization,
  userName?: string | null
): string {
  const parts: string[] = [];

  if (userName?.trim()) {
    parts.push(`Konuştuğun kullanıcının adı: ${userName.trim()}.`);
  }

  switch (prefs.powerMode) {
    case 'fast':
      parts.push('Hızlı mod: Doğrudan sonuca odaklan, gereksiz uzatma yapma.');
      break;
    case 'deep':
      parts.push(
        'Derin/Pro güçlendirme modu: Soruyu tüm yönleriyle analiz et, adım adım ve yüksek kaliteyle açıkla.'
      );
      break;
    default:
      parts.push('Dengeli mod: Hem akıcı hem anlaşılır ve net yanıt ver.');
  }

  switch (prefs.tone) {
    case 'professional':
      parts.push('Üslup: Profesyonel, ciddi ve yapılandırılmış.');
      break;
    case 'friendly':
      parts.push('Üslup: Sıcak, samimi ve arkadaşça.');
      break;
    case 'concise':
      parts.push('Üslup: Çok kısa, maddeli ve doğrudan.');
      break;
    case 'technical':
      parts.push('Üslup: Teknik, mühendislik ve kod odaklı, kesin terimlerle.');
      break;
    default:
      parts.push('Üslup: Doğal ve akıcı.');
  }

  if (prefs.verbosity === 'short') {
    parts.push('Yanıt uzunluğu: Kısa (1-3 cümle veya kısa maddeler).');
  } else if (prefs.verbosity === 'detailed') {
    parts.push('Yanıt uzunluğu: Detaylı ve kapsamlı.');
  }

  if (prefs.customInstruction.trim()) {
    parts.push(`Kullanıcının özel tercihi: ${prefs.customInstruction.trim()}`);
  }

  return parts.join(' ');
}
