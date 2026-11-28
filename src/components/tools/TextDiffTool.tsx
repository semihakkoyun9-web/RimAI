import { useMemo, useState } from 'react';
import { computeLineDiff } from '../../core/privacyTools';

export function TextDiffTool() {
  const [oldText, setOldText] = useState('');
  const [newText, setNewText] = useState('');

  const diff = useMemo(() => {
    if (!oldText && !newText) return [];
    return computeLineDiff(oldText, newText);
  }, [oldText, newText]);

  const addedCount = diff.filter((d) => d.type === 'added').length;
  const removedCount = diff.filter((d) => d.type === 'removed').length;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-2">
        <div>
          <label htmlFor="diff-old" className="mb-1 block text-[11px] font-medium text-white/70">
            1. Metin (Eski Sürüm)
          </label>
          <textarea
            id="diff-old"
            rows={3}
            value={oldText}
            onChange={(e) => setOldText(e.target.value)}
            placeholder="Eski metni veya sözleşme maddesini yapıştır..."
            className="w-full resize-none rounded-2xl border border-white/20 bg-white/10 px-3 py-2 font-mono text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="diff-new" className="mb-1 block text-[11px] font-medium text-white/70">
            2. Metin (Yeni Sürüm)
          </label>
          <textarea
            id="diff-new"
            rows={3}
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="Yeni metni buraya yapıştır..."
            className="w-full resize-none rounded-2xl border border-white/20 bg-white/10 px-3 py-2 font-mono text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
          />
        </div>
      </div>

      {diff.length > 0 && (
        <div className="rounded-2xl border border-white/15 bg-black/30 p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-white/70">Fark Analizi</span>
            <span className="flex items-center gap-2">
              <span className="text-emerald-300">+{addedCount}</span>
              <span className="text-rose-300">-{removedCount}</span>
            </span>
          </div>
          <div className="max-h-48 overflow-y-auto flex flex-col gap-1 font-mono text-[11px]">
            {diff.map((line, idx) => (
              <div
                key={`${idx}-${line.type}`}
                className={`rounded-lg px-2 py-1 break-all ${
                  line.type === 'added'
                    ? 'bg-emerald-500/20 text-emerald-100'
                    : line.type === 'removed'
                      ? 'bg-rose-500/20 text-rose-100 line-through'
                      : 'text-white/65'
                }`}
              >
                <span className="mr-1.5 select-none opacity-70">
                  {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                </span>
                {line.text || ' '}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
