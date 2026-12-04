let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;

/**
 * Strips markdown, fenced code blocks, and raw URLs so TTS sounds clean and human.
 */
export function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' Kod örneği ekranda hazır. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/https?:\/\/\S+/g, 'bağlantı')
    .replace(/[*_~#>|]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stopNaturalSpeech(): void {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.src = '';
    } catch {
      // ignore
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // ignore
    }
    activeAudioUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

function pickBestNaturalTurkishVoice(): { voice: SpeechSynthesisVoice; isNeural: boolean } | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const trVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('tr'));
  if (trVoices.length === 0) return null;

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const n = v.name.toLowerCase();
    if (n.includes('emel') && n.includes('natural')) return 100;
    if (n.includes('ahmet') && n.includes('natural')) return 98;
    if (n.includes('natural') || n.includes('neural')) return 95;
    if (n.includes('google') && n.includes('türkçe')) return 90;
    if (n.includes('google')) return 88;
    if (n.includes('yelda') && (n.includes('enhanced') || n.includes('premium'))) return 92;
    if (n.includes('yelda') || n.includes('siri')) return 82;
    if (!v.localService) return 75;
    // Legacy Windows SAPI robotic voices (e.g. Microsoft Tolga) score low so we prefer /api/tts!
    return 20;
  };

  const sorted = [...trVoices].sort((a, b) => scoreVoice(b) - scoreVoice(a));
  const best = sorted[0];
  return { voice: best, isNeural: scoreVoice(best) >= 75 };
}

/**
 * Plays natural, non-robotic Turkish speech:
 * 1. If the browser exposes a genuine Neural/Natural Turkish voice (Edge Emel Natural, Google Türkçe, Apple Yelda), uses it instantly.
 * 2. Otherwise (e.g. Windows Chrome where only robotic legacy SAPI Tolga exists), fetches smooth natural audio via /api/tts.
 * 3. Falls back to Web Speech if offline.
 */
export async function speakNaturalTurkish(
  rawText: string,
  callbacks?: { onEnd?: () => void; onError?: () => void }
): Promise<void> {
  stopNaturalSpeech();
  const clean = cleanTextForSpeech(rawText);
  if (!clean) {
    callbacks?.onEnd?.();
    return;
  }

  const picked = pickBestNaturalTurkishVoice();
  if (picked?.isNeural && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const utter = new SpeechSynthesisUtterance(clean);
    utter.voice = picked.voice;
    utter.lang = 'tr-TR';
    utter.rate = 1.0;
    utter.pitch = 1.02;
    utter.onend = () => callbacks?.onEnd?.();
    utter.onerror = () => callbacks?.onError?.();
    window.speechSynthesis.speak(utter);
    return;
  }

  // Try smooth server-side natural Turkish audio (/api/tts)
  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean }),
    });
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      activeAudio = audio;
      activeAudioUrl = url;
      audio.onended = () => {
        stopNaturalSpeech();
        callbacks?.onEnd?.();
      };
      audio.onerror = () => {
        stopNaturalSpeech();
        callbacks?.onError?.();
      };
      await audio.play();
      return;
    }
  } catch {
    // fall through to local browser speech backup
  }

  // Final offline fallback
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const utter = new SpeechSynthesisUtterance(clean);
    if (picked?.voice) utter.voice = picked.voice;
    utter.lang = 'tr-TR';
    utter.rate = 1.0;
    utter.pitch = 1.04;
    utter.onend = () => callbacks?.onEnd?.();
    utter.onerror = () => callbacks?.onError?.();
    window.speechSynthesis.speak(utter);
  } else {
    callbacks?.onEnd?.();
  }
}
