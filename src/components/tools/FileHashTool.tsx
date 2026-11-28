import { useRef, useState } from 'react';
import { Check, Copy, FileCheck2, FileUp, ShieldAlert, ShieldCheck } from 'lucide-react';
import { computeBufferHash } from '../../core/privacyTools';

interface FileHashResult {
  fileName: string;
  sizeBytes: number;
  sha256: string;
  sha1: string;
}

export function FileHashTool() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<FileHashResult | null>(null);
  const [expectedHash, setExpectedHash] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const [sha256, sha1] = await Promise.all([
        computeBufferHash(buffer, 'SHA-256'),
        computeBufferHash(buffer, 'SHA-1'),
      ]);
      setResult({
        fileName: file.name,
        sizeBytes: file.size,
        sha256,
        sha1,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (val: string, tag: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(tag);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      // ignore
    }
  };

  const normalizedExpected = expectedHash.trim().toLowerCase();
  const isMatch =
    Boolean(result && normalizedExpected) &&
    (result!.sha256 === normalizedExpected || result!.sha1 === normalizedExpected);

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Hash hesaplanacak dosya seç"
      />

      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/25 bg-white/10 px-4 py-6 text-center">
        <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-2xl border border-sky-300/30 bg-sky-400/15">
          <FileCheck2 className="h-5 w-5 text-sky-300" />
        </div>
        <p className="text-xs font-semibold text-white">Dosya Bütünlük & Hash Doğrulayıcı</p>
        <p className="mt-1 text-[11px] text-white/60">
          İndirdiğin APK, ZIP veya PDF dosyasının SHA-256 parmak izini hesaplayıp değiştirilip değiştirilmediğini doğrula.
        </p>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy}
          className="mt-3 min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-sky-300/40 bg-sky-400/20 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-400/30 disabled:opacity-50"
        >
          <FileUp className="h-3.5 w-3.5" />
          {busy ? 'Hesaplanıyor...' : 'Dosya Seç'}
        </button>
      </div>

      {result && (
        <div className="flex flex-col gap-2.5">
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3 flex flex-col gap-2">
            <div className="truncate text-xs font-semibold text-white">{result.fileName}</div>

            <div className="rounded-xl border border-white/15 bg-black/25 p-2">
              <div className="mb-1 flex items-center justify-between text-[10px] text-white/60">
                <span>SHA-256</span>
                <button
                  type="button"
                  onClick={() => handleCopy(result.sha256, '256')}
                  className="inline-flex items-center gap-1 text-white/85 hover:text-white"
                >
                  {copied === '256' ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                  {copied === '256' ? 'Kopyalandı' : 'Kopyala'}
                </button>
              </div>
              <p className="break-all font-mono text-[10px] text-sky-100">{result.sha256}</p>
            </div>

            <div className="rounded-xl border border-white/15 bg-black/25 p-2">
              <div className="mb-1 flex items-center justify-between text-[10px] text-white/60">
                <span>SHA-1</span>
                <button
                  type="button"
                  onClick={() => handleCopy(result.sha1, '1')}
                  className="inline-flex items-center gap-1 text-white/85 hover:text-white"
                >
                  {copied === '1' ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                  {copied === '1' ? 'Kopyalandı' : 'Kopyala'}
                </button>
              </div>
              <p className="break-all font-mono text-[10px] text-white/80">{result.sha1}</p>
            </div>
          </div>

          <div>
            <label htmlFor="expected-hash" className="mb-1 block text-[11px] text-white/70">
              Resmi SHA-256 / SHA-1 ile Karşılaştır (isteğe bağlı)
            </label>
            <input
              id="expected-hash"
              type="text"
              value={expectedHash}
              onChange={(e) => setExpectedHash(e.target.value)}
              placeholder="Karşılaştırılacak hash değerini yapıştır..."
              className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 font-mono text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
            />
          </div>

          {normalizedExpected && (
            <div
              className={`flex items-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold ${
                isMatch
                  ? 'border-emerald-300/40 bg-emerald-500/15 text-emerald-100'
                  : 'border-rose-300/40 bg-rose-500/15 text-rose-100'
              }`}
            >
              {isMatch ? (
                <>
                  <ShieldCheck className="h-4 w-4 text-emerald-300" />
                  Eşleşti! Dosya orijinal ve güvenli.
                </>
              ) : (
                <>
                  <ShieldAlert className="h-4 w-4 text-rose-300" />
                  Eşleşmedi! Dosya değiştirilmiş veya bozuk olabilir.
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
