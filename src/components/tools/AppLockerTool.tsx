import { useEffect, useState } from 'react';
import { Check, KeyRound, Lock, ShieldCheck, Timer, Unlock } from 'lucide-react';
import {
  hashPin,
  loadAppLockState,
  saveAppLockState,
  type AppLockState,
} from '../../core/systemShield';

const FOCUS_PRESETS = [15, 25, 45, 60];

export function AppLockerTool() {
  const [state, setState] = useState<AppLockState>(() => loadAppLockState());
  const [pinDraft, setPinDraft] = useState('');
  const [pinNotice, setPinNotice] = useState<string | null>(null);

  useEffect(() => {
    saveAppLockState(state);
  }, [state]);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinDraft.trim().length < 4) {
      setPinNotice('PIN en az 4 haneli olmalıdır.');
      return;
    }
    const hashed = await hashPin(pinDraft);
    setState((prev) => ({ ...prev, pinHash: hashed }));
    setPinDraft('');
    setPinNotice('PIN SHA-256 ile güvenle kaydedildi.');
    window.setTimeout(() => setPinNotice(null), 2000);
  };

  const handleToggleAppLock = (id: string) => {
    setState((prev) => ({
      ...prev,
      apps: prev.apps.map((app) => (app.id === id ? { ...app, locked: !app.locked } : app)),
    }));
  };

  const lockedCount = state.apps.filter((a) => a.locked).length;

  return (
    <div className="flex flex-col gap-3">
      {/* PIN Setup */}
      <form
        onSubmit={handleSavePin}
        className="rounded-2xl border border-white/15 bg-white/10 p-3 flex flex-col gap-2"
      >
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-white">
            <KeyRound className="h-3.5 w-3.5 text-amber-300" />
            Kilit PIN Kodu
          </span>
          <span className="text-[10px] text-emerald-200">
            {state.pinHash ? 'PIN Tanımlı' : 'Tanımlanmadı'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="password"
            inputMode="numeric"
            value={pinDraft}
            onChange={(e) => setPinDraft(e.target.value)}
            placeholder={state.pinHash ? 'Yeni PIN belirle...' : 'En az 4 haneli PIN'}
            aria-label="Uygulama kilidi PIN kodu"
            className="min-w-0 flex-1 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-amber-300/40 bg-amber-400/20 px-3 text-xs font-semibold text-white hover:bg-amber-400/30"
          >
            <Check className="h-3.5 w-3.5" />
            Kaydet
          </button>
        </div>
        {pinNotice && <p className="text-[10px] text-sky-200">{pinNotice}</p>}
      </form>

      {/* Focus Timer Mode */}
      <div className="rounded-2xl border border-white/15 bg-white/10 p-3">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-white">
            <Timer className="h-3.5 w-3.5 text-sky-300" />
            Odak Kilidi (Süreli)
          </span>
          {state.focusModeMinutes && (
            <button
              type="button"
              onClick={() => setState((prev) => ({ ...prev, focusModeMinutes: null }))}
              className="text-[10px] text-rose-200 hover:underline"
            >
              Durdur
            </button>
          )}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {FOCUS_PRESETS.map((min) => {
            const active = state.focusModeMinutes === min;
            return (
              <button
                key={min}
                type="button"
                onClick={() =>
                  setState((prev) => ({
                    ...prev,
                    focusModeMinutes: active ? null : min,
                  }))
                }
                className={`rounded-xl border py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-sky-300/45 bg-sky-400/25 text-white'
                    : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/15'
                }`}
              >
                {min} dk
              </button>
            );
          })}
        </div>
      </div>

      {/* App List */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-1 text-[11px] text-white/65">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            Kilitli Uygulamalar ({lockedCount}/{state.apps.length})
          </span>
          <span>Android / Windows</span>
        </div>

        {state.apps.map((app) => (
          <button
            key={app.id}
            type="button"
            onClick={() => handleToggleAppLock(app.id)}
            className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 text-left transition-all ${
              app.locked
                ? 'border-amber-300/40 bg-amber-400/15'
                : 'border-white/15 bg-white/10 hover:bg-white/15'
            }`}
          >
            <div>
              <div className="text-xs font-semibold text-white">{app.name}</div>
              <div className="text-[10px] font-mono text-white/50">{app.packageHint}</div>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                app.locked
                  ? 'border-amber-300/45 bg-amber-400/25 text-amber-100'
                  : 'border-white/15 bg-white/5 text-white/60'
              }`}
            >
              {app.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              {app.locked ? 'Kilitli' : 'Açık'}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
