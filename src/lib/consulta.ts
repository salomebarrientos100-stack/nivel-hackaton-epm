import type { Hogar } from '../data';
import { normalizar } from './voz';

export type Filtro = { id: string; texto: string; prueba: (h: Hogar, todos: Hogar[]) => boolean };
export type Orden = { texto: string; valor: (h: Hogar) => number; desc: boolean };
export type Consulta = { filtros: Filtro[]; orden: Orden; limite: number | null; entendido: boolean };

const p = (todos: Hogar[], k: (h: Hogar) => number, q: number) => { const s = todos.map(k).sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const NUM: Record<string, number> = { uno: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };

/**
 * Interpreta una pregunta en español y la convierte en filtros visibles.
 * MVP: reglas locales sobre los datos (nada sale del computador). En producción, un modelo de lenguaje
 * produciría los mismos filtros estructurados, para que el analista siempre vea qué se aplicó.
 */
export function interpretar(texto: string): Consulta {
  const t = ` ${normalizar(texto)} `;
  const f: Filtro[] = [];
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  let orden: Orden = { texto: 'ICE, de menor a mayor', valor: (h) => h.ice, desc: false };

  if (has('punta', 'pico', 'noche', 'nocturn', '6 a 10', 'hora pico'))
    if (!has('poca punta', 'bajo en punta', 'baja punta', 'poco en punta')) {
      f.push({ id: 'punta', texto: 'Mucho consumo en punta (tercio más alto)', prueba: (h, all) => h.puntaShare >= p(all, (x) => x.puntaShare, 0.66) });
      orden = { texto: 'kW que puede mover de la punta', valor: (h) => h.kwPuntaMovible, desc: true };
    } else f.push({ id: 'puntaBaja', texto: 'Poco consumo en punta', prueba: (h, all) => h.puntaShare <= p(all, (x) => x.puntaShare, 0.33) });
  if (has('buen pago', 'buenos pagadores', 'paga bien', 'pagan bien', 'al dia', 'sin mora', 'cumplido', 'bajo riesgo', 'poco riesgo'))
    f.push({ id: 'pagoBueno', texto: 'Riesgo de pago bajo (menos de 35)', prueba: (h) => h.pago.riesgo < 35 });
  else if (has('mora', 'moros', 'riesgo', 'no pagan', 'deben', 'atrasad', 'cartera'))
    { f.push({ id: 'pagoMalo', texto: 'Riesgo de pago alto (50 o más)', prueba: (h) => h.pago.riesgo >= 50 }); orden = { texto: 'riesgo de pago, de mayor a menor', valor: (h) => h.pago.riesgo, desc: true }; }
  if (has('panel', 'solar', 'sol '))
    { f.push({ id: 'solar', texto: 'Candidatos a paneles solares (consumo diurno, buen pago, sin paneles)', prueba: (h) => h.productos.some((x) => x.id === 'solar') });
      orden = { texto: 'ahorro solar estimado al mes', valor: (h) => h.productos.find((x) => x.id === 'solar')?.pesosMes ?? 0, desc: true }; }
  if (has('ya tienen panel', 'prosum', 'generan', 'inyect', 'excedent'))
    f.push({ id: 'prosumidor', texto: 'Ya entregan energía a la red', prueba: (h) => h.solar });
  if (has('nevera', 'permanente', 'base', 'standby', 'vampiro', 'siempre encendid'))
    { f.push({ id: 'base', texto: 'Consumo permanente alto (más de 100 W)', prueba: (h) => h.base > 0.1 }); orden = { texto: 'consumo permanente', valor: (h) => h.base, desc: true }; }
  if (has('ducha', 'picos', 'cargas fuertes'))
    f.push({ id: 'picos', texto: 'Muchas horas con cargas fuertes', prueba: (h, all) => h.picosDia >= p(all, (x) => x.picosDia, 0.66) });
  if (has('alto consumo', 'gastan mucho', 'grandes', 'consumen mas') || (t.includes('mucho consumo') && !/mucho consumo (en|de) (la )?(punta|pico|noche)/.test(t)))
    f.push({ id: 'alto', texto: 'Consumo diario alto (tercio más alto)', prueba: (h, all) => h.kwhDia >= p(all, (x) => x.kwhDia, 0.66) });
  if (has('eficiente')) f.push({ id: 'seg-e', texto: 'Segmento eficiente', prueba: (h) => h.segmento === 'Eficiente' });
  if (has('prioritari', 'peores', 'atender primero')) f.push({ id: 'seg-p', texto: 'Segmento prioritario', prueba: (h) => h.segmento === 'Prioritario' });
  if (has('mejorable')) f.push({ id: 'seg-m', texto: 'Segmento mejorable', prueba: (h) => h.segmento === 'Mejorable' });
  if (has('variable', 'inestable', 'volatil')) f.push({ id: 'cv', texto: 'Consumo inestable de un día a otro', prueba: (h, all) => h.cv >= p(all, (x) => x.cv, 0.66) });
  for (const [k, nombre] of [['nocturn', 'Consumo nocturno'], ['diurno', 'Consumo diurno'], ['matutin', 'Consumo matutino'], ['parejo', 'Consumo parejo']] as const)
    if (t.includes(k)) f.push({ id: `arq-${k}`, texto: `Perfil: ${nombre}`, prueba: (h) => h.arquetipo === nombre });
  for (const [k, nombre] of [['loma verde', 'Loma Verde'], ['quebrada', 'La Quebrada'], ['mirador', 'El Mirador'], ['guadual', 'Los Guaduales']] as const)
    if (t.includes(k)) f.push({ id: `b-${k}`, texto: `Barrio ${nombre} (simulado)`, prueba: (h) => h.barrio === nombre });

  const mIce = t.match(/ice (mayor|mas|superior|encima|por encima) (de |que |a )?(\d+)/) ?? t.match(/ice (menor|menos|inferior|debajo|por debajo) (de |que |a )?(\d+)/);
  if (mIce) { const v = +mIce[3]; const may = /mayor|mas|superior|encima/.test(mIce[1]); f.push({ id: 'ice', texto: `ICE ${may ? 'mayor' : 'menor'} que ${v}`, prueba: (h) => (may ? h.ice > v : h.ice < v) }); }

  let limite: number | null = null;
  const mTop = t.match(/(?:los |las )?(\d+|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez) (?:mejores|hogares|primeros|casas|clientes|mas)/);
  if (mTop) limite = +(NUM[mTop[1]] ?? mTop[1]);
  if (has('mejor ice', 'mejores ice', 'mas eficientes')) orden = { texto: 'ICE, de mayor a menor', valor: (h) => h.ice, desc: true };

  return { filtros: f, orden, limite, entendido: f.length > 0 || limite != null };
}

export function aplicar(c: Consulta, todos: Hogar[]) {
  let r = todos.filter((h) => c.filtros.every((f) => f.prueba(h, todos)));
  r = [...r].sort((a, b) => (c.orden.desc ? c.orden.valor(b) - c.orden.valor(a) : c.orden.valor(a) - c.orden.valor(b)));
  return c.limite ? r.slice(0, c.limite) : r;
}

export const EJEMPLOS = [
  'Hogares con mucho consumo en punta que pagan bien',
  'Los 5 mejores candidatos a paneles solares',
  'Clientes en mora con consumo permanente alto',
  'Consumo nocturno en el barrio La Quebrada',
];
