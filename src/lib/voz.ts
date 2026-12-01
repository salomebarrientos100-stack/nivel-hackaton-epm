import { useCallback, useEffect, useRef, useState } from 'react';

type Rec = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const Ctor = (): (new () => Rec) | null => {
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as (new () => Rec) | null;
};

export const vozDisponible = () => typeof window !== 'undefined' && !!Ctor();

/** Escucha una frase en español. Estados: inactivo, escuchando, error. */
export function useEscucha(onFrase: (texto: string) => void) {
  const [estado, setEstado] = useState<'inactivo' | 'escuchando' | 'error'>('inactivo');
  const [parcial, setParcial] = useState('');
  const [error, setError] = useState('');
  const rec = useRef<Rec | null>(null);
  const cb = useRef(onFrase); cb.current = onFrase;

  const escuchar = useCallback(() => {
    const C = Ctor();
    if (!C) { setEstado('error'); setError('Este navegador no reconoce voz. Usa Chrome o Safari, o escribe la pregunta.'); return; }
    const r = new C(); rec.current = r;
    r.lang = 'es-CO'; r.interimResults = true; r.continuous = false;
    r.onresult = (e) => {
      const res = e.results[e.results.length - 1];
      const t = res[0].transcript;
      setParcial(t);
      if (res.isFinal) { cb.current(t); setParcial(''); }
    };
    r.onerror = (e) => { setEstado('error'); setError(e.error === 'not-allowed' ? 'No hay permiso para usar el micrófono. Actívalo en el navegador o escribe la pregunta.' : 'No te escuché bien. Intenta de nuevo o escribe la pregunta.'); };
    r.onend = () => setEstado((s) => (s === 'error' ? s : 'inactivo'));
    setError(''); setEstado('escuchando'); r.start();
  }, []);
  const parar = useCallback(() => { rec.current?.stop(); }, []);
  useEffect(() => () => rec.current?.stop(), []);
  return { estado, parcial, error, escuchar, parar };
}

/** Lee una respuesta en voz alta, con voz en español si el sistema tiene una. */
export function hablar(texto: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto);
  const voces = window.speechSynthesis.getVoices();
  u.voice = voces.find((v) => v.lang === 'es-CO') ?? voces.find((v) => v.lang.startsWith('es-4')) ?? voces.find((v) => v.lang.startsWith('es')) ?? null;
  u.lang = u.voice?.lang ?? 'es-CO'; u.rate = 1.02;
  window.speechSynthesis.speak(u);
}

export const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();
