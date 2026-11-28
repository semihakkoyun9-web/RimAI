import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ImagePlus, Palette, RefreshCw, Sparkles } from 'lucide-react';
import { extractPaletteFromImageUrl, type ExtractedColor } from '../../core/colorPalette';

function createSampleSunsetDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, 320, 200);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.32, '#3b82f6');
  grad.addColorStop(0.62, '#ec4899');
  grad.addColorStop(0.85, '#f97316');
  grad.addColorStop(1, '#fde047');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 320, 200);

  ctx.fillStyle = '#14b8a6';
  ctx.beginPath();
  ctx.arc(85, 130, 52, 0, Math.PI * 2);
  ctx.fill();

  return canvas.toDataURL('image/png');
}

export function ColorPaletteTool() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [colors, setColors] = useState<ExtractedColor[]>([]);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const imageUrlRef = useRef<string | null>(null);
  imageUrlRef.current = imageUrl;

  useEffect(() => {
    return () => {
      if (imageUrlRef.current?.startsWith('blob:')) {
        URL.revokeObjectURL(imageUrlRef.current);
      }
    };
  }, []);

  const processUrl = async (url: string) => {
    setError(null);
    try {
      const palette = await extractPaletteFromImageUrl(url, 6);
      setColors(palette);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Renk paleti çıkarılamadı.');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Lütfen geçerli bir görsel seçin.');
      return;
    }
    if (imageUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(imageUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setImageUrl(nextUrl);
    void processUrl(nextUrl);
  };

  const handleLoadSample = () => {
    if (imageUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(imageUrl);
    }
    const sample = createSampleSunsetDataUrl();
    setImageUrl(sample);
    void processUrl(sample);
  };

  const handleReset = () => {
    if (imageUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(imageUrl);
    }
    setImageUrl(null);
    setColors([]);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      window.setTimeout(() => setCopiedHex(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyAllCss = async () => {
    if (colors.length === 0) return;
    const css = colors.map((c, idx) => `--color-${idx + 1}: ${c.hex};`).join('\n');
    try {
      await navigator.clipboard.writeText(css);
      setCopiedHex('ALL');
      window.setTimeout(() => setCopiedHex(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Renk paleti için görsel seç"
      />

      {!imageUrl ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/25 bg-white/10 px-4 py-7 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
            <Palette className="h-5 w-5 text-cyan-200" />
          </div>
          <p className="text-sm font-medium text-white">Fotoğraftan renk paleti çıkar</p>
          <p className="mt-1 text-xs text-white/60">
            %100 cihaz içinde çalışır, baskın HEX ve RGB kodlarını anında yakalar.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/30"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Görsel Seç
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white/90 hover:bg-white/20"
            >
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              Örnek Görsel
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-black/25">
            <img
              src={imageUrl}
              alt="Renk analizi yapılan görsel"
              className="mx-auto max-h-[160px] w-full object-cover"
            />
            <button
              type="button"
              onClick={handleReset}
              aria-label="Görseli temizle"
              className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white/85 backdrop-blur-md hover:bg-black/70"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          {colors.length > 0 && (
            <>
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-white">Baskın Renkler</span>
                <button
                  type="button"
                  onClick={handleCopyAllCss}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] text-white/85 hover:bg-white/20"
                >
                  {copiedHex === 'ALL' ? (
                    <Check className="h-3 w-3 text-emerald-300" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copiedHex === 'ALL' ? 'CSS Kopyalandı' : 'CSS Kopyala'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {colors.map((color) => (
                  <button
                    key={color.hex}
                    type="button"
                    onClick={() => handleCopyHex(color.hex)}
                    className="flex items-center gap-2.5 rounded-2xl border border-white/15 bg-white/10 p-2.5 text-left transition-all hover:bg-white/20 active:scale-[0.98]"
                  >
                    <span
                      className="h-9 w-9 shrink-0 rounded-xl border border-white/25 shadow-inner"
                      style={{ backgroundColor: color.hex }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-xs font-semibold text-white">
                          {color.hex}
                        </span>
                        {copiedHex === color.hex && (
                          <Check className="h-3 w-3 shrink-0 text-emerald-300" />
                        )}
                      </div>
                      <div className="text-[10px] text-white/60 font-mono">
                        %{color.percentage}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </>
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
