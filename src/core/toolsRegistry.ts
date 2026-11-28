import { getAppContextProfile, type AppContextId } from './appContext';

export type ToolId =
  | 'ad-blocker'
  | 'app-locker'
  | 'link-cleaner'
  | 'smart-clipboard'
  | 'notification-hub'
  | 'screen-zapper'
  | 'screen-recorder'
  | 'photo-blur'
  | 'exif-cleaner'
  | 'bg-remover'
  | 'image-converter'
  | 'color-palette'
  | 'voice-memo'
  | 'text-diff'
  | 'file-hash'
  | 'password-generator'
  | 'crypto-vault';

export interface ToolDefinition {
  id: ToolId;
  cardTitle: string;
  fullTitle: string;
  shortDescription: string;
  keywords: string[];
  alwaysActive?: boolean;
  modelId?: string;
}

export interface ContextualToolItem {
  tool: ToolDefinition;
  isActive: boolean;
  isAlwaysActive: boolean;
}

export const TOOLS_REGISTRY: ToolDefinition[] = [
  {
    id: 'ad-blocker',
    cardTitle: 'Reklam Kalkanı',
    fullTitle: 'Sistem Reklam & Takipçi Engelleyici',
    shortDescription: 'DNS/VPN reklam & takipçi engelle',
    keywords: ['reklam', 'adblock', 'engelle', 'dns', 'vpn', 'hosts', 'takipçi'],
    alwaysActive: true,
  },
  {
    id: 'app-locker',
    cardTitle: 'Uygulama Kilidi',
    fullTitle: 'Uygulama Kilidi & Odak Kalkanı',
    shortDescription: 'PIN kilidi ve süreli odak modu',
    keywords: ['kilit', 'uygulama', 'pin', 'odak', 'focus', 'whatsapp', 'gizlilik'],
    alwaysActive: true,
  },
  {
    id: 'link-cleaner',
    cardTitle: 'Link Temizleyici',
    fullTitle: 'Link Takipçi Temizleyici',
    shortDescription: 'UTM, fbclid, igsh takipçilerini sil',
    keywords: ['link', 'url', 'takipçi', 'utm', 'temizle', 'gizlilik', 'instagram', 'youtube'],
    alwaysActive: true,
  },
  {
    id: 'smart-clipboard',
    cardTitle: 'Akıllı Pano',
    fullTitle: 'Akıllı Pano',
    shortDescription: 'IBAN, link, kod otomatik grupla',
    keywords: ['pano', 'clipboard', 'iban', 'link', 'kopyala', 'yapıştır', 'kod'],
    alwaysActive: true,
  },
  {
    id: 'notification-hub',
    cardTitle: 'Bildirim Kalkanı',
    fullTitle: 'Akıllı Bildirim Kalkanı',
    shortDescription: 'Spam sustur & rahatsız etme',
    keywords: ['bildirim', 'sustur', 'dnd', 'spam', 'rahatsız etme', 'oyun'],
  },
  {
    id: 'screen-zapper',
    cardTitle: 'Ekrandan Sil',
    fullTitle: 'Ekrandan Öğe Silici',
    shortDescription: 'Dokunulan öğeyi ekrandan gizle',
    keywords: ['sil', 'gizle', 'zapper', 'reklam', 'youtube', 'ekran', 'odak'],
  },
  {
    id: 'screen-recorder',
    cardTitle: 'Ekran Kaydı',
    fullTitle: 'Ekran & Video Kaydedici',
    shortDescription: 'Ekranı WebM video kaydet',
    keywords: ['ekran', 'kayıt', 'video', 'kaydedici', 'oyun', 'klip', 'webm'],
  },
  {
    id: 'photo-blur',
    cardTitle: 'Bilgi Sansürle',
    fullTitle: 'Hassas Bilgi Sansürleyici',
    shortDescription: 'IBAN, yüz ve metni pikselleştir',
    keywords: ['sansür', 'blur', 'gizle', 'iban', 'ekran görüntüsü', 'piksel', 'gizlilik'],
  },
  {
    id: 'exif-cleaner',
    cardTitle: 'EXIF Temizle',
    fullTitle: 'Fotoğraf Konum & EXIF Temizleyici',
    shortDescription: 'Gizli GPS ve cihaz bilgisini sil',
    keywords: ['exif', 'gps', 'konum', 'fotoğraf', 'gizlilik', 'meta', 'temizle'],
  },
  {
    id: 'bg-remover',
    cardTitle: 'Arka Plan',
    fullTitle: 'Arka Plan Silici',
    shortDescription: 'Arka planı şeffaf sil (MODNet)',
    keywords: ['arka plan', 'silici', 'png', 'şeffaf', 'görsel', 'fotoğraf', 'modnet'],
    modelId: 'Xenova/modnet',
  },
  {
    id: 'image-converter',
    cardTitle: 'Görsel Sıkıştır',
    fullTitle: 'Görsel Sıkıştır & Dönüştür',
    shortDescription: 'WebP / JPG / PNG boyut küçült',
    keywords: ['görsel', 'sıkıştır', 'webp', 'jpg', 'png', 'dönüştür', 'boyut'],
  },
  {
    id: 'color-palette',
    cardTitle: 'Renk Paleti',
    fullTitle: 'Görselden Renk Paleti',
    shortDescription: 'Fotoğraftan HEX kodları çıkar',
    keywords: ['renk', 'palet', 'hex', 'rgb', 'tasarım', 'galeri', 'fotoğraf'],
  },
  {
    id: 'voice-memo',
    cardTitle: 'Sesli Not',
    fullTitle: 'Hızlı Sesli Not Kaydedici',
    shortDescription: 'Mikrofonla sesli not kaydet',
    keywords: ['ses', 'mikrofon', 'not', 'kayıt', 'audio', 'sesli'],
  },
  {
    id: 'text-diff',
    cardTitle: 'Metin Farkı',
    fullTitle: 'Metin & Sözleşme Karşılaştırıcı',
    shortDescription: 'İki metin arasındaki farkları bul',
    keywords: ['fark', 'diff', 'karşılaştır', 'sözleşme', 'metin', 'kod'],
  },
  {
    id: 'file-hash',
    cardTitle: 'Dosya Doğrula',
    fullTitle: 'Dosya Güvenlik & Hash Doğrulayıcı',
    shortDescription: 'APK/ZIP SHA-256 bütünlük kontrolü',
    keywords: ['hash', 'sha256', 'sha1', 'apk', 'güvenlik', 'doğrula', 'dosya'],
  },
  {
    id: 'password-generator',
    cardTitle: 'Parola Üretici',
    fullTitle: 'Güçlü Parola Üretici',
    shortDescription: 'Kriptografik güvenli şifre üret',
    keywords: ['parola', 'şifre', 'üret', 'güvenlik', 'random', 'password'],
  },
  {
    id: 'crypto-vault',
    cardTitle: 'Şifreli Kasa',
    fullTitle: 'Şifreli Not Kasası',
    shortDescription: 'AES-256-GCM şifreli not',
    keywords: ['şifre', 'kasa', 'not', 'aes', 'gcm', 'güvenlik', 'kripto', 'hesap'],
  },
];

export function filterTools(query: string): ToolDefinition[] {
  const normalizedQuery = query.trim().toLocaleLowerCase('tr-TR');
  if (!normalizedQuery) return TOOLS_REGISTRY;

  return TOOLS_REGISTRY.filter((tool) => {
    const haystack = [
      tool.cardTitle,
      tool.fullTitle,
      tool.shortDescription,
      ...tool.keywords,
    ]
      .join(' ')
      .toLocaleLowerCase('tr-TR');

    return haystack.includes(normalizedQuery);
  });
}

export function getContextualTools(
  query: string,
  activeAppId: AppContextId
): ContextualToolItem[] {
  const matched = filterTools(query);
  const profile = getAppContextProfile(activeAppId);
  const isGeneral = activeAppId === 'general';

  const items: ContextualToolItem[] = matched.map((tool) => {
    const isAlwaysActive = Boolean(tool.alwaysActive);
    const isAppTool = profile.activeToolIds.includes(tool.id);
    return {
      tool,
      isActive: isGeneral || isAlwaysActive || isAppTool,
      isAlwaysActive,
    };
  });

  return items.sort((a, b) => {
    if (a.isActive !== b.isActive) {
      return a.isActive ? -1 : 1;
    }
    const aAppIdx = profile.activeToolIds.indexOf(a.tool.id);
    const bAppIdx = profile.activeToolIds.indexOf(b.tool.id);
    const aScore = aAppIdx !== -1 ? aAppIdx : a.isAlwaysActive ? 50 : 999;
    const bScore = bAppIdx !== -1 ? bAppIdx : b.isAlwaysActive ? 50 : 999;
    return aScore - bScore;
  });
}
