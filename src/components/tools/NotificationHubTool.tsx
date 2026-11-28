import { useEffect, useState } from 'react';
import { Bell, BellOff, Plus, X } from 'lucide-react';
import {
  loadNotifState,
  saveNotifState,
  type NotificationRuleState,
} from '../../core/systemShield';

export function NotificationHubTool() {
  const [state, setState] = useState<NotificationRuleState>(() => loadNotifState());
  const [keyword, setKeyword] = useState('');

  useEffect(() => {
    saveNotifState(state);
  }, [state]);

  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = keyword.trim().toLocaleLowerCase('tr-TR');
    if (!clean) return;
    if (!state.mutedKeywords.includes(clean)) {
      setState((prev) => ({ ...prev, mutedKeywords: [clean, ...prev.mutedKeywords] }));
    }
    setKeyword('');
  };

  const handleRemoveKeyword = (word: string) => {
    setState((prev) => ({
      ...prev,
      mutedKeywords: prev.mutedKeywords.filter((w) => w !== word),
    }));
  };

  return (
    <div className="flex flex-col gap-3">
      {/* DND Toggle */}
      <button
        type="button"
        onClick={() => setState((prev) => ({ ...prev, dndEnabled: !prev.dndEnabled }))}
        className={`flex items-center justify-between rounded-2xl border p-3.5 text-left transition-all ${
          state.dndEnabled
            ? 'border-violet-300/45 bg-violet-500/20'
            : 'border-white/15 bg-white/10 hover:bg-white/15'
        }`}
      >
        <div className="flex items-center gap-2.5">
          {state.dndEnabled ? (
            <BellOff className="h-5 w-5 text-violet-200" />
          ) : (
            <Bell className="h-5 w-5 text-white/75" />
          )}
          <div>
            <div className="text-xs font-semibold text-white">
              {state.dndEnabled ? 'Rahatsız Etme (Susturuldu)' : 'Bildirimler Normal'}
            </div>
            <div className="text-[10px] text-white/60">
              Oyun & Odak modunda gelen bildirimleri otomatik keser
            </div>
          </div>
        </div>
        <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white">
          {state.dndEnabled ? 'SESSİZ' : 'AÇIK'}
        </span>
      </button>

      {/* Rules */}
      <div className="flex flex-col gap-1.5 rounded-2xl border border-white/15 bg-white/10 p-3">
        <label className="flex cursor-pointer items-center justify-between py-1 text-xs text-white/90">
          <span>Kampanya / Spam Bildirimlerini Sustur</span>
          <input
            type="checkbox"
            checked={state.blockPromoSpam}
            onChange={(e) =>
              setState((prev) => ({ ...prev, blockPromoSpam: e.target.checked }))
            }
            className="h-4 w-4 accent-violet-300 cursor-pointer"
          />
        </label>
        <label className="flex cursor-pointer items-center justify-between py-1 text-xs text-white/90">
          <span>Silinen Bildirim Geçmişini Yerel Sakla</span>
          <input
            type="checkbox"
            checked={state.keepDeletedHistory}
            onChange={(e) =>
              setState((prev) => ({ ...prev, keepDeletedHistory: e.target.checked }))
            }
            className="h-4 w-4 accent-violet-300 cursor-pointer"
          />
        </label>
      </div>

      {/* Muted Keywords */}
      <form onSubmit={handleAddKeyword} className="flex items-center gap-1.5">
        <input
          type="text"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Susturulacak kelime ekle (ör. kampanya)"
          aria-label="Susturulacak bildirim kelimesi"
          className="min-w-0 flex-1 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Kelime ekle"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/20 text-white hover:bg-white/30"
        >
          <Plus className="h-4 w-4" />
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {state.mutedKeywords.map((word) => (
          <span
            key={word}
            className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] text-white/90"
          >
            {word}
            <button
              type="button"
              onClick={() => handleRemoveKeyword(word)}
              aria-label={`${word} filtresini kaldır`}
              className="text-white/55 hover:text-rose-200"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
