import { useEffect, useState } from 'react';
import { Check, Copy, Plus, Shield, ShieldAlert, Trash2 } from 'lucide-react';
import {
  generateHostsExport,
  loadAdBlockState,
  saveAdBlockState,
  type AdBlockState,
} from '../../core/systemShield';

export function AdBlockerTool() {
  const [state, setState] = useState<AdBlockState>(() => loadAdBlockState());
  const [domainInput, setDomainInput] = useState('');
  const [copiedHosts, setCopiedHosts] = useState(false);

  useEffect(() => {
    saveAdBlockState(state);
  }, [state]);

  const handleAddDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = domainInput.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
    if (!clean || !clean.includes('.')) return;
    if (!state.customDomains.includes(clean)) {
      setState((prev) => ({ ...prev, customDomains: [clean, ...prev.customDomains] }));
    }
    setDomainInput('');
  };

  const handleRemoveDomain = (domain: string) => {
    setState((prev) => ({
      ...prev,
      customDomains: prev.customDomains.filter((d) => d !== domain),
    }));
  };

  const handleCopyHosts = async () => {
    try {
      await navigator.clipboard.writeText(generateHostsExport(state));
      setCopiedHosts(true);
      window.setTimeout(() => setCopiedHosts(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Master Shield Toggle */}
      <button
        type="button"
        onClick={() => setState((prev) => ({ ...prev, enabled: !prev.enabled }))}
        className={`flex items-center justify-between rounded-2xl border p-3.5 text-left transition-all ${
          state.enabled
            ? 'border-emerald-300/40 bg-emerald-500/15'
            : 'border-white/15 bg-white/10 opacity-75'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {state.enabled ? (
            <Shield className="h-5 w-5 text-emerald-300" />
          ) : (
            <ShieldAlert className="h-5 w-5 text-white/55" />
          )}
          <div>
            <div className="text-xs font-semibold text-white">
              {state.enabled ? 'Reklam Kalkanı Aktif' : 'Reklam Kalkanı Kapalı'}
            </div>
            <div className="text-[10px] text-white/65">
              Android Yerel VPN DNS · Windows Hosts Kural Listesi
            </div>
          </div>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
            state.enabled ? 'bg-emerald-400/25 text-emerald-100' : 'bg-white/10 text-white/60'
          }`}
        >
          {state.enabled ? 'AÇIK' : 'KAPALI'}
        </span>
      </button>

      {/* Filter Categories */}
      <div className="flex flex-col gap-1.5 rounded-2xl border border-white/15 bg-white/10 p-3">
        {[
          { key: 'blockAds' as const, label: 'Uygulama & Web Reklamları' },
          { key: 'blockTrackers' as const, label: 'Veri Takipçileri (Trackers)' },
          { key: 'blockMalware' as const, label: 'Zararlı / Oltalama Alan Adları' },
        ].map((item) => (
          <label
            key={item.key}
            className="flex cursor-pointer items-center justify-between py-1 text-xs text-white/90"
          >
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={state[item.key]}
              onChange={(e) =>
                setState((prev) => ({ ...prev, [item.key]: e.target.checked }))
              }
              className="h-4 w-4 accent-emerald-400 cursor-pointer"
            />
          </label>
        ))}
      </div>

      {/* Custom Domain Blocker */}
      <form onSubmit={handleAddDomain} className="flex items-center gap-1.5">
        <input
          type="text"
          value={domainInput}
          onChange={(e) => setDomainInput(e.target.value)}
          placeholder="Engellenecek domain (ör. ads.site.com)"
          aria-label="Engellenecek alan adı"
          className="min-w-0 flex-1 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Domain ekle"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/20 text-white hover:bg-white/30"
        >
          <Plus className="h-4 w-4" />
        </button>
      </form>

      {/* Blocked Domain List */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-1 text-[11px] text-white/65">
          <span>Özel Engelli Alan Adları ({state.customDomains.length})</span>
          <button
            type="button"
            onClick={handleCopyHosts}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] text-white/90 hover:bg-white/20"
          >
            {copiedHosts ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
            {copiedHosts ? 'Kopyalandı' : 'Hosts Dışa Aktar'}
          </button>
        </div>
        {state.customDomains.map((domain) => (
          <div
            key={domain}
            className="flex items-center justify-between rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs"
          >
            <span className="truncate font-mono text-white/90">{domain}</span>
            <button
              type="button"
              onClick={() => handleRemoveDomain(domain)}
              aria-label={`${domain} engelini kaldır`}
              className="text-white/55 hover:text-rose-200"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
