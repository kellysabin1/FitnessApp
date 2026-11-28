// Voice-to-text for text fields, using the browser's built-in speech recognition (Web Speech API).
// Audio goes to the phone/browser's own speech service (Apple's on iPhone) — rep. only receives the text.
// Where it isn't available, the mic button hides; the keyboard's own dictation mic still works everywhere.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

const Ctor = (): (new () => Recognition) | null => {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export const voiceSupported = () => !!Ctor();

/** Join dictated words onto what's already typed, with sensible spacing and a capital at the start. */
export function appendDictation(current: string, spoken: string) {
  const words = spoken.trim();
  if (!words) return current;
  if (!current.trim()) return words.charAt(0).toUpperCase() + words.slice(1);
  return current.replace(/\s*$/, '') + ' ' + words;
}

let active: Recognition | null = null; // one field listens at a time

/**
 * Start/stop listening. Finished phrases are passed to `onText`; `interim` shows words as they're heard.
 * Errors come back as a short, human message.
 */
export function useDictation(onText: (spoken: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const cb = useRef(onText);
  useEffect(() => {
    cb.current = onText;
  }, [onText]);
  useEffect(() => () => rec.current?.abort(), []);

  const stop = useCallback(() => rec.current?.stop(), []);

  const start = useCallback(() => {
    const C = Ctor();
    if (!C) return;
    active?.abort();
    const r = new C();
    r.lang = typeof navigator !== 'undefined' ? navigator.language || 'en-US' : 'en-US';
    r.interimResults = true;
    r.continuous = false; // stops on its own after a pause
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      let finalText = '';
      let partial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else partial += res[0].transcript;
      }
      setInterim(partial);
      if (finalText) cb.current(finalText);
    };
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      setError(
        e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? 'Microphone is off for rep. — allow it in Settings, or use the keyboard’s mic.'
          : 'Couldn’t hear that — try again.',
      );
    };
    r.onend = () => {
      setListening(false);
      setInterim('');
      if (active === r) active = null;
    };
    rec.current = r;
    active = r;
    setError(null);
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
    }
  }, []);

  return { supported: voiceSupported(), listening, interim, error, start, stop };
}
