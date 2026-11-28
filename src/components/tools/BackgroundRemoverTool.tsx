import { useEffect, useRef, useState } from 'react';
import {
  Download,
  ImagePlus,
  Loader2,
  RefreshCw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  removeImageBackground,
  type BackgroundRemovalResult,
  type ModelProgressState,
} from '../../core/aiEngine';

interface BackgroundRemoverToolProps {
  modelProgress: ModelProgressState;
}

/**
 * Generates a crisp studio portrait-style silhouette scene on canvas so users can test
 * background removal immediately without needing a local image file.
 */
function createSamplePortraitDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Rich studio backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, 480, 560);
  bg.addColorStop(0, '#1e3a5f');
  bg.addColorStop(0.55, '#2b6cb0');
  bg.addColorStop(1, '#0f172a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 480, 560);

  // Soft studio spotlight halo behind subject
  const halo = ctx.createRadialGradient(240, 220, 30, 240, 220, 220);
  halo.addColorStop(0, 'rgba(186, 230, 253, 0.55)');
  halo.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 480, 560);

  // Stylized warm terracotta ceramic vase + botanical leaf centerpiece (clean foreground object)
  ctx.save();
  // Cast subtle floor ellipse
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.beginPath();
  ctx.ellipse(240, 485, 110, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  // Botanical stems & leaves
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(240, 240);
  ctx.quadraticCurveTo(210, 140, 175, 95);
  ctx.moveTo(240, 240);
  ctx.quadraticCurveTo(265, 130, 305, 85);
  ctx.stroke();

  const drawLeaf = (cx: number, cy: number, rx: number, ry: number, rot: number, color: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawLeaf(178, 120, 26, 56, -0.55, '#15803d');
  drawLeaf(212, 165, 22, 46, -0.35, '#16a34a');
  drawLeaf(296, 112, 26, 58, 0.5, '#15803d');
  drawLeaf(268, 168, 22, 46, 0.35, '#22c55e');

  // Ceramic vase body
  const vaseGrad = ctx.createLinearGradient(150, 240, 330, 480);
  vaseGrad.addColorStop(0, '#fed7aa');
  vaseGrad.addColorStop(0.45, '#f97316');
  vaseGrad.addColorStop(1, '#9a3412');
  ctx.fillStyle = vaseGrad;
  ctx.beginPath();
  ctx.moveTo(205, 225);
  ctx.lineTo(275, 225);
  ctx.bezierCurveTo(272, 268, 332, 315, 326, 395);
  ctx.bezierCurveTo(322, 452, 286, 482, 240, 482);
  ctx.bezierCurveTo(194, 482, 158, 452, 154, 395);
  ctx.bezierCurveTo(148, 315, 208, 268, 205, 225);
  ctx.closePath();
  ctx.fill();

  // Rim highlight
  ctx.fillStyle = '#ffedd5';
  ctx.beginPath();
  ctx.ellipse(240, 225, 36, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Specular reflection on vase
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.beginPath();
  ctx.ellipse(202, 360, 14, 58, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return canvas.toDataURL('image/png');
}

export function BackgroundRemoverTool({ modelProgress }: BackgroundRemoverToolProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string>('');
  const [result, setResult] = useState<BackgroundRemovalResult | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const sourceUrlRef = useRef<string | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  sourceUrlRef.current = sourceUrl;
  resultUrlRef.current = result?.objectUrl ?? null;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (sourceUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(sourceUrlRef.current);
      }
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
      }
    };
  }, []);

  const loadFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Lütfen geçerli bir görsel dosyası (PNG, JPG, WebP) seçin.');
      return;
    }
    if (sourceUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(sourceUrl);
    }
    if (result?.objectUrl) {
      URL.revokeObjectURL(result.objectUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setSourceUrl(nextUrl);
    setSourceName(file.name.replace(/\.[^.]+$/, ''));
    setResult(null);
    setShowOriginal(false);
    setError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      loadFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      loadFile(file);
    }
  };

  const handleLoadSample = () => {
    const sampleUrl = createSamplePortraitDataUrl();
    if (!sampleUrl) return;
    if (result?.objectUrl) {
      URL.revokeObjectURL(result.objectUrl);
    }
    setSourceUrl(sampleUrl);
    setSourceName('ornek-studyo');
    setResult(null);
    setShowOriginal(false);
    setError(null);
  };

  const handleRemoveBackground = async () => {
    if (!sourceUrl || isProcessing) return;
    setIsProcessing(true);
    setError(null);

    try {
      const output = await removeImageBackground(sourceUrl);
      if (!isMountedRef.current) {
        URL.revokeObjectURL(output.objectUrl);
        return;
      }
      setResult((prev) => {
        if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
        return output;
      });
      setShowOriginal(false);
    } catch (err) {
      if (!isMountedRef.current) return;
      const message =
        err instanceof Error
          ? err.message
          : 'Arka plan silinirken beklenmeyen bir hata oluştu.';
      setError(`İşlem tamamlanamadı: ${message}`);
    } finally {
      if (isMountedRef.current) {
        setIsProcessing(false);
      }
    }
  };

  const handleDownload = () => {
    if (!result) return;
    const link = document.createElement('a');
    link.href = result.objectUrl;
    link.download = `${sourceName || 'gorsel'}-seffaf.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleReset = () => {
    if (sourceUrl?.startsWith('blob:')) URL.revokeObjectURL(sourceUrl);
    if (result?.objectUrl) URL.revokeObjectURL(result.objectUrl);
    setSourceUrl(null);
    setSourceName('');
    setResult(null);
    setError(null);
    setShowOriginal(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const isDownloading = modelProgress.status === 'downloading';

  return (
    <div className="flex flex-col gap-3">
      {/* Model status / download progress glass bar */}
      {(isDownloading || isProcessing) && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-white/15 bg-white/10 p-3"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-white/85 mb-2">
            <span className="flex items-center gap-1.5 truncate">
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0 text-sky-300" />
              <span className="truncate">
                {isDownloading ? modelProgress.message : 'Segmentasyon işleniyor...'}
              </span>
            </span>
            <span className="font-mono tabular-nums text-[11px] text-white/75 shrink-0">
              {isDownloading ? `%${modelProgress.progress}` : 'MODNet'}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-300 via-teal-200 to-white transition-all duration-200"
              style={{ width: `${isDownloading ? Math.max(6, modelProgress.progress) : 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Upload Dropzone or Preview Stage */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Görsel dosyası seç"
      />

      {!sourceUrl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-7 text-center transition-all duration-200 ${
            isDraggingFile
              ? 'border-sky-300/80 bg-white/20'
              : 'border-white/25 bg-white/10 hover:bg-white/15'
          }`}
        >
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
            <ImagePlus className="h-5 w-5 text-white/90" />
          </div>
          <p className="text-sm font-medium text-white">Fotoğraf yükle veya sürükle</p>
          <p className="mt-1 text-xs text-white/60">
            Xenova/modnet tarayıcıda yerel çalışır, veriniz sunucuya gitmez.
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] rounded-xl border border-white/25 bg-white/20 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-white/30 active:scale-[0.98] whitespace-nowrap"
            >
              Dosya Seç
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white/90 transition-all hover:bg-white/20 active:scale-[0.98] whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-300" />
              Örnek Görsel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Preview Frame */}
          <div
            className={`relative overflow-hidden rounded-2xl border border-white/20 ${
              result && !showOriginal ? 'checkerboard-glass' : 'bg-black/25'
            }`}
          >
            <img
              src={result && !showOriginal ? result.objectUrl : sourceUrl}
              alt={result && !showOriginal ? 'Arka planı silinmiş şeffaf görsel' : 'Yüklenen kaynak görsel'}
              referrerPolicy="no-referrer"
              className="mx-auto max-h-[250px] w-full object-contain p-2"
            />

            {result && (
              <div className="absolute top-2.5 left-2.5 rounded-full border border-white/20 bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white/90 backdrop-blur-md">
                {showOriginal ? 'Orijinal' : 'Şeffaf PNG'}
              </div>
            )}

            <button
              type="button"
              onClick={handleReset}
              aria-label="Görseli temizle ve yeni görsel seç"
              className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white/85 backdrop-blur-md transition-colors hover:bg-black/65"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Action Row */}
          {!result ? (
            <button
              type="button"
              onClick={handleRemoveBackground}
              disabled={isProcessing}
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-white/30 bg-white/20 px-4 py-2.5 text-sm font-semibold text-white transition-all hover:bg-white/30 active:scale-[0.98] disabled:opacity-50"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Arka Plan Siliniyor...
                </>
              ) : (
                <>
                  <Scissors className="h-4 w-4" />
                  Arka Planı Sil
                </>
              )}
            </button>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-[11px] text-white/70 px-1 font-mono tabular-nums">
                <span>
                  {result.width} × {result.height} px
                </span>
                <span>{(result.durationMs / 1000).toFixed(1)} sn</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setShowOriginal((prev) => !prev)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white transition-all hover:bg-white/20 active:scale-[0.98] whitespace-nowrap"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {showOriginal ? 'Sonucu Gör' : 'Orijinali Gör'}
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/30 bg-white/25 px-3 py-2 text-xs font-semibold text-white transition-all hover:bg-white/35 active:scale-[0.98] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  PNG İndir
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-300/35 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-100"
        >
          {error}
        </div>
      )}
    </div>
  );
}
