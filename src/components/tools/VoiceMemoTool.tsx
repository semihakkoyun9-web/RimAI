import { useEffect, useRef, useState } from 'react';
import { Download, Mic, Square, Trash2 } from 'lucide-react';

interface AudioMemo {
  id: string;
  url: string;
  durationSec: number;
  createdAt: string;
}

export function VoiceMemoTool() {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [memos, setMemos] = useState<AudioMemo[]>([]);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef<number>(0);
  const memosRef = useRef<AudioMemo[]>([]);
  memosRef.current = memos;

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
      memosRef.current.forEach((m) => URL.revokeObjectURL(m.url));
    };
  }, []);

  const handleStart = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Mikrofon kaydı bu tarayıcıda desteklenmiyor.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const durationSec = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        setMemos((prev) => [
          {
            id: `${Date.now()}`,
            url,
            durationSec,
            createdAt: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
          },
          ...prev,
        ]);
        setIsRecording(false);
        stream.getTracks().forEach((t) => t.stop());
      };

      recorder.start();
      setIsRecording(true);
    } catch {
      setError('Mikrofon izni verilmedi veya mikrofon bulunamadı.');
    }
  };

  const handleStop = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleDelete = (id: string) => {
    setMemos((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((m) => m.id !== id);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 text-center">
        <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl border border-sky-300/30 bg-sky-400/15">
          <Mic className={`h-5 w-5 text-sky-300 ${isRecording ? 'animate-pulse text-rose-300' : ''}`} />
        </div>
        <div className="text-xs font-semibold text-white">
          {isRecording ? `Ses Kaydediliyor · ${elapsed} sn` : 'Hızlı Sesli Not Kaydedici'}
        </div>
        <p className="mt-1 text-[11px] text-white/60">
          Mikrofonla anında sesli not kaydet, dinle veya cihazına indir.
        </p>

        {!isRecording ? (
          <button
            type="button"
            onClick={handleStart}
            className="mt-3 min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-sky-300/40 bg-sky-400/20 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-400/30"
          >
            <Mic className="h-4 w-4" />
            Ses Kaydını Başlat
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStop}
            className="mt-3 min-h-[42px] w-full inline-flex items-center justify-center gap-2 rounded-2xl border border-rose-300/40 bg-rose-500/25 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500/35"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            Kaydı Bitir ({elapsed} sn)
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-300/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
          {error}
        </div>
      )}

      {memos.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="px-1 text-[11px] text-white/65">Sesli Notlar ({memos.length})</div>
          {memos.map((memo) => (
            <div key={memo.id} className="rounded-2xl border border-white/15 bg-white/10 p-2.5 flex flex-col gap-2">
              <audio src={memo.url} controls className="h-8 w-full" />
              <div className="flex items-center justify-between text-[11px] text-white/75">
                <span className="font-mono">
                  {memo.createdAt} · {memo.durationSec} sn
                </span>
                <div className="flex items-center gap-1.5">
                  <a
                    href={memo.url}
                    download={`rimai-ses-${memo.id}.webm`}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/15 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/25"
                  >
                    <Download className="h-3 w-3" />
                    İndir
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDelete(memo.id)}
                    aria-label="Ses kaydını sil"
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
