import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  onSnapshot,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import type { RimAICustomization, RimAIUser } from './userAuth';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};

// Public Firebase Web SDK config for RimAI (rimai-42a32); env vars override if provided.
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY?.trim() || 'AIzaSyCIrT3cLGJCH8obJLGv6l1sGpkZzKhdaeg',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || 'rimai-42a32.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID?.trim() || 'rimai-42a32',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || 'rimai-42a32.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || '749073435557',
  appId: env.VITE_FIREBASE_APP_ID?.trim() || '1:749073435557:web:d694f3ca5652f14ff1b64c',
};

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

function ensureFirebase(): { auth: Auth; db: Firestore } | null {
  if (!isFirebaseConfigured()) return null;
  if (!appInstance) {
    appInstance = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    authInstance = getAuth(appInstance);
    dbInstance = getFirestore(appInstance);
  }
  return authInstance && dbInstance ? { auth: authInstance, db: dbInstance } : null;
}

function mapFirebaseUser(fbUser: FirebaseUser): RimAIUser {
  return {
    id: fbUser.uid,
    name: fbUser.displayName || fbUser.email?.split('@')[0] || 'RimAI Kullanıcısı',
    email: (fbUser.email || '').toLowerCase(),
    createdAt: fbUser.metadata.creationTime || new Date().toISOString(),
  };
}

export function subscribeFirebaseAuth(callback: (user: RimAIUser | null) => void): () => void {
  const fb = ensureFirebase();
  if (!fb) return () => {};
  return onAuthStateChanged(fb.auth, (fbUser) => {
    callback(fbUser ? mapFirebaseUser(fbUser) : null);
  });
}

export async function firebaseRegister(
  name: string,
  email: string,
  password: string
): Promise<{ ok: true; user: RimAIUser } | { ok: false; error: string }> {
  const fb = ensureFirebase();
  if (!fb) return { ok: false, error: 'Firebase bağlantısı başlatılamadı.' };
  try {
    const cred = await createUserWithEmailAndPassword(fb.auth, email.trim(), password);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
    return {
      ok: true,
      user: {
        id: cred.user.uid,
        name: name.trim() || cred.user.email?.split('@')[0] || 'Kullanıcı',
        email: (cred.user.email || email).toLowerCase(),
        createdAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Kayıt başarısız.';
    if (msg.includes('email-already-in-use')) {
      return { ok: false, error: 'Bu e-posta zaten kayıtlı. Giriş Yap sekmesini kullan.' };
    }
    if (msg.includes('weak-password')) {
      return { ok: false, error: 'Şifre en az 6 karakter olmalıdır.' };
    }
    if (msg.includes('operation-not-allowed')) {
      return { ok: false, error: 'Firebase Authentication içinde Email/Password girişini etkinleştir.' };
    }
    return { ok: false, error: msg };
  }
}

export async function firebaseLogin(
  email: string,
  password: string
): Promise<{ ok: true; user: RimAIUser } | { ok: false; error: string }> {
  const fb = ensureFirebase();
  if (!fb) return { ok: false, error: 'Firebase bağlantısı başlatılamadı.' };
  try {
    const cred = await signInWithEmailAndPassword(fb.auth, email.trim(), password);
    return { ok: true, user: mapFirebaseUser(cred.user) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Giriş başarısız.';
    if (
      msg.includes('invalid-credential') ||
      msg.includes('wrong-password') ||
      msg.includes('user-not-found')
    ) {
      return { ok: false, error: 'E-posta veya şifre hatalı.' };
    }
    return { ok: false, error: msg };
  }
}

export async function firebaseGoogleLogin(): Promise<
  { ok: true; user: RimAIUser } | { ok: false; error: string }
> {
  const fb = ensureFirebase();
  if (!fb) return { ok: false, error: 'Firebase bağlantısı başlatılamadı.' };
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(fb.auth, provider);
    return { ok: true, user: mapFirebaseUser(cred.user) };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Google girişi iptal edildi.';
    if (msg.includes('unauthorized-domain')) {
      return {
        ok: false,
        error: 'Firebase Authentication -> Settings -> Authorized domains kısmına rimai-lime.vercel.app ekle.',
      };
    }
    if (msg.includes('popup-closed-by-user')) {
      return { ok: false, error: 'Google giriş penceresi kapatıldı.' };
    }
    return { ok: false, error: msg };
  }
}

export async function firebaseLogout(): Promise<void> {
  const fb = ensureFirebase();
  if (!fb) return;
  await signOut(fb.auth);
}

export interface CloudUserPayload {
  threads?: unknown[];
  customization?: RimAICustomization;
  memories?: string[];
  updatedAt?: number;
}

export async function loadCloudUserData(uid: string): Promise<CloudUserPayload | null> {
  const fb = ensureFirebase();
  if (!fb || !uid) return null;
  try {
    const snap = await getDoc(doc(fb.db, 'rimai_users', uid));
    if (!snap.exists()) return null;
    return snap.data() as CloudUserPayload;
  } catch {
    return null;
  }
}

export function subscribeCloudUserData(
  uid: string,
  onData: (payload: CloudUserPayload | null) => void,
  onError?: (errMsg: string) => void
): () => void {
  const fb = ensureFirebase();
  if (!fb || !uid) return () => {};
  return onSnapshot(
    doc(fb.db, 'rimai_users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as CloudUserPayload) : null);
    },
    (err) => {
      onError?.(err.message || 'Bulut okuma izni hatası');
    }
  );
}

function stripUndefinedDeep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function saveCloudUserData(
  uid: string,
  payload: CloudUserPayload
): Promise<{ ok: boolean; updatedAt?: number; error?: string }> {
  const fb = ensureFirebase();
  if (!fb || !uid) return { ok: false };
  try {
    const cleanThreads = Array.isArray(payload.threads)
      ? payload.threads.slice(0, 35).map((t) => {
          const thread = t as { messages?: Array<Record<string, unknown>> };
          return {
            ...thread,
            messages: Array.isArray(thread.messages)
              ? thread.messages.slice(-40).map((m) => {
                  const copy = { ...m };
                  delete copy.attachmentPreviewUrl;
                  if (
                    typeof copy.generatedImageUrl === 'string' &&
                    copy.generatedImageUrl.startsWith('data:') &&
                    copy.generatedImageUrl.length > 60000
                  ) {
                    delete copy.generatedImageUrl;
                  }
                  return copy;
                })
              : [],
          };
        })
      : undefined;

    const nowTs = Date.now();
    // Firestore rejects any nested `undefined` field values (e.g. attachmentName: undefined)
    const sanitizedDoc = stripUndefinedDeep({
      ...(cleanThreads ? { threads: cleanThreads } : {}),
      ...(payload.customization ? { customization: payload.customization } : {}),
      ...(payload.memories ? { memories: payload.memories.slice(0, 40) } : {}),
      updatedAt: nowTs,
    });

    await setDoc(doc(fb.db, 'rimai_users', uid), sanitizedDoc, { merge: true });
    return { ok: true, updatedAt: nowTs };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Bulut kaydetme hatası',
    };
  }
}
