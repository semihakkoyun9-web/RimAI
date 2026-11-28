import { useState } from 'react';
import { Check, Copy, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  evaluatePasswordStrength,
  generateSecurePassword,
  type PasswordOptions,
} from '../../core/quickUtilities';

export function PasswordGeneratorTool() {
  const [opts, setOpts] = useState<PasswordOptions>({
    length: 16,
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
  });
  const [password, setPassword] = useState(() => generateSecurePassword({
    length: 16,
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
  }));
  const [copied, setCopied] = useState(false);

  const regenerate = (nextOpts = opts) => {
    setPassword(generateSecurePassword(nextOpts));
    setCopied(false);
  };

  const updateOpt = <K extends keyof PasswordOptions>(key: K, val: PasswordOptions[K]) => {
    const next = { ...opts, [key]: val };
    setOpts(next);
    regenerate(next);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  const strength = evaluatePasswordStrength(password);

  return (
    <div className="flex flex-col gap-3">
      {/* Generated Password Display */}
      <div className="rounded-2xl border border-white/20 bg-black/30 p-3.5">
        <div className="break-all font-mono text-sm font-semibold tracking-wide text-white">
          {password}
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            {strength.label}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => regenerate()}
              aria-label="Yeni parola üret"
              className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] text-white hover:bg-white/20"
            >
              <RefreshCw className="h-3 w-3" />
              Yenile
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-300/40 bg-sky-400/20 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-400/30"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </button>
          </div>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-300 via-emerald-300 to-sky-300 transition-all"
            style={{ width: `${strength.score}%` }}
          />
        </div>
      </div>

      {/* Length Slider */}
      <div className="rounded-2xl border border-white/15 bg-white/10 p-3">
        <div className="mb-1.5 flex items-center justify-between text-xs text-white/85">
          <span>Uzunluk</span>
          <span className="font-mono font-semibold">{opts.length} karakter</span>
        </div>
        <input
          type="range"
          min={8}
          max={32}
          value={opts.length}
          onChange={(e) => updateOpt('length', Number(e.target.value))}
          className="w-full accent-sky-300 cursor-pointer"
        />
      </div>

      {/* Character Toggles */}
      <div className="flex flex-col gap-1.5 rounded-2xl border border-white/15 bg-white/10 p-3">
        {[
          { key: 'uppercase' as const, label: 'Büyük Harfler (A–Z)' },
          { key: 'lowercase' as const, label: 'Küçük Harfler (a–z)' },
          { key: 'numbers' as const, label: 'Rakamlar (0–9)' },
          { key: 'symbols' as const, label: 'Semboller (!@#$...)' },
        ].map((item) => (
          <label
            key={item.key}
            className="flex cursor-pointer items-center justify-between py-1 text-xs text-white/90"
          >
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={opts[item.key]}
              onChange={(e) => updateOpt(item.key, e.target.checked)}
              className="h-4 w-4 accent-sky-300 cursor-pointer"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
