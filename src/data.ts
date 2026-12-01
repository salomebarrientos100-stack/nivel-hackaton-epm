import { useEffect, useState } from 'react';

export type Factura = { fecha: string; vence: string; pago: string | null; estado: string; valor: number; kwh: number; precio: number; subsidio: number; intereses: number; excedentes: number; diasTarde: number | null };
/** Un producto del portafolio de EPM recomendado a un hogar, con su prioridad y las señales de los datos que lo justifican. */
export type Producto = { id: string; codigo: string; nombre: string; que: string; prioridad: number; puntaje: number; senales: string[]; senal: string; kwhMes: number; pesosMes: number; nota: string; kwp?: number };
/** Nombre corto para tablas: sin el paréntesis. */
export const nombreCorto = (p: Producto) => p.nombre.replace(/\s*\(.*\)$/, '');
export type Senal = { kwhMes: number; nota: string };
export type Hogar = {
  id: string; cuenta: string; categoria: string; desde: string; hasta: string; dias: number;
  kwhDia: number; base: number; puntaDia: number; puntaShare: number; mediodia: number; nocheExtra: number; picosDia: number; cv: number;
  reactivaRatio: number; solarKwh: number; solar: boolean;
  perfil: number[]; semana: number[]; finde: number[]; inyeccion: number[]; picos24: number[];
  heatmap: { mes: string; h: number[] }[]; daily: [string, number][];
  hoy: { fecha: string; horas: (number | null)[] }; puntaUlt28: number; puntaPrev28: number;
  precioKwh: number; facturas: Factura[]; mora: { factura: string; vence: string; dias: number }[];
  pago: { facturas: number; tarde: number; pendientes: number; moraMaxDias: number; riesgo: number; pMora?: number; riesgoRegla: number; fuente: 'modelo' | 'regla' };
  sub: { punta: number; eficiencia: number; estabilidad: number; pago: number }; ice: number; segmento: 'Eficiente' | 'Mejorable' | 'Prioritario';
  facturaMedia: number; arquetipo: string;
  senales: { permanente: Senal; noche: Senal; picos: Senal; resto: Senal; solar: Senal | null };
  productos: Producto[]; kwPuntaMovible: number; barrio: string; barrioSimulado: boolean;
};
export type Intervalo = { v: number; lo: number; hi: number };
export type Modelo = { nombre: string; variables: string; C: number; facturas: number; auc: number; aucLo: number; aucHi: number; aucBase: number; aucTiempo: number; aucTiempoBase: number };
export type Datos = {
  generado: string; fuente: string; supuestos: { punta: number[]; litrosPorKwh: number; hsp: number; pesos: Record<string, number> }; promedio: number[]; hogares: Hogar[];
  /** Salidas del notebook (null si no se ha corrido): modelo de mora validado y El Niño en el escenario base. */
  modelo: Modelo | null;
  nino: { MW: Intervalo; GWh: Intervalo; alto_riesgo: Intervalo; cartera_mes: Intervalo } | null;
};

/** De dónde sale el riesgo de pago, para las notas de origen. */
export const fuenteRiesgo = (d: Datos) => d.modelo
  ? `modelo de mora del notebook, validado en ${d.modelo.facturas} facturas (AUC ${d.modelo.auc.toFixed(2).replace('.', ',')})`
  : 'regla provisional sobre las facturas; corra el notebook para usar el modelo';

let cache: Promise<Datos> | null = null;
declare global { interface Window { __NIVEL_DATOS__?: Datos } }
// En nivel.html (npm run html) los datos vienen dentro del archivo; en el servidor se piden a /data.
export const cargar = () => (cache ??= window.__NIVEL_DATOS__ ? Promise.resolve(window.__NIVEL_DATOS__) : fetch('/data/hogares.json').then((r) => { if (!r.ok) throw new Error(`No se encontró el archivo de datos (${r.status})`); return r.json(); }));

export type Estado = { estado: 'cargando' } | { estado: 'error'; mensaje: string } | { estado: 'listo'; datos: Datos };
export function useDatos(): Estado {
  const [s, set] = useState<Estado>({ estado: 'cargando' });
  useEffect(() => {
    let vivo = true;
    cargar().then((datos) => vivo && set({ estado: 'listo', datos })).catch((e) => { cache = null; if (vivo) set({ estado: 'error', mensaje: String(e.message ?? e) }); });
    return () => { vivo = false; };
  }, []);
  return s;
}

export const PUNTA = [18, 19, 20, 21];
export const esPunta = (h: number) => PUNTA.includes(h);

const cop = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const num = (d = 0) => new Intl.NumberFormat('es-CO', { maximumFractionDigits: d, minimumFractionDigits: d });
export const pesos = (v: number) => cop.format(Math.round(v)).replace(/\s/g, ' ');
export const n0 = (v: number) => num(0).format(v);
export const n1 = (v: number) => num(1).format(v);
export const n2 = (v: number) => num(2).format(v);
export const kwh = (v: number, d = 1) => `${num(d).format(v)} kWh`;
export const hora = (h: number) => { const hh = ((h % 24) + 24) % 24; const s = hh === 0 ? '12 a. m.' : hh < 12 ? `${hh} a. m.` : hh === 12 ? '12 m.' : `${hh - 12} p. m.`; return s; };
export const horaCorta = (h: number) => { const hh = ((h % 24) + 24) % 24; return hh === 0 ? '12a' : hh < 12 ? `${hh}a` : hh === 12 ? '12m' : `${hh - 12}p`; };
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const mes = (ym: string) => `${MESES[+ym.slice(5, 7) - 1]} ${ym.slice(2, 4)}`;
export const fecha = (d: string) => `${+d.slice(8, 10)} ${MESES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;

/** La hora "actual" del reloj, usada sobre el último día medido de cada hogar. */
export const horaActual = () => new Date().getHours();

export const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** A quién salva: equivalencias calculadas con los mismos datos del reto. */
export function equivalencias(kwhAhorrados: number, d: Datos) {
  const baseVecino = median(d.hogares.map((h) => h.base));          // kWh por hora que un hogar del reto gasta siempre
  const puntaVecino = median(d.hogares.map((h) => h.puntaDia / PUNTA.length));
  return {
    litros: kwhAhorrados * d.supuestos.litrosPorKwh,
    horasNeveraVecino: kwhAhorrados / baseVecino,
    hogaresEnPunta: kwhAhorrados / puntaVecino,
    baseVecino, puntaVecino,
  };
}
