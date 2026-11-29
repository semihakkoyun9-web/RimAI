import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Crosshair,
  Eraser,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react';
import {
  isProtectedRimAIElement,
  restoreAllZappedEntries,
  restoreZappedEntry,
  zapElement,
  type ZappedEntry,
} from '../../core/screenZapper';

interface ScreenZapperToolProps {
  onMinimizeDrawer: () => void;
  onRestoreDrawer: () => void;
}

interface HighlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  label: string;
}

interface NativeOverlayBlocker {
  addBlockerBox?: () => void;
  clearBlockerBoxes?: () => void;
  hidePanel?: () => void;
}

function getNativeBlocker(): NativeOverlayBlocker | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { RimAIOverlay?: NativeOverlayBlocker };
  return w.RimAIOverlay?.addBlockerBox ? w.RimAIOverlay : null;
}

export function ScreenZapperTool({
  onMinimizeDrawer,
  onRestoreDrawer,
}: ScreenZapperToolProps) {
  const nativeBlocker = getNativeBlocker();
  const [nativeBoxCount, setNativeBoxCount] = useState(0);
  const [isPicking, setIsPicking] = useState(false);
  const [zapped, setZapped] = useState<ZappedEntry[]>([]);
  const [highlight, setHighlight] = useState<HighlightRect | null>(null);

  useEffect(() => {
    if (!isPicking) {
      setHighlight(null);
      return;
    }

    const handlePointerMove = (e: PointerEvent) => {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      if (!target || !(target instanceof HTMLElement) || isProtectedRimAIElement(target)) {
        setHighlight(null);
        return;
      }
      const rect = target.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) {
        setHighlight(null);
        return;
      }
      setHighlight({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        label: target.getAttribute('data-zap-label') || `<${target.tagName.toLowerCase()}>`,
      });
    };

    const handleClickCapture = (e: MouseEvent) => {
      const target = document.elementFromPoint(e.clientX, e.clientY);
      if (!target || !(target instanceof HTMLElement) || isProtectedRimAIElement(target)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const entry = zapElement(target);
      setZapped((prev) => [entry, ...prev]);
      setHighlight(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPicking(false);
        onRestoreDrawer();
      }
    };

    document.addEventListener('pointermove', handlePointerMove, true);
    document.addEventListener('click', handleClickCapture, true);
    window.addEventListener('keydown', handleKeyDown);
    document.body.style.cursor = 'crosshair';

    return () => {
      document.removeEventListener('pointermove', handlePointerMove, true);
      document.removeEventListener('click', handleClickCapture, true);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.cursor = '';
      setHighlight(null);
    };
  }, [isPicking, onRestoreDrawer]);

  const handleStartPicking = () => {
    setIsPicking(true);
    onMinimizeDrawer();
  };

  const handleStopPicking = () => {
    setIsPicking(false);
    onRestoreDrawer();
  };

  const handleUndoLast = () => {
    setZapped((prev) => {
      if (prev.length === 0) return prev;
      const [latest, ...rest] = prev;
      restoreZappedEntry(latest);
      return rest;
    });
  };

  const handleRestoreOne = (id: string) => {
    setZapped((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) restoreZappedEntry(target);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleRestoreAll = () => {
    restoreAllZappedEntries(zapped);
    setZapped([]);
  };

  if (nativeBlocker) {
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-2xl border border-rose-300/25 bg-rose-500/10 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-rose-100">
            <Eraser className="h-4 w-4 shrink-0 text-rose-300" />
            <span>Ekran Kapatıcı (Android Sistem)</span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-white/70">
            Herhangi bir uygulamanın (YouTube, Chrome, oyun vb.) üzerindeki rahatsız edici reklam veya alanı kapatmak için taşınabilir koyu örtü kutusu ekler. Kutuyu parmağınla sürükleyip <strong>×</strong> ile kaldırabilirsin.
          </p>
          <button
            type="button"
            onClick={() => {
              nativeBlocker.addBlockerBox?.();
              setNativeBoxCount((c) => c + 1);
            }}
            className="mt-3 min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-rose-300/40 bg-rose-500/25 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-rose-500/35 active:scale-[0.98]"
          >
            <Crosshair className="h-4 w-4" />
            Ekrana Kapatıcı Kutu Ekle
          </button>
          {nativeBoxCount > 0 && (
            <button
              type="button"
              onClick={() => {
                nativeBlocker.clearBlockerBoxes?.();
                setNativeBoxCount(0);
              }}
              className="mt-2 min-h-[38px] w-full inline-flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-300/35 bg-emerald-400/15 px-3 py-1.5 text-xs font-semibold text-emerald-100"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Tüm Kapatıcı Kutuları Kaldır ({nativeBoxCount})
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Mode Info & Primary Action */}
      <div className="rounded-2xl border border-rose-300/25 bg-rose-500/10 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-rose-100">
          <Eraser className="h-4 w-4 shrink-0 text-rose-300" />
          <span>Ekrandan Öğe Silici (Zapper)</span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-white/70">
          Başlattığında panel küçülür; ekranda dokunduğun herhangi bir öğe anında gizlenir.
          Sayfayı yenileyince veya <strong>Geri Getir</strong> deyince geri döner.
        </p>

        <button
          type="button"
          onClick={handleStartPicking}
          className="mt-3 min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-rose-300/40 bg-rose-500/25 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-rose-500/35 active:scale-[0.98]"
        >
          <Crosshair className="h-4 w-4" />
          Ekrandan Seç & Sil Modunu Başlat
        </button>
      </div>

      {/* Undo / Restore Controls */}
      {zapped.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleUndoLast}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Son Silineni Geri Al
          </button>
          <button
            type="button"
            onClick={handleRestoreAll}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-300/35 bg-emerald-400/15 px-3 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-400/25"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Hepsini Geri Getir ({zapped.length})
          </button>
        </div>
      )}

      {/* Zapped Live DOM Items History */}
      {zapped.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className="px-1 text-[11px] font-medium text-white/65">
            Sayfadan Gizlenen Öğeler ({zapped.length})
          </div>
          {zapped.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 py-2"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-white/90">{entry.label}</div>
                <div className="text-[10px] font-mono text-white/50">{entry.zappedAt}</div>
              </div>
              <button
                type="button"
                onClick={() => handleRestoreOne(entry.id)}
                className="shrink-0 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/90 hover:bg-white/20"
              >
                Geri Al
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Portal: Floating Top HUD & Red Highlight Frame while Live Picking */}
      {isPicking &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            {highlight && (
              <div
                aria-hidden="true"
                data-rimai-protected="true"
                style={{
                  top: `${highlight.top}px`,
                  left: `${highlight.left}px`,
                  width: `${highlight.width}px`,
                  height: `${highlight.height}px`,
                }}
                className="pointer-events-none fixed z-[9998] rounded-xl border-2 border-dashed border-rose-400 bg-rose-500/20 shadow-[0_0_24px_rgba(244,63,94,0.35)] transition-all duration-75"
              >
                <span className="absolute -top-6 left-0 rounded-md bg-rose-500 px-2 py-0.5 text-[10px] font-semibold text-white shadow">
                  Sil: {highlight.label}
                </span>
              </div>
            )}

            <div
              data-rimai-protected="true"
              className="fixed top-4 left-1/2 z-[9999] -translate-x-1/2 max-w-[94vw]"
            >
              <div className="flex items-center gap-2 rounded-full border border-rose-300/40 bg-slate-950/85 px-3.5 py-2 text-white shadow-[0_10px_32px_rgba(0,0,0,0.55)] backdrop-blur-xl">
                <Crosshair className="h-4 w-4 shrink-0 text-rose-400 animate-pulse" />
                <span className="truncate text-xs font-medium">
                  Silmek için öğeye dokun ({zapped.length})
                </span>
                {zapped.length > 0 && (
                  <button
                    type="button"
                    onClick={handleUndoLast}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-medium hover:bg-white/20"
                  >
                    <Undo2 className="h-3 w-3" />
                    Geri Al
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleStopPicking}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-300/40 bg-rose-500/30 px-2.5 py-1 text-[11px] font-semibold hover:bg-rose-500/45"
                >
                  <X className="h-3 w-3" />
                  Bitir
                </button>
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
