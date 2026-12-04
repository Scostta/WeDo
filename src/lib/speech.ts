"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

// Minimal Web Speech API types (not in TypeScript's DOM lib).
type RecognitionResultList = ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: RecognitionResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

// Once dictation fails (no permission, no service…), hide the mic for the rest of the session.
let broken = false;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
function markBroken() {
  broken = true;
  listeners.forEach((fn) => fn());
}

/** Whether voice input can be offered here (false on the server and after a failure). */
export function useSpeechSupported(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => !broken && recognitionCtor() !== null,
    () => false,
  );
}

/** Dictation in Spanish with live (interim) text. */
export function useSpeech() {
  const supported = useSpeechSupported();
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [failed, setFailed] = useState(false);
  const current = useRef<Recognition | null>(null);

  const stop = useCallback(() => current.current?.stop(), []);

  const start = useCallback((continuous: boolean) => {
    const Ctor = recognitionCtor();
    if (!Ctor || broken) return;
    current.current?.abort();
    const r = new Ctor();
    r.lang = "es-ES";
    r.continuous = continuous;
    r.interimResults = true;
    r.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i]![0]!.transcript;
      setTranscript(text.trim());
    };
    r.onerror = (e) => {
      // Silence or a manual stop aren't failures.
      if (e.error === "no-speech" || e.error === "aborted") return;
      markBroken();
      setFailed(true);
    };
    r.onend = () => setListening(false);
    current.current = r;
    setTranscript("");
    try {
      r.start();
      setListening(true);
    } catch {
      markBroken();
      setFailed(true);
    }
  }, []);

  useEffect(() => () => current.current?.abort(), []);

  return { supported, listening, transcript, failed, start, stop };
}
