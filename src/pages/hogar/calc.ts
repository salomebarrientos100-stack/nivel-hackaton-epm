import { PUNTA, esPunta, equivalencias, type Datos, type Hogar } from '../../data';
import type { Animo } from '../../components/Chigui';

/** La hora elegida sobre el último día medido del hogar: cuánto gasta y qué pasa si deja de consumir. */
export function enLaHora(h: Hogar, d: Datos, hr: number) {
  // Un día típico del hogar (promedio del año para esa hora): más estable que un solo día medido.
  const kwhHora = h.perfil[hr];
  const evitables = Math.max(0, kwhHora - h.base);                 // lo que se puede apagar: todo menos lo permanente
  const pesosHora = evitables * h.precioKwh;
  const eq = equivalencias(evitables, d);
  const restantePunta = PUNTA.filter((p) => p >= hr).reduce((s, p) => s + Math.max(0, h.perfil[p] - h.base), 0);
  return { kwhHora, evitables, pesosHora, pesosMes: pesosHora * 30, litrosMes: eq.litros * 30, eq, punta: esPunta(hr), restantePunta, pesosPunta: restantePunta * h.precioKwh, minimo: evitables < 0.02 };
}

export const SUB_NOMBRE: Record<string, string> = { punta: 'la hora pico', eficiencia: 'tu consumo total', estabilidad: 'la regularidad', pago: 'tus pagos' };

export function animoDe(h: Hogar, hr: number): Animo {
  if (hr >= 0 && hr < 5) return 'dormido';
  if (esPunta(hr) && h.perfil[hr] - h.base > 0.05) return 'preocupado';
  if (h.ice >= 60) return 'feliz';
  return 'atento';
}

/** Nivel del embalse de Chigüi: sube con el ICE y con lo que el hogar redujo su punta en las últimas cuatro semanas. */
export function nivelDe(h: Hogar) {
  const mejora = h.puntaPrev28 > 0 ? (h.puntaPrev28 - h.puntaUlt28) / h.puntaPrev28 : 0;
  return Math.max(0.12, Math.min(0.95, h.ice / 110 + mejora));
}

/** El embalse si apagas lo evitable a la hora `hr`: sube hasta 0.3 en la hora en que más puedes apagar. */
export function nivelSiApagas(h: Hogar, hr: number) {
  const maxEvitable = Math.max(...h.perfil.map((v) => v - h.base), 0.01);
  const sube = 0.3 * Math.max(0, h.perfil[hr] - h.base) / maxEvitable;
  return { antes: nivelDe(h), despues: Math.min(0.98, nivelDe(h) + sube), sube };
}

export function prediccionFactura(h: Hogar) {
  const ult = h.facturas.slice(-3);
  const kwhMes = h.kwhDia * 30;
  const promedio = ult.length ? ult.reduce((s, f) => s + f.valor, 0) / ult.length : 0;
  const porKwh = ult.length ? ult.reduce((s, f) => s + f.valor, 0) / Math.max(1, ult.reduce((s, f) => s + f.kwh, 0)) : h.precioKwh;
  return { valor: Math.round(kwhMes * porKwh), promedio: Math.round(promedio), kwhMes };
}

export function rankingBarrios(d: Datos) {
  const barrios = [...new Set(d.hogares.map((h) => h.barrio))];
  return barrios.map((b) => {
    const hs = d.hogares.filter((h) => h.barrio === b);
    const ant = hs.reduce((s, h) => s + h.puntaPrev28, 0), act = hs.reduce((s, h) => s + h.puntaUlt28, 0);
    return { barrio: b, hogares: hs.length, cambio: ant ? (act - ant) / ant : 0, puntaAct: act / hs.length };
  }).sort((a, b) => a.cambio - b.cambio);
}
