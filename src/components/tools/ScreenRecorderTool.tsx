import { useEffect, useRef, useState } from 'react';
import { Download, Square, Trash2, Video } from 'lucide-react';

interface RecordedClip {
  id: string;
  url: string;
  durationSec: number;
  sizeKb: number;
  createdAt: string;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export function ScreenRecorderTool() {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [clips, setClips] = useState<RecordedClip[]>([]);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef<number>(0);
  const clipsRef = useRef<RecordedClip[]>([]);
  clipsRef.current = clips;

  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      clipsRef.current.forEach((c) => URL.revokeObjectURL(c.url));
    };
  }, []);

  const handleStart = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError('Bu tarayıcıda ekran kaydı API\'si desteklenmiyor.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      streamRef.current = stream;
      chunksRef.current = [];
      startTimeRef.current = Date.now();
      setElapsed(0);

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const clip: RecordedClip = {
          id: `${Date.now()}`,
          url,
          durationSec,
          sizeKb: Math.max(1, Math.round(blob.size / 1024)),
          createdAt: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
        };
        setClips((prev) => [clip, ...prev]);
        setIsRecording(false);
        stream.getTracks().forEach((t) => t.stop());
      };

      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (recorder.state !== 'inactive') recorder.stop();
      });

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      setError(
        err instanceof Error ? 'Ekran kaydı başlatılmadı veya iptal edildi.' : 'Kayıt başlatılamadı.'
      );
    }
  };

  const handleStop = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleDeleteClip = (id: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((c) => c.id !== id);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 text-center">
        <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-rose-300/30 bg-rose-500/15">
          <Video className={`h-5 w-5 text-rose-300 ${isRecording ? 'animate-pulse' : ''}`} />
        </div>
        <div className="text-xs font-semibold text-white">
          {isRecording ? `Kaydediliyor · ${formatDuration(elapsed)}` : 'Ekran & Sekme Kaydedici'}
        </div>
        <p className="mt-1 text-[11px] text-white/60">
          Ekranını, bir pencereyi veya oyun/video sekmesini doğrudan WebM video olarak kaydeder.
        </p>

        {!isRecording ? (
          <button
            type="button"
            onClick={handleStart}
            className="mt-3 min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-rose-300/40 bg-rose-500/25 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500/35"
          >
            <Video className="h-4 w-4" />
            Ekran Kaydını Başlat
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStop}
            className="mt-3 min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-white/30 bg-white/20 px-4 py-2 text-xs font-semibold text-white hover:bg-white/30"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            Kaydı Durdur ({formatDuration(elapsed)})
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-300/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
          {error}
        </div>
      )}

      {clips.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="px-1 text-[11px] text-white/65">Kayıtlı Videolar ({clips.length})</div>
          {clips.map((clip) => (
            <div key={clip.id} className="rounded-2xl border border-white/15 bg-white/10 p-2.5 flex flex-col gap-2">
              <video src={clip.url} controls className="max-h-36 w-full rounded-xl bg-black/50" />
              <div className="flex items-center justify-between text-[11px] text-white/75">
                <span className="font-mono">
                  {clip.createdAt} · {formatDuration(clip.durationSec)} · {clip.sizeKb} KB
                </span>
                <div className="flex items-center gap-1.5">
                  <a
                    href={clip.url}
                    download={`rimai-ekran-${clip.id}.webm`}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/15 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/25"
                  >
                    <Download className="h-3 w-3" />
                    İndir
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDeleteClip(clip.id)}
                    aria-label="Kaydı sil"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-white/60 hover:bg-white/15 hover:text-rose-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
