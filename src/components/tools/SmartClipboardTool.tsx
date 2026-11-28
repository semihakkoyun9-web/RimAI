import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Copy,
  Pin,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  addClipboardItem,
  CLIPBOARD_CATEGORY_LABELS,
  loadClipboardItems,
  saveClipboardItems,
  type ClipboardCategory,
  type SmartClipboardItem,
} from '../../core/smartClipboard';

const FILTER_OPTIONS: Array<ClipboardCategory | 'all'> = [
  'all',
  'iban',
  'url',
  'phone',
  'email',
  'code',
  'note',
];

function getCategoryBadgeClass(cat: ClipboardCategory): string {
  switch (cat) {
    case 'iban':
      return 'border-emerald-300/35 bg-emerald-400/15 text-emerald-100';
    case 'url':
      return 'border-sky-300/35 bg-sky-400/15 text-sky-100';
    case 'email':
      return 'border-indigo-300/35 bg-indigo-400/15 text-indigo-100';
    case 'phone':
      return 'border-teal-300/35 bg-teal-400/15 text-teal-100';
    case 'code':
      return 'border-amber-300/35 bg-amber-400/15 text-amber-100';
    case 'note':
      return 'border-white/20 bg-white/10 text-white/80';
  }
}

export function SmartClipboardTool() {
  const [items, setItems] = useState<SmartClipboardItem[]>(() => {
    const loaded = loadClipboardItems();
    if (loaded.length > 0) return loaded;
    // Helpful starter items on very first open so user sees auto-grouping immediately
    let seed = addClipboardItem([], 'TR33 0006 1005 1978 6457 8413 26');
    seed = addClipboardItem(seed, 'https://ai.google.dev');
    return seed;
  });
  const [draft, setDraft] = useState('');
  const [activeFilter, setActiveFilter] = useState<ClipboardCategory | 'all'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    saveClipboardItems(items);
  }, [items]);

  const filteredItems = useMemo(() => {
    const list =
      activeFilter === 'all' ? items : items.filter((item) => item.category === activeFilter);
    return [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [items, activeFilter]);

  const handleAddDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setItems((prev) => addClipboardItem(prev, draft));
    setDraft('');
    setNotice(null);
  };

  const handleReadSystemClipboard = async () => {
    setNotice(null);
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setNotice('Sistem panosu boş.');
        return;
      }
      setItems((prev) => addClipboardItem(prev, text));
      setNotice('Sistem panosundan eklendi ve kategorize edildi.');
      window.setTimeout(() => setNotice(null), 2200);
    } catch {
      setNotice('Tarayıcı pano okuma izni vermedi. Aşağıya manuel yapıştırabilirsiniz.');
    }
  };

  const handleCopyItem = async (item: SmartClipboardItem) => {
    try {
      await navigator.clipboard.writeText(item.content);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleTogglePin = (id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, pinned: !item.pinned } : item))
    );
  };

  const handleDelete = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Quick Read System Clipboard */}
      <button
        type="button"
        onClick={handleReadSystemClipboard}
        className="min-h-[40px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-all hover:bg-white/25 active:scale-[0.98]"
      >
        <ClipboardPaste className="h-4 w-4 text-sky-300" />
        Sistem Panosundan Yakala
      </button>

      {/* Manual Quick Add */}
      <form onSubmit={handleAddDraft} className="flex items-center gap-1.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="IBAN, link, kod veya not ekle..."
          aria-label="Panoya yeni öğe ekle"
          className="min-w-0 flex-1 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Panoya ekle"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/20 text-white transition-all hover:bg-white/30 active:scale-95"
        >
          <Plus className="h-4 w-4" />
        </button>
      </form>

      {notice && (
        <div className="rounded-xl border border-sky-300/25 bg-sky-400/10 px-3 py-1.5 text-[11px] text-sky-100">
          {notice}
        </div>
      )}

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
        {FILTER_OPTIONS.map((cat) => {
          const active = activeFilter === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveFilter(cat)}
              className={`min-h-[30px] shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'border-white/35 bg-white/25 text-white'
                  : 'border-white/15 bg-white/10 text-white/70 hover:bg-white/15 hover:text-white'
              }`}
            >
              {CLIPBOARD_CATEGORY_LABELS[cat]}
            </button>
          );
        })}
      </div>

      {/* Smart Grouped Clipboard Items */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-8 text-center text-xs text-white/60">
          Bu kategoride kayıtlı pano öğesi yok.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="flex items-start justify-between gap-2 rounded-2xl border border-white/15 bg-white/10 p-2.5"
            >
              <button
                type="button"
                onClick={() => handleCopyItem(item)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="mb-1 flex items-center gap-1.5">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${getCategoryBadgeClass(item.category)}`}
                  >
                    {CLIPBOARD_CATEGORY_LABELS[item.category]}
                  </span>
                  <span className="text-[10px] text-white/45 font-mono">{item.createdAt}</span>
                </div>
                <p className="break-all text-xs leading-snug text-white/90 line-clamp-2">
                  {item.content}
                </p>
              </button>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleCopyItem(item)}
                  aria-label="Kopyala"
                  className="flex h-7 w-7 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white/80 hover:bg-white/20"
                >
                  {copiedId === item.id ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleTogglePin(item.id)}
                  aria-label={item.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
                  className={`flex h-7 w-7 items-center justify-center rounded-xl border transition-colors ${
                    item.pinned
                      ? 'border-amber-300/40 bg-amber-400/20 text-amber-200'
                      : 'border-white/15 bg-white/10 text-white/60 hover:text-white'
                  }`}
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  aria-label="Sil"
                  className="flex h-7 w-7 items-center justify-center rounded-xl text-white/55 hover:bg-white/15 hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
