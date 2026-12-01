/// <reference lib="webworker" />
// La voz de Chigüi: un modelo de voz (Supertonic 2) que corre dentro del navegador.
// El texto nunca sale del computador; de internet solo se bajan el motor y el modelo, una vez, y quedan en caché.
// El motor (Transformers.js) se carga del CDN al usarse, para no inflar la app ni nivel.html.
const MOTOR = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

const MODELO = 'onnx-community/Supertonic-TTS-2-ONNX';
const vozUrl = (v: string) => `https://huggingface.co/${MODELO}/resolve/main/voices/${v}.bin`;

type Tts = (texto: string, o: Record<string, unknown>) => Promise<{ audio: Float32Array; sampling_rate: number }>;
let tts: Promise<Tts> | null = null;

function cargar() {
  if (tts) return tts;
  const progreso = (p: { status: string; progress?: number; file?: string; loaded?: number; total?: number }) => {
    if (p.status === 'progress' && p.file?.endsWith('_data')) postMessage({ tipo: 'progreso', file: p.file, loaded: p.loaded, total: p.total });
  };
  tts = import(/* @vite-ignore */ MOTOR).then(({ env, pipeline }) => {
    env.allowLocalModels = false;
    const crear = (device: 'webgpu' | 'wasm') => pipeline('text-to-speech', MODELO, { device, progress_callback: progreso }) as Promise<Tts>;
    return 'gpu' in navigator ? crear('webgpu').catch(() => crear('wasm')) : crear('wasm');
  })
    .then((t) => { postMessage({ tipo: 'lista' }); return t; })
    .catch((e) => { tts = null; postMessage({ tipo: 'fallo', error: String(e) }); throw e; });
  return tts;
}

self.onmessage = async (e: MessageEvent<{ tipo: 'cargar' } | { tipo: 'decir'; id: number; texto: string; voz: string; speed: number }>) => {
  const m = e.data;
  if (m.tipo === 'cargar') { cargar().catch(() => {}); return; }
  try {
    const t = await cargar();
    const out = await t(`<es>${m.texto}</es>`, { speaker_embeddings: vozUrl(m.voz), num_inference_steps: 8, speed: m.speed });
    postMessage({ tipo: 'audio', id: m.id, audio: out.audio, sr: out.sampling_rate }, [out.audio.buffer]);
  } catch (err) {
    postMessage({ tipo: 'error', id: m.id, error: String(err) });
  }
};
