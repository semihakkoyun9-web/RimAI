import { useState } from 'react';
import { Check, Copy, Link2Off, ShieldCheck } from 'lucide-react';
import { cleanTrackingUrl, type LinkCleanResult } from '../../core/privacyTools';

export function LinkCleanerTool() {
  const [rawUrl, setRawUrl] = useState('');
  const [result, setResult] = useState<LinkCleanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleClean = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const cleaned = cleanTrackingUrl(rawUrl);
      setResult(cleaned);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Link temizlenemedi.');
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.cleanUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={handleClean} className="flex flex-col gap-2">
        <label htmlFor="link-cleaner-input" className="text-xs font-medium text-white/75">
          Takipçili linki yapıştır (Instagram, YouTube, X, Alışveriş)
        </label>
        <textarea
          id="link-cleaner-input"
          rows={3}
          value={rawUrl}
          onChange={(e) => setRawUrl(e.target.value)}
          placeholder="https://youtube.com/watch?v=...&si=...&utm_source=..."
          className="w-full resize-none rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2.5 font-mono text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
        />
        <button
          type="submit"
          className="min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-sky-300/40 bg-sky-400/20 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-400/30"
        >
          <Link2Off className="h-4 w-4" />
          Takipçileri Temizle
        </button>
      </form>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-300/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
          {error}
        </div>
      )}

      {result && (
        <div className="rounded-2xl border border-emerald-300/30 bg-emerald-500/10 p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-100">
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              {result.hadTrackers
                ? `${result.removedParams.length} takipçi silindi`
                : 'Link zaten temiz'}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] text-white hover:bg-white/20"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </button>
          </div>

          <p className="break-all rounded-xl border border-white/15 bg-black/25 p-2.5 font-mono text-[11px] text-white/95">
            {result.cleanUrl}
          </p>

          {result.removedParams.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {result.removedParams.map((p) => (
                <span
                  key={p}
                  className="rounded-full border border-rose-300/30 bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] text-rose-100"
                >
                  -{p}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
