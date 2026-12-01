import { useCallback, useEffect, useRef, useState } from 'react';
import VozWorker from './voz.worker?worker&inline';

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

// Voces de macOS hechas para jugar (Eddy, Flo, Grandpa...): suenan a robot, nunca se eligen.
const NOVEDAD = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bahh|bells|boing|bubbles|cellos|jester|organ|superstar|trinoids|whisper|wobble|zarvox|bad news|good news)\b/i;

/**
 * Puntaje de una voz: mejor si es de alta calidad (Premium, Mejorada, Natural) y latinoamericana.
 * Solo voces locales: una voz en línea enviaría el texto, con cifras del hogar, a un servidor externo.
 */
function puntaje(v: SpeechSynthesisVoice) {
  if (!v.lang.toLowerCase().startsWith('es') || !v.localService || NOVEDAD.test(v.name)) return -1;
  let p = 0;
  if (/premium|enhanced|mejorad|natural|neural|siri/i.test(v.name)) p += 10;
  const l = v.lang.toLowerCase().replace('_', '-');
  if (l === 'es-co') p += 6; else if (/es-(mx|us|419|ar|cl|pe|ve)/.test(l)) p += 4; else p += 1;
  if (/paulina|ximena|sabina|dalia|salome|camila|valentina|monica|mónica|helena|laura/i.test(v.name)) p += 2;
  return p;
}

let elegida: SpeechSynthesisVoice | null | undefined;
function vozAmable(): SpeechSynthesisVoice | null {
  if (elegida !== undefined) return elegida;
  const voces = window.speechSynthesis.getVoices();
  if (!voces.length) return null;
  const orden = voces.map((v) => [puntaje(v), v] as const).filter(([p]) => p >= 0).sort((a, b) => b[0] - a[0]);
  elegida = orden[0]?.[1] ?? null;
  return elegida;
}
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => { elegida = undefined; });
}

/** Cifras y siglas dichas como las diría una persona, no como se escriben. */
function paraDecir(t: string) {
  return t
    .replace(/\$\s?(\d[\d.]*\d|\d)/g, '$1 pesos')
    .replace(/(\d) kWp\b/g, '$1 kilovatios pico')
    .replace(/(\d) kWh\b/g, '$1 kilovatios hora')
    .replace(/(\d)\s?%/g, '$1 por ciento')
    .replace(/(\d+) p\. m\./g, (_, h) => `${h} de la ${+h >= 7 ? 'noche' : 'tarde'}`)
    .replace(/(\d+) a\. m\./g, (_, h) => `${h} de la ${+h < 5 || +h === 12 ? 'madrugada' : 'mañana'}`)
    .replace(/(\d+) m\./g, '$1 del mediodía')
    .replace(/\blas 1 del? /g, (m) => m.replace('las', 'la'));
}

/** La voz del sistema: solo se usa si la voz de Chigüi no pudo cargar. */
function hablarSistema(frases: string[]) {
  if (!('speechSynthesis' in window)) return;
  const s = window.speechSynthesis;
  const voz = vozAmable();
  for (const f of frases) {
    const u = new SpeechSynthesisUtterance(f);
    u.voice = voz; u.lang = voz?.lang ?? 'es-CO'; u.rate = 0.94; u.pitch = 1.12;
    s.speak(u);
  }
}

// ---- La voz de Chigüi: modelo de voz que corre en el navegador (ver voz.worker.ts) ----
export const VOCES = ['F1', 'F2', 'F3', 'F4', 'F5'] as const;
const guardada = typeof localStorage !== 'undefined' ? localStorage.getItem('nivel-voz') : null;
export const VOZ_CHIGUI = { voz: VOCES.includes(guardada as never) ? (guardada as string) : 'F2', speed: 1.05, tono: 1.06 };
/** Cambia la voz de Chigüi y la recuerda en este navegador. */
export function elegirVoz(v: string) { VOZ_CHIGUI.voz = v; try { localStorage.setItem('nivel-voz', v); } catch { /* sin almacenamiento */ } }
export type EstadoVoz = { fase: 'inactiva' | 'cargando' | 'lista' | 'fallo'; avance: number };
let estadoVoz: EstadoVoz = { fase: 'inactiva', avance: 0 };
const oyentes = new Set<(e: EstadoVoz) => void>();
const fijar = (e: EstadoVoz) => { estadoVoz = e; oyentes.forEach((f) => f(e)); };

let worker: Worker | null = null;
const pendientes = new Map<number, (a: { audio: Float32Array; sr: number } | null) => void>();
const bajado: Record<string, [number, number]> = {};
function obrero() {
  if (worker) return worker;
  worker = new VozWorker();
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data;
    if (m.tipo === 'progreso') {
      bajado[m.file] = [m.loaded ?? 0, m.total ?? 0];
      const [l, t] = Object.values(bajado).reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
      fijar({ fase: 'cargando', avance: t ? l / 262e6 : 0 });
    } else if (m.tipo === 'lista') fijar({ fase: 'lista', avance: 1 });
    else if (m.tipo === 'fallo') fijar({ fase: 'fallo', avance: 0 });
    else if (m.tipo === 'audio') { pendientes.get(m.id)?.({ audio: m.audio, sr: m.sr }); pendientes.delete(m.id); }
    else if (m.tipo === 'error') { pendientes.get(m.id)?.(null); pendientes.delete(m.id); }
  };
  return worker;
}

/** Empieza a bajar la voz de Chigüi (unos 260 MB la primera vez; luego queda en el navegador). */
export function prepararVoz() {
  if (typeof window === 'undefined' || estadoVoz.fase === 'lista' || estadoVoz.fase === 'cargando') return;
  fijar({ fase: 'cargando', avance: 0 });
  obrero().postMessage({ tipo: 'cargar' });
}

export function useVozChigui() {
  const [e, setE] = useState(estadoVoz);
  useEffect(() => { oyentes.add(setE); return () => { oyentes.delete(setE); }; }, []);
  return e;
}

let ctx: AudioContext | null = null;
/** El navegador solo deja sonar audio después de un toque: se llama en el clic que abre a Chigüi. */
export function despertarAudio() { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); }
let turno = 0;
let sonando: AudioBufferSourceNode | null = null;
let siguienteId = 1;
const sintetizar = (texto: string) => new Promise<{ audio: Float32Array; sr: number } | null>((ok) => {
  const id = siguienteId++;
  pendientes.set(id, ok);
  obrero().postMessage({ tipo: 'decir', id, texto, voz: VOZ_CHIGUI.voz, speed: VOZ_CHIGUI.speed });
});

/** Lee una respuesta en voz alta con la voz de Chigüi, frase por frase: mientras suena una, se arma la siguiente. */
export async function hablar(texto: string) {
  if (typeof window === 'undefined') return;
  const mio = ++turno;
  sonando?.stop(); sonando = null;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  const frases = paraDecir(texto).split(/(?<=[.:!?])\s+/).map((f) => f.trim()).filter(Boolean); // corta en el punto final, no en el de 12.345
  if (estadoVoz.fase === 'fallo' || typeof Worker === 'undefined') { hablarSistema(frases); return; }
  despertarAudio();
  if (ctx!.state === 'suspended') await ctx!.resume();
  prepararVoz();
  const audios = frases.map((f) => sintetizar(f));
  for (const a of audios) {
    const r = await a;
    if (mio !== turno) return;
    if (!r) { hablarSistema(frases); return; }
    const buf = ctx!.createBuffer(1, r.audio.length, r.sr);
    buf.copyToChannel(new Float32Array(r.audio), 0);
    const src = ctx!.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = VOZ_CHIGUI.tono; // un poco más agudo y ágil: suena más alegre
    src.connect(ctx!.destination);
    sonando = src;
    await new Promise<void>((fin) => { src.onended = () => fin(); src.start(); });
    if (mio !== turno) return;
  }
  sonando = null;
}

/** Calla a Chigüi. */
export function callar() { turno++; sonando?.stop(); sonando = null; if ('speechSynthesis' in window) window.speechSynthesis.cancel(); }

export const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¿?¡!.,]/g, ' ').replace(/\s+/g, ' ').trim();
