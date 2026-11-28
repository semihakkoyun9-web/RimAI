import { useEffect, useRef, useState } from 'react';
import { Download, ImagePlus, MapPinOff, RefreshCw, ShieldCheck } from 'lucide-react';

interface CleanedPhoto {
  url: string;
  width: number;
  height: number;
  originalBytes: number;
  cleanedBytes: number;
  fileName: string;
}

function fmtKb(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function ExifCleanerTool() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [cleaned, setCleaned] = useState<CleanedPhoto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const urlRef = useRef<string | null>(null);
  urlRef.current = cleaned?.url ?? null;

  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Lütfen geçerli bir fotoğraf dosyası seçin.');
      return;
    }
    setError(null);

    const tempUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(tempUrl);
        setError('Görsel işlenemedi.');
        return;
      }
      // Redrawing onto a fresh canvas strips 100% of EXIF, GPS, camera & device metadata
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(tempUrl);

      const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            setError('Temiz fotoğraf oluşturulamadı.');
            return;
          }
          const cleanUrl = URL.createObjectURL(blob);
          setCleaned((prev) => {
            if (prev) URL.revokeObjectURL(prev.url);
            return {
              url: cleanUrl,
              width: img.width,
              height: img.height,
              originalBytes: file.size,
              cleanedBytes: blob.size,
              fileName: `${file.name.replace(/\.[^.]+$/, '')}-temiz.${outType === 'image/png' ? 'png' : 'jpg'}`,
            };
          });
        },
        outType,
        0.95
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(tempUrl);
      setError('Fotoğraf okunamadı.');
    };
    img.src = tempUrl;
  };

  const handleReset = () => {
    if (cleaned) URL.revokeObjectURL(cleaned.url);
    setCleaned(null);
    setError(null);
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
        aria-label="EXIF temizlenecek fotoğraf seç"
      />

      {!cleaned ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/25 bg-white/10 px-4 py-7 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-300/30 bg-emerald-400/15">
            <MapPinOff className="h-5 w-5 text-emerald-300" />
          </div>
          <p className="text-sm font-medium text-white">Fotoğraf Konum & EXIF Temizleyici</p>
          <p className="mt-1 text-xs text-white/60">
            Paylaşmadan önce fotoğraftaki gizli GPS konumu, telefon modeli ve çekim verilerini %100 siler.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-300/40 bg-emerald-400/20 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-400/30"
          >
            <ImagePlus className="h-3.5 w-3.5" />
            Fotoğraf Seç & Temizle
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="relative overflow-hidden rounded-2xl border border-emerald-300/35 bg-black/25">
            <img src={cleaned.url} alt="EXIF verisi temizlenmiş fotoğraf" className="mx-auto max-h-44 w-full object-contain p-2" />
            <button
              type="button"
              onClick={handleReset}
              aria-label="Yeni fotoğraf seç"
              className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/55 text-white/85"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="rounded-2xl border border-emerald-300/30 bg-emerald-500/10 p-3 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-100">
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              Tüm GPS, Kamera ve EXIF Verileri Silindi
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-white/70">
              <span>{cleaned.width} × {cleaned.height} px</span>
              <span>{fmtKb(cleaned.originalBytes)} → {fmtKb(cleaned.cleanedBytes)}</span>
            </div>
            <a
              href={cleaned.url}
              download={cleaned.fileName}
              className="mt-1 min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-400/20 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-400/30"
            >
              <Download className="h-4 w-4" />
              Temiz Fotoğrafı İndir
            </a>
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
