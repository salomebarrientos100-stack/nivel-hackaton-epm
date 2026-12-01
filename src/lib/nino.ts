import type { Hogar } from '../data';

export type Escenario = { adopcion: number; movible: number; reduccion: number; alza: number; clientes: number };
export const ESCENARIO_BASE: Escenario = { adopcion: 0.15, movible: 0.3, reduccion: 0.02, alza: 0.2, clientes: 1_000_000 };

// Semilla fija: los intervalos no cambian entre visitas.
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

/**
 * Aporte por hogar con un escenario: kW quitados en punta, kWh ahorrados al año, si está en alto riesgo de mora
 * y cuántos pesos más al mes le suma el alza. Igual que el notebook: el modelo no muestra que una factura más cara
 * suba la mora, así que el alza no cambia quién está en riesgo; cambia cuánta plata queda expuesta.
 */
export function porHogar(h: Hogar, e: Escenario) {
  const kwPunta = (h.puntaDia / 4) * e.movible;                       // kW promedio desplazados fuera de 6 a 10 p. m.
  const kwhAno = h.kwhDia * 365 * e.reduccion + (h.productos.some((p) => p.id === 'permanente') ? h.base * 0.35 * 24 * 365 * 0.3 : 0);
  const enRiesgo = h.pago.riesgo >= 50;
  return { kwPunta, kwhAno, enRiesgo, carteraMes: enRiesgo ? h.facturaMedia * e.alza : 0 };
}

/** Extrapola la muestra a `clientes` hogares y da un intervalo del 90 % por remuestreo (bootstrap). */
export function simular(hogares: Hogar[], e: Escenario) {
  const filas = hogares.map((h) => porHogar(h, e));
  const media = (xs: typeof filas) => ({
    kw: xs.reduce((s, x) => s + x.kwPunta, 0) / xs.length,
    kwh: xs.reduce((s, x) => s + x.kwhAno, 0) / xs.length,
    riesgo: xs.filter((x) => x.enRiesgo).length / xs.length,
    cartera: xs.reduce((s, x) => s + x.carteraMes, 0) / xs.length,
  });
  const m = media(filas);
  const r = rng(42); const B = 2000; const boots: ReturnType<typeof media>[] = [];
  for (let b = 0; b < B; b++) boots.push(media(filas.map(() => filas[Math.floor(r() * filas.length)])));
  const q = (k: 'kw' | 'kwh' | 'riesgo' | 'cartera', p: number) => { const s = boots.map((x) => x[k]).sort((a, b) => a - b); return s[Math.floor(p * (B - 1))]; };
  const escala = e.clientes * e.adopcion;
  const mw = (v: number) => (v * escala) / 1000;
  const gwh = (v: number) => (v * escala) / 1e6;
  const cli = (v: number) => v * e.clientes;
  const millones = (v: number) => (v * e.clientes) / 1e6;
  return {
    muestra: { kwPunta: filas.reduce((s, x) => s + x.kwPunta * e.adopcion, 0), enRiesgo: filas.filter((x) => x.enRiesgo).length },
    mw: { v: mw(m.kw), lo: mw(q('kw', 0.05)), hi: mw(q('kw', 0.95)) },
    gwh: { v: gwh(m.kwh), lo: gwh(q('kwh', 0.05)), hi: gwh(q('kwh', 0.95)) },
    riesgo: { v: cli(m.riesgo), lo: cli(q('riesgo', 0.05)), hi: cli(q('riesgo', 0.95)), pct: m.riesgo },
    cartera: { v: millones(m.cartera), lo: millones(q('cartera', 0.05)), hi: millones(q('cartera', 0.95)) },
  };
}

/** Curva de costo del ahorro: hogares ordenados por kW movible, acumulado. */
export function curvaCosto(hogares: Hogar[], e: Escenario) {
  const xs = hogares.map((h) => ({ id: h.id, kw: porHogar(h, e).kwPunta })).sort((a, b) => b.kw - a.kw);
  let acc = 0; return xs.map((x) => ({ ...x, acc: (acc += x.kw) }));
}

/** Tamaño de muestra por grupo para un piloto A/B (prueba t de dos colas). */
export function tamanoMuestra(sigma: number, delta: number, alpha = 0.05, poder = 0.8) {
  const za = alpha === 0.05 ? 1.96 : 2.576, zb = poder === 0.8 ? 0.8416 : 1.2816;
  return Math.ceil((2 * (za + zb) ** 2 * sigma ** 2) / delta ** 2);
}
