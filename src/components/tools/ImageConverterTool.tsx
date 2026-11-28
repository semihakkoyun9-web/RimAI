import { useEffect, useRef, useState } from 'react';
import { Download, ImageDown, ImagePlus, RefreshCw } from 'lucide-react';

type TargetFormat = 'image/webp' | 'image/jpeg' | 'image/png';

const FORMAT_LABELS: Record<TargetFormat, { label: string; ext: string }> = {
  'image/webp': { label: 'WebP', ext: 'webp' },
  'image/jpeg': { label: 'JPG', ext: 'jpg' },
  'image/png': { label: 'PNG', ext: 'png' },
};

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function ImageConverterTool() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [format, setFormat] = useState<TargetFormat>('image/webp');
  const [quality, setQuality] = useState(82);
  const [convertedUrl, setConvertedUrl] = useState<string | null>(null);
  const [convertedSize, setConvertedSize] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const sourceUrlRef = useRef<string | null>(null);
  const convertedUrlRef = useRef<string | null>(null);
  sourceUrlRef.current = sourceUrl;
  convertedUrlRef.current = convertedUrl;

  useEffect(() => {
    return () => {
      if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
      if (convertedUrlRef.current) URL.revokeObjectURL(convertedUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (!sourceUrl) return;
    let cancelled = false;

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (format === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(img, 0, 0);

      canvas.toBlob(
        (blob) => {
          if (cancelled || !blob) return;
          const nextUrl = URL.createObjectURL(blob);
          setConvertedUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return nextUrl;
          });
          setConvertedSize(blob.size);
        },
        format,
        quality / 100
      );
    };
    img.src = sourceUrl;

    return () => {
      cancelled = true;
    };
  }, [sourceUrl, format, quality]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Lütfen geçerli bir görsel seçin.');
      return;
    }
    setError(null);
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    setSourceFile(file);
    setSourceUrl(URL.createObjectURL(file));
  };

  const handleReset = () => {
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    if (convertedUrl) URL.revokeObjectURL(convertedUrl);
    setSourceFile(null);
    setSourceUrl(null);
    setConvertedUrl(null);
    setConvertedSize(0);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const savingsPct =
    sourceFile && convertedSize > 0
      ? Math.round((1 - convertedSize / sourceFile.size) * 100)
      : 0;

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Dönüştürülecek görsel seç"
      />

      {!sourceFile ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/25 bg-white/10 px-4 py-7 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
            <ImageDown className="h-5 w-5 text-sky-200" />
          </div>
          <p className="text-sm font-medium text-white">Görsel Sıkıştır & Format Dönüştür</p>
          <p className="mt-1 text-xs text-white/60">
            Fotoğrafları WebP, JPG veya PNG formatına çevirip dosya boyutunu cihaz içinde küçültür.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/30"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Görsel Seç
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-black/25">
            {sourceUrl && (
              <img src={sourceUrl} alt="Kaynak görsel" className="mx-auto max-h-40 w-full object-contain p-2" />
            )}
            <button
              type="button"
              onClick={handleReset}
              aria-label="Görseli temizle"
              className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white/85"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Format selector */}
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(FORMAT_LABELS) as TargetFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormat(fmt)}
                className={`rounded-xl border py-2 text-xs font-semibold transition-colors ${
                  format === fmt
                    ? 'border-sky-300/45 bg-sky-400/25 text-white'
                    : 'border-white/15 bg-white/10 text-white/70 hover:bg-white/15'
                }`}
              >
                {FORMAT_LABELS[fmt].label}
              </button>
            ))}
          </div>

          {/* Quality Slider */}
          {format !== 'image/png' && (
            <div className="rounded-2xl border border-white/15 bg-white/10 p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs text-white/85">
                <span>Kalite</span>
                <span className="font-mono">%{quality}</span>
              </div>
              <input
                type="range"
                min={15}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full accent-sky-300 cursor-pointer"
              />
            </div>
          )}

          {/* Size Comparison */}
          {convertedUrl && (
            <div className="rounded-2xl border border-emerald-300/30 bg-emerald-500/10 p-3">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-white/70">{formatBytes(sourceFile.size)}</span>
                <span className="text-emerald-200 font-semibold">
                  → {formatBytes(convertedSize)} ({savingsPct >= 0 ? `-%${savingsPct}` : `+%${Math.abs(savingsPct)}`})
                </span>
              </div>
              <a
                href={convertedUrl}
                download={`${sourceFile.name.replace(/\.[^.]+$/, '')}.${FORMAT_LABELS[format].ext}`}
                className="mt-2.5 min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-400/20 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-400/30"
              >
                <Download className="h-4 w-4" />
                {FORMAT_LABELS[format].label} Olarak İndir
              </a>
            </div>
          )}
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
