import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Save,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  decryptNote,
  encryptNote,
  loadSavedVaultEntries,
  MAX_VAULT_ENTRIES,
  saveVaultEntries,
  type SavedVaultEntry,
} from '../../core/cryptoVault';

type VaultMode = 'encrypt' | 'decrypt';

export function CryptoVaultTool() {
  const [mode, setMode] = useState<VaultMode>('encrypt');
  const [noteTitle, setNoteTitle] = useState('');
  const [inputText, setInputText] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [outputText, setOutputText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [entries, setEntries] = useState<SavedVaultEntry[]>(() => loadSavedVaultEntries());

  useEffect(() => {
    saveVaultEntries(entries);
  }, [entries]);

  const handleSwitchMode = (nextMode: VaultMode) => {
    setMode(nextMode);
    setError(null);
    setOutputText('');
    setSavedNotice(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedNotice(false);
    setBusy(true);

    try {
      if (mode === 'encrypt') {
        const encrypted = await encryptNote(inputText, password);
        setOutputText(encrypted);
      } else {
        const decrypted = await decryptNote(inputText, password);
        setOutputText(decrypted);
      }
    } catch (err) {
      setOutputText('');
      setError(err instanceof Error ? err.message : 'İşlem başarısız oldu.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!outputText) return;
    try {
      await navigator.clipboard.writeText(outputText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSaveToVault = () => {
    if (!outputText || mode !== 'encrypt') return;
    if (entries.length >= MAX_VAULT_ENTRIES) {
      setError(`Kasa dolu (en fazla ${MAX_VAULT_ENTRIES} not). Yeni kayıt için eski bir notu silin.`);
      return;
    }
    const title = noteTitle.trim() || `Gizli Not #${entries.length + 1}`;
    const newEntry: SavedVaultEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      payload: outputText,
      createdAt: new Date().toLocaleString('tr-TR', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setEntries((prev) => [newEntry, ...prev]);
    setNoteTitle('');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleLoadEntry = (entry: SavedVaultEntry) => {
    setMode('decrypt');
    setInputText(entry.payload);
    setOutputText('');
    setError(null);
  };

  const handleDeleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Mode Segmented Control */}
      <div
        role="tablist"
        aria-label="Şifreli kasa modu"
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/15 bg-white/10 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'encrypt'}
          onClick={() => handleSwitchMode('encrypt')}
          className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
            mode === 'encrypt'
              ? 'bg-white/25 text-white shadow-sm'
              : 'text-white/70 hover:text-white'
          }`}
        >
          <Lock className="h-3.5 w-3.5" />
          Şifrele
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'decrypt'}
          onClick={() => handleSwitchMode('decrypt')}
          className={`min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
            mode === 'decrypt'
              ? 'bg-white/25 text-white shadow-sm'
              : 'text-white/70 hover:text-white'
          }`}
        >
          <Unlock className="h-3.5 w-3.5" />
          Çöz
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
        {mode === 'encrypt' && (
          <div>
            <label htmlFor="vault-title" className="mb-1 block text-xs font-medium text-white/75">
              Not başlığı (isteğe bağlı)
            </label>
            <input
              id="vault-title"
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Örn: API Anahtarları"
              className="w-full rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
            />
          </div>
        )}

        <div>
          <label htmlFor="vault-text" className="mb-1 block text-xs font-medium text-white/75">
            {mode === 'encrypt' ? 'Gizli not metni' : 'Şifreli veri (KASA1:...)'}
          </label>
          <textarea
            id="vault-text"
            rows={3}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              mode === 'encrypt'
                ? 'AES-256-GCM ile şifrelenecek notunuzu yazın...'
                : 'KASA1:... ile başlayan şifreli metni yapıştırın...'
            }
            className={`w-full resize-none rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-xs leading-relaxed text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none ${
              mode === 'decrypt' ? 'font-mono' : ''
            }`}
          />
        </div>

        <div>
          <label htmlFor="vault-password" className="mb-1 block text-xs font-medium text-white/75">
            Parola (PBKDF2 · AES-256-GCM)
          </label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/50" />
            <input
              id="vault-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="En az 4 karakter parola"
              autoComplete="off"
              className="w-full rounded-2xl border border-white/20 bg-white/10 py-2.5 pl-9 pr-10 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Parolayı gizle' : 'Parolayı göster'}
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-white/70 hover:text-white"
            >
              {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-white/30 bg-white/20 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-white/30 active:scale-[0.98] disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4" />
          {busy
            ? 'İşleniyor...'
            : mode === 'encrypt'
              ? 'AES-GCM ile Şifrele'
              : 'Şifreyi Çöz'}
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-300/35 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-100"
        >
          {error}
        </div>
      )}

      {outputText && (
        <div
          data-testid="vault-output"
          className="rounded-2xl border border-emerald-300/30 bg-emerald-500/10 p-3.5"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-100">
              {mode === 'encrypt' ? 'Şifrelenmiş Kasa Verisi' : 'Çözülmüş Not'}
            </span>
            <div className="flex items-center gap-1.5">
              {mode === 'encrypt' && (
                <button
                  type="button"
                  onClick={handleSaveToVault}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-[11px] text-white/90 hover:bg-white/20"
                >
                  {savedNotice ? (
                    <Check className="h-3 w-3 text-emerald-300" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  {savedNotice ? 'Kaydedildi' : 'Kasaya Kaydet'}
                </button>
              )}
              <button
                type="button"
                onClick={handleCopy}
                aria-label="Sonucu kopyala"
                className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-[11px] text-white/90 hover:bg-white/20"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Kopyalandı' : 'Kopyala'}
              </button>
            </div>
          </div>

          <p
            className={`break-all text-xs leading-relaxed text-white/95 ${
              mode === 'encrypt' ? 'font-mono text-[11px]' : ''
            }`}
          >
            {outputText}
          </p>
        </div>
      )}

      {/* Saved Encrypted Notes in Browser Storage */}
      {entries.length > 0 && (
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex items-center justify-between px-1 text-[11px] text-white/60">
            <span>Kayıtlı Şifreli Notlar ({entries.length})</span>
            <span>Yerel Tarayıcı</span>
          </div>
          <div className="flex flex-col gap-1.5">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 py-2"
              >
                <button
                  type="button"
                  onClick={() => handleLoadEntry(entry)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-xs font-medium text-white">{entry.title}</div>
                  <div className="truncate font-mono text-[10px] text-white/55">
                    {entry.createdAt} · {entry.payload.slice(0, 26)}…
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteEntry(entry.id)}
                  aria-label={`'${entry.title}' notunu sil`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white/60 transition-colors hover:bg-white/15 hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
