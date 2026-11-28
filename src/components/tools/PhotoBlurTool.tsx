import { useEffect, useRef, useState } from 'react';
import { Download, EyeOff, ImagePlus, RefreshCw, Undo2 } from 'lucide-react';

export function PhotoBlurTool() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const historyRef = useRef<ImageData[]>([]);
  const isDrawingRef = useRef(false);

  const [hasImage, setHasImage] = useState(false);
  const [brushSize, setBrushSize] = useState(26);
  const [fileName, setFileName] = useState('sansurlu');
  const [undoCount, setUndoCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      historyRef.current = [];
    };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Lütfen geçerli bir görsel seçin.');
      return;
    }
    setError(null);
    setFileName(file.name.replace(/\.[^.]+$/, ''));

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setHasImage(true);
      window.requestAnimationFrame(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
          URL.revokeObjectURL(url);
          return;
        }
        const maxDim = 1000;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          historyRef.current = [];
          setUndoCount(0);
        }
        URL.revokeObjectURL(url);
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError('Görsel yüklenemedi.');
    };
    img.src = url;
  };

  const pixelateAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = (clientX - rect.left) * scaleX;
    const cy = (clientY - rect.top) * scaleY;
    const r = brushSize * Math.max(scaleX, scaleY);

    const startX = Math.max(0, Math.floor(cx - r));
    const startY = Math.max(0, Math.floor(cy - r));
    const w = Math.min(canvas.width - startX, Math.ceil(r * 2));
    const h = Math.min(canvas.height - startY, Math.ceil(r * 2));
    if (w <= 0 || h <= 0) return;

    const block = Math.max(8, Math.round(r / 3));
    const imgData = ctx.getImageData(startX, startY, w, h);
    const data = imgData.data;

    for (let y = 0; y < h; y += block) {
      for (let x = 0; x < w; x += block) {
        const px = Math.min(w - 1, x + Math.floor(block / 2));
        const py = Math.min(h - 1, y + Math.floor(block / 2));
        const idx = (py * w + px) * 4;
        ctx.fillStyle = `rgb(${data[idx]}, ${data[idx + 1]}, ${data[idx + 2]})`;
        ctx.fillRect(startX + x, startY + y, block, block);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    if (canvas && ctx) {
      historyRef.current = [...historyRef.current.slice(-14), ctx.getImageData(0, 0, canvas.width, canvas.height)];
      setUndoCount(historyRef.current.length);
    }
    isDrawingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pixelateAt(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    pixelateAt(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });
    const prev = historyRef.current.pop();
    if (ctx && prev) {
      ctx.putImageData(prev, 0, 0);
      setUndoCount(historyRef.current.length);
    }
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${fileName}-sansurlu.png`;
    link.click();
  };

  const handleReset = () => {
    setHasImage(false);
    historyRef.current = [];
    setUndoCount(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Sansürlenecek görsel seç"
      />

      {!hasImage ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/25 bg-white/10 px-4 py-7 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-300/30 bg-amber-400/15">
            <EyeOff className="h-5 w-5 text-amber-200" />
          </div>
          <p className="text-sm font-medium text-white">Hassas Bilgi Sansürleyici</p>
          <p className="mt-1 text-xs text-white/60">
            Ekran görüntüsündeki IBAN, isim, yüz veya plaka üzerine parmağınla sürterek anında pikselleştir.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/20 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-400/30"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Ekran Görüntüsü Seç
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-black/35">
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="mx-auto max-h-[240px] w-full object-contain touch-none cursor-crosshair"
            />
            <button
              type="button"
              onClick={handleReset}
              aria-label="Görseli temizle"
              className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white/85"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/10 p-2.5">
            <div className="mb-1 flex items-center justify-between text-[11px] text-white/80">
              <span>Sansür Fırça Boyutu</span>
              <span className="font-mono">{brushSize}px</span>
            </div>
            <input
              type="range"
              min={10}
              max={60}
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-full accent-amber-300 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoCount === 0}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/20 disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Geri Al
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300/40 bg-emerald-400/20 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-400/30"
            >
              <Download className="h-3.5 w-3.5" />
              PNG İndir
            </button>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-300/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
          {error}
        </div>
      )}
    </div>
  );
}
