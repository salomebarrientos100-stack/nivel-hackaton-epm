#!/usr/bin/env node
// Lee los CSV del reto y escribe public/data/hogares.json (ignorado por git: los datos del reto no se suben).
// Uso: node scripts/build-data.mjs [carpeta-de-datos]   (por defecto ~/Downloads/datos-reto)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const DIR = process.argv[2] ?? path.join(os.homedir(), 'Downloads', 'datos-reto');
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public', 'data', 'hogares.json');

// Supuestos (todos visibles en la app)
const PUNTA = [18, 19, 20, 21];            // 6:00 p. m. a 9:59 p. m.
const LITROS_POR_KWH = 680;                 // caída de 600 m, eficiencia 90 %: 1000·9,81·600·0,9 J/m³ ≈ 1,47 kWh/m³
const HSP = 4;                              // horas sol pico al día supuestas para estimar paneles
const PESOS = { punta: 0.3, eficiencia: 0.25, pago: 0.25, estabilidad: 0.2 };
// Portafolio de productos de EPM, tal como lo entrega el reto (portafolio.csv).
const CATALOGO = {
  EFICIENCIA: { nombre: 'Eficiencia energética (diagnóstico energético profundo)', que: 'Visita técnica que identifica dónde se pierde energía en el hogar y qué cambiar para consumir menos.' },
  SOLAR: { nombre: 'Solar', que: 'Paneles en el techo para que el hogar genere su propia energía.' },
  SOLAR_COMUNITARIA: { nombre: 'Solar comunitaria (VPP)', que: 'Participar en una planta solar virtual o en programas de respuesta de la demanda, sin instalar nada en casa.' },
  SOLAR_BATERIAS: { nombre: 'Solar + Baterías', que: 'Paneles con almacenamiento para usar la energía generada en otros momentos del día.' },
  EPM_A_TU_PUERTA: { nombre: 'EPM a tu puerta', que: 'Servicios técnicos para el hogar: instalación, reparación y mantenimiento de electro y gasodomésticos; reparación de redes internas de agua, gas y energía; y asistencias contra imprevistos 24/7 por suscripción.' },
  PREPAGO: { nombre: 'Energía prepago', que: 'Pagar la energía por adelantado y controlar el gasto.' },
};

// Salida del notebook (notebook/salidas/modelo_app.json): riesgo del modelo de mora, ICE y El Niño. Si no existe, se usa la regla provisional.
const MODELO_PATH = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'notebook', 'salidas', 'modelo_app.json');
const NB = fs.existsSync(MODELO_PATH) ? JSON.parse(fs.readFileSync(MODELO_PATH, 'utf8')) : null;

const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r/g, '').trim().split('\n');
const splitCsv = (l) => { const r = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') { q = !q; continue; } if (ch === ',' && !q) { r.push(cur); cur = ''; continue; } cur += ch; } r.push(cur); return r; };
const pyList = (s) => { try { return JSON.parse(s.replace(/'/g, '"').replace(/\bNone\b/g, 'null').replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false')); } catch { return []; } };
const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const coma = (x) => String(r2(x)).replace('.', ',');   // decimales como se escriben en Colombia

// ---------- consumos ----------
const H = {};
{
  const lines = read('consumos.csv'); lines.shift();
  for (const l of lines) {
    const c = l.split(',');
    const id = c[0], d = c[1], cons = +c[2], inj = +c[3] || 0, react = +c[4] || 0;
    if (Number.isNaN(cons)) continue;
    const h = H[id] ??= { rows: [] };
    h.rows.push([d, cons, inj, react]);
  }
}

const hogares = [];
for (const id of Object.keys(H).sort()) {
  const rows = H[id].rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const prof = Array(24).fill(0), profN = Array(24).fill(0);
  const wk = Array(24).fill(0), wkN = Array(24).fill(0), we = Array(24).fill(0), weN = Array(24).fill(0);
  const inj24 = Array(24).fill(0);
  const days = new Map();
  const heat = {}; // 'YYYY-MM' -> [24 sums, 24 counts]
  let injTot = 0, reactTot = 0, consTot = 0;
  const all = [];
  const byHr = Array.from({ length: 24 }, () => []);
  for (const [d, cons, inj, react] of rows) {
    const day = d.slice(0, 10), hr = +d.slice(11, 13), ym = d.slice(0, 7);
    const dow = new Date(day + 'T12:00:00Z').getUTCDay();
    prof[hr] += cons; profN[hr]++;
    if (dow === 0 || dow === 6) { we[hr] += cons; weN[hr]++; } else { wk[hr] += cons; wkN[hr]++; }
    inj24[hr] += inj;
    const dd = days.get(day) ?? { kwh: 0, n: 0, hours: Array(24).fill(null), inj: 0 };
    dd.kwh += cons; dd.n++; dd.hours[hr] = cons; dd.inj += inj; days.set(day, dd);
    const hm = heat[ym] ??= [Array(24).fill(0), Array(24).fill(0)]; hm[0][hr] += cons; hm[1][hr]++;
    injTot += inj; reactTot += react; consTot += cons; all.push(cons); byHr[hr].push(cons);
  }
  const p24 = prof.map((s, i) => s / (profN[i] || 1));
  const fullDays = [...days.entries()].filter(([, v]) => v.n >= 22);
  const dailyKwh = fullDays.map(([, v]) => v.kwh);
  const kwhDia = mean(dailyKwh);
  const base = pct(all.filter((x) => x > 0), 0.1);                  // consumo permanente (kWh por hora)
  const puntaDia = PUNTA.reduce((s, h) => s + p24[h], 0);
  const mediodia = mean([10, 11, 12, 13, 14].map((h) => p24[h]));
  const nocheExtra = Math.max(0, mean([18, 19, 20, 21, 22].map((h) => p24[h])) - base);
  // Cargas fuertes y cortas (ducha, horno, plancha): horas por encima del 3 % más alto del propio hogar
  // (y al menos 0,25 kWh sobre su base). Lo que se cuenta es lo que pasa de la mediana de esa hora del día.
  const umbralPico = Math.max(base + 0.25, pct(all, 0.97));
  const picos24 = byHr.map((v) => { const med = pct(v, 0.5); return mean(v.map((x) => (x > umbralPico ? Math.max(0, x - med) : 0))); });
  const picos = all.filter((x) => x > umbralPico).length / Math.max(1, fullDays.length); // horas fuertes por día
  const dayIdx = days.size;
  const daily = fullDays.slice(-365).map(([d, v]) => [d, r2(v.kwh)]);
  const months = Object.keys(heat).sort().slice(-12);
  const heatmap = months.map((m) => ({ mes: m, h: heat[m][0].map((s, i) => r3(s / (heat[m][1][i] || 1))) }));
  // último día completo y la semana anterior (para "hoy" y el reto de barrios)
  const lastDay = fullDays.at(-1);
  const last28 = fullDays.slice(-28), prev28 = fullDays.slice(-56, -28);
  const puntaDe = (arr) => mean(arr.map(([, v]) => PUNTA.reduce((s, h) => s + (v.hours[h] ?? 0), 0)));
  hogares.push({
    id, desde: rows[0][0].slice(0, 10), hasta: rows.at(-1)[0].slice(0, 10), dias: dayIdx,
    kwhDia: r2(kwhDia), base: r3(base), puntaDia: r2(puntaDia), puntaShare: r3(puntaDia / (p24.reduce((a, b) => a + b, 0) || 1)),
    mediodia: r3(mediodia), nocheExtra: r3(nocheExtra), picosDia: r2(picos), cv: r3(sd(dailyKwh) / (kwhDia || 1)),
    reactivaRatio: r3(reactTot / (consTot || 1)), solarKwh: r2(injTot), solar: injTot > 10,
    perfil: p24.map(r3), semana: wk.map((s, i) => r3(s / (wkN[i] || 1))), finde: we.map((s, i) => r3(s / (weN[i] || 1))),
    picos24: picos24.map(r3),
    inyeccion: inj24.map((s, i) => r3(s / (profN[i] || 1))),
    heatmap, daily,
    hoy: { fecha: lastDay[0], horas: lastDay[1].hours.map((x) => (x == null ? null : r3(x))) },
    puntaUlt28: r3(puntaDe(last28)), puntaPrev28: r3(puntaDe(prev28)),
  });
}

// ---------- facturas y pagos ----------
const cuentas = Object.fromEntries(read('cuentas.csv').slice(1).map((l) => { const c = l.split(','); return [c[2], { cuenta: c[0], categoria: c[1] }]; }));
const billToService = Object.fromEntries(read('fecha_pago.csv').slice(1).map((l) => l.split(',')));
const mora = {};
for (const l of read('dias_mora.csv').slice(1)) { const [bill, due, days] = l.split(','); const s = billToService[bill]; if (s) (mora[s] ??= []).push({ factura: bill, vence: due, dias: +days }); }

const facturas = {};
{
  const lines = read('facturas.csv'); lines.shift();
  for (const l of lines) {
    const r = splitCsv(l);
    const [id, , fecha, vence, pago, estado, valor, conceptos] = r;
    const cs = pyList(conceptos);
    let kwh = 0, precio = 0, subsidio = 0, intereses = 0, excedentes = 0;
    for (const c of cs) {
      if (c.concept === 'Energía activa') { kwh += c.quantity; precio = c.unit_value; }
      if (c.concept === 'Ajuste energía activa') kwh += c.quantity;
      if (c.concept?.startsWith('Subsidio') || c.concept === 'Ajuste subsidios') subsidio += c.total;
      if (c.concept?.includes('mora')) intereses += c.total;
      if (c.concept?.startsWith('Excedentes')) excedentes += c.total;
    }
    const diasTarde = pago && vence ? Math.round((Date.parse(pago) - Date.parse(vence)) / 864e5) : null;
    (facturas[id] ??= []).push({ fecha, vence, pago: pago || null, estado, valor: Math.round(+valor), kwh: r2(kwh), precio: r2(precio), subsidio: Math.round(subsidio), intereses: Math.round(intereses), excedentes: Math.round(excedentes), diasTarde });
  }
}

// ---------- ICE, segmentos, productos ----------
const n = hogares.length;
const rankScore = (key, lowerIsBetter = true) => {
  const sorted = [...hogares].sort((a, b) => a[key] - b[key]);
  const out = {}; sorted.forEach((h, i) => { const p = i / (n - 1); out[h.id] = Math.round(100 * (lowerIsBetter ? 1 - p : p)); });
  return out;
};
const sEf = rankScore('kwhDia'), sPu = rankScore('puntaShare'), sEs = rankScore('cv');
const cvRank = rankScore('cv', false);

for (const h of hogares) {
  const fs_ = (facturas[h.id] ?? []).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const pagadas = fs_.filter((f) => f.diasTarde != null);
  const tarde = pagadas.filter((f) => f.diasTarde > 0).length;
  const pend = fs_.filter((f) => f.estado === 'Pendiente').length;
  const moraMax = Math.max(0, ...(mora[h.id] ?? []).map((m) => m.dias));
  const precio = mean(fs_.map((f) => f.precio).filter((p) => p > 0)) || 760;
  const riesgo = Math.round(Math.min(100,
    40 * (tarde / Math.max(1, pagadas.length)) + 20 * (pend / Math.max(1, fs_.length)) + 30 * Math.min(1, moraMax / 180) + 10 * (cvRank[h.id] / 100)));
  const nb = NB?.hogares[h.id];
  const sub = nb ? nb.sub : { punta: sPu[h.id], eficiencia: sEf[h.id], estabilidad: sEs[h.id], pago: 100 - riesgo };
  const ice = nb ? nb.ice : Math.round(sub.punta * PESOS.punta + sub.eficiencia * PESOS.eficiencia + sub.pago * PESOS.pago + sub.estabilidad * PESOS.estabilidad);
  Object.assign(h, {
    ...cuentas[h.id], precioKwh: Math.round(precio), facturas: fs_, mora: mora[h.id] ?? [],
    pago: nb
      ? { facturas: fs_.length, tarde, pendientes: pend, moraMaxDias: moraMax, riesgo: nb.riesgo, pMora: nb.pMora, riesgoRegla: riesgo, fuente: 'modelo' }
      : { facturas: fs_.length, tarde, pendientes: pend, moraMaxDias: moraMax, riesgo, riesgoRegla: riesgo, fuente: 'regla' },
    sub, ice, segmento: ice >= 65 ? 'Eficiente' : ice >= 45 ? 'Mejorable' : 'Prioritario',
    // igual que el notebook: últimas 6 facturas no anuladas y con valor
    facturaMedia: Math.round(mean(fs_.filter((f) => f.estado !== 'Cancelada' && f.valor > 0).slice(-6).map((f) => f.valor))),
  });
}

// Arquetipos: k-medias (k=4) sobre el perfil horario normalizado, semilla fija
{
  const X = hogares.map((h) => { const s = h.perfil.reduce((a, b) => a + b, 0) || 1; return h.perfil.map((v) => v / s); });
  const k = 4; let C = [0, 7, 14, 21].map((i) => [...X[i]]); let lab = [];
  for (let it = 0; it < 50; it++) {
    lab = X.map((x) => { let best = 0, bd = Infinity; C.forEach((c, j) => { const d = x.reduce((s, v, i) => s + (v - c[i]) ** 2, 0); if (d < bd) { bd = d; best = j; } }); return best; });
    C = C.map((c, j) => { const m = X.filter((_, i) => lab[i] === j); return m.length ? c.map((_, i) => mean(m.map((x) => x[i]))) : c; });
  }
  // Nombres asignados sin repetir: el centroide más nocturno, luego el de mediodía, luego el de la mañana; el que sobra es "Consumo parejo".
  const feat = C.map((c) => ({ noche: c[19] + c[20] + c[21] + c[22], dia: c[10] + c[11] + c[12] + c[13] + c[14], manana: c[5] + c[6] + c[7] + c[8] }));
  const names = Array(k).fill(null);
  const pick = (score, name) => { let best = -1, bv = -Infinity; feat.forEach((f, j) => { if (names[j] == null && score(f) > bv) { bv = score(f); best = j; } }); if (best >= 0) names[best] = name; };
  pick((f) => f.noche - f.dia, 'Consumo nocturno');
  pick((f) => f.dia - f.noche, 'Consumo diurno');
  pick((f) => f.manana, 'Consumo matutino');
  names.forEach((nm, j) => { if (nm == null) names[j] = 'Consumo parejo'; });
  // Si existe la salida del notebook, el perfil viene de ahí (sección 7) para que app y notebook coincidan.
  hogares.forEach((h, i) => { h.arquetipo = NB?.hogares[h.id]?.arquetipo ?? names[lab[i]]; });
}

// Señales de uso (NILM ligero) y portafolio
for (const h of hogares) {
  const permanenteMes = h.base * 24 * 30;
  const nocheMes = h.nocheExtra * 5 * 30;
  const picosMes = h.picos24.reduce((a, b) => a + b, 0) * 30;
  const totalMes = h.kwhDia * 30;
  h.senales = {
    permanente: { kwhMes: r2(permanenteMes), nota: 'Siempre encendido: nevera, router, equipos en espera' },
    noche: { kwhMes: r2(nocheMes), nota: 'Subida de 6 a 11 p. m.: iluminación, televisión, cocina' },
    picos: { kwhMes: r2(picosMes), nota: 'Horas con cargas fuertes y cortas: posible ducha eléctrica, horno o plancha' },
    resto: { kwhMes: r2(Math.max(0, totalMes - permanenteMes - nocheMes - picosMes)), nota: 'Uso diurno y cargas variables' },
    solar: h.solar ? { kwhMes: r2(h.solarKwh / (h.dias / 30)), nota: 'Energía que el hogar entrega a la red (paneles)' } : null,
  };
  // Portafolio oficial del reto (portafolio.csv): hasta 3 productos por hogar, ordenados por un puntaje de 0 a 100,
  // cada uno justificado con señales de sus datos. Un producto entra solo si su puntaje llega a 35.
  const movible = h.puntaDia * 0.3;                // 30 % de la punta se puede mover
  const diurno = [9, 10, 11, 12, 13, 14, 15].reduce((s, i) => s + h.perfil[i], 0);
  const masQue = 100 - h.sub.eficiencia;           // % aproximado de hogares que gastan menos
  const cand = [];
  const add = (codigo, puntaje, senales, extra = {}) => cand.push({ id: codigo.toLowerCase(), codigo, nombre: CATALOGO[codigo].nombre, que: CATALOGO[codigo].que, puntaje: Math.round(Math.max(0, Math.min(100, puntaje))), senales, senal: senales[0], kwhMes: 0, pesosMes: 0, nota: '', ...extra });
  const tieneMora = h.pago.riesgo >= 40 || h.pago.pendientes >= 2;

  // PREPAGO: riesgo de mora del modelo, pagos tardíos, pendientes y mora.
  if (tieneMora) add('PREPAGO', h.pago.riesgo + 5 * Math.min(4, h.pago.pendientes), [
    `Riesgo de mora de ${h.pago.riesgo} de 100`,
    `${h.pago.tarde} ${h.pago.tarde === 1 ? 'pago tardío' : 'pagos tardíos'} y ${h.pago.pendientes} ${h.pago.pendientes === 1 ? 'factura pendiente' : 'facturas pendientes'}`,
    ...(h.pago.moraMaxDias ? [`Mora de hasta ${h.pago.moraMaxDias} días`] : []),
  ], { nota: 'Controlar el gasto antes de que crezca la deuda; no ofrecerle créditos nuevos' });

  // EFICIENCIA: consumo alto frente a los demás y consumo permanente alto.
  {
    const ahorro = h.kwhDia * 0.15 * 30;           // supuesto: el diagnóstico baja 15 % el consumo
    add('EFICIENCIA', masQue + (h.base > 0.1 ? 15 : 0), [
      `Gasta ${coma(h.kwhDia)} kWh al día, más que el ${masQue} % de los hogares`,
      `${Math.round(h.base * 1000)} W encendidos todo el día (nevera, equipos en espera)`,
    ], { kwhMes: r2(ahorro), pesosMes: Math.round(ahorro * h.precioKwh), nota: 'Supuesto: el diagnóstico baja 15 % el consumo' });
  }

  // SOLAR: consumo de día alto, sin paneles y con buen pago para financiarlos.
  if (!h.solar && diurno > 1.2 && h.pago.riesgo < 50) {
    const kwp = r2(diurno / HSP);
    add('SOLAR', Math.min(100, diurno / 2.5 * 100) - h.pago.riesgo / 2, [
      `${coma(diurno)} kWh al día entre 9 a. m. y 4 p. m., cuando hay sol`,
      `Riesgo de mora de ${h.pago.riesgo} de 100: puede financiar los paneles`,
    ], { kwhMes: r2(diurno * 30), pesosMes: Math.round(diurno * 30 * h.precioKwh), kwp, nota: `Sistema de ${kwp} kWp, con ${HSP} horas de sol pico supuestas` });
  }

  // SOLAR + BATERÍAS: ya tiene paneles y entrega energía a la red, o consume mucho de noche y paga bien.
  if (h.solar) add('SOLAR_BATERIAS', 75, [
    `Entregó ${Math.round(h.solarKwh)} kWh a la red en el periodo medido`,
    `${Math.round(h.puntaShare * 100)} % de su energía cae de 6 a 10 p. m.: la batería guarda el sol para la noche`,
  ], { kwhMes: h.senales.solar.kwhMes, nota: tieneMora ? 'Revisar primero su mora: ofrecer solo con plan de pago' : 'Usa en la noche lo que hoy regala a la red' });
  else if (h.puntaShare >= 0.23 && h.pago.riesgo < 30 && h.kwhDia >= 4) add('SOLAR_BATERIAS', (h.puntaShare - 0.15) * 400 + (30 - h.pago.riesgo), [
    `${Math.round(h.puntaShare * 100)} % de su energía cae de 6 a 10 p. m.`,
    `Gasta ${coma(h.kwhDia)} kWh al día y tiene riesgo de mora de ${h.pago.riesgo} de 100`,
  ], { nota: 'Paneles de día y batería para la hora pico' });

  // SOLAR COMUNITARIA (VPP) y respuesta de la demanda: consumo fuerte en punta, sin instalar nada.
  {
    const noPuedeInstalar = h.pago.riesgo >= 40 || diurno <= 1.2;
    add('SOLAR_COMUNITARIA', (100 - h.sub.punta) * 0.8 + (noPuedeInstalar ? 20 : 0), [
      `${Math.round(h.puntaShare * 100)} % de su energía cae en la hora pico, de 6 a 10 p. m.`,
      `Podría mover ${coma(movible / PUNTA.length)} kW fuera de la punta con avisos de Nivel`,
      ...(noPuedeInstalar ? ['No necesita techo ni crédito: no instala nada en casa'] : []),
    ], { kwhMes: r2(movible * 30), pesosMes: Math.round(movible * 30 * h.precioKwh * 0.15), nota: 'Mover 30 % de la punta; descuento propuesto de 15 % sobre lo movido' });
  }

  // EPM A TU PUERTA: energía reactiva alta (motores o equipos desajustados), cargas fuertes y cortas, consumo irregular.
  {
    const reac = h.reactivaRatio, irregular = h.cv >= 0.3;
    if (reac >= 0.3 || irregular) add('EPM_A_TU_PUERTA', reac * 100 + (irregular ? 25 : 0), [
      ...(reac >= 0.3 ? [`Energía reactiva igual al ${Math.round(reac * 100)} % de la activa: posible motor o electrodoméstico desajustado`] : []),
      ...(irregular ? [`Consumo muy irregular de un día a otro (variación de ${Math.round(h.cv * 100)} %)`] : []),
      ...(h.picosDia > 0.5 ? ['Cargas fuertes y cortas a diario: posible ducha eléctrica, revisar la instalación'] : []),
    ], { nota: 'Revisión técnica por suscripción' });
  }

  const productos = cand.filter((c) => c.puntaje >= 35).sort((a, b) => b.puntaje - a.puntaje).map((c, i) => ({ ...c, prioridad: i + 1 }));
  // Si existe la salida del notebook, el portafolio viene de ahí (sección 9), igual que el riesgo y el ICE; estas reglas quedan de respaldo.
  const nbPort = NB?.portafolio?.[h.id];
  h.productos = nbPort ? nbPort.map((p) => ({ ...p, id: p.codigo.toLowerCase(), senal: p.senales[0] })) : productos.slice(0, 3);
  h.kwPuntaMovible = r3(movible / PUNTA.length); // kW promedio que se puede quitar de la punta
}

// Barrios: los datos no traen barrio. Agrupación simulada y declarada.
const BARRIOS = ['Loma Verde', 'La Quebrada', 'El Mirador', 'Los Guaduales'];
hogares.forEach((h, i) => { h.barrio = BARRIOS[i % 4]; h.barrioSimulado = true; });

const promedio = Array(24).fill(0).map((_, i) => r3(mean(hogares.map((h) => h.perfil[i]))));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({
  generado: new Date().toISOString(), fuente: 'Datos del reto Hackatón Innóvate Grupo EPM 2026 (22 hogares)',
  supuestos: { punta: PUNTA, litrosPorKwh: LITROS_POR_KWH, hsp: HSP, pesos: PESOS, barrios: 'simulados' },
  modelo: NB?.modelo ?? null, nino: NB?.nino ?? null,
  promedio, hogares,
}));
// Portafolio por hogar en CSV: lo escribe el notebook; solo si no hay notebook se escribe aquí. No se sube.
if (!NB?.portafolio) {
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const filas = [['hogar', 'prioridad', 'codigo', 'producto', 'puntaje', 'justificacion', 'kwh_mes', 'pesos_mes'].join(',')];
  for (const h of hogares) for (const p of h.productos) filas.push([h.id, p.prioridad, p.codigo, q(p.nombre), p.puntaje, q(p.senales.join('; ')), p.kwhMes, p.pesosMes].join(','));
  const csv = path.join(path.dirname(MODELO_PATH), 'portafolio_hogares.csv');
  fs.mkdirSync(path.dirname(csv), { recursive: true });
  fs.writeFileSync(csv, '\ufeff' + filas.join('\n') + '\n');
  console.log(`portafolio por hogar → ${csv}`);
}
console.log(NB ? `riesgo, ICE, El Niño y portafolio del notebook (${NB.modelo.nombre}, AUC ${NB.modelo.auc})` : 'sin notebook/salidas/modelo_app.json: riesgo por regla provisional');
console.log(`ok: ${hogares.length} hogares → ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
for (const h of hogares) console.log(h.id, 'ICE', h.ice, h.segmento, h.arquetipo, 'riesgo', h.pago.riesgo, 'sub', JSON.stringify(h.sub), h.productos.map((p) => `${p.codigo}:${p.puntaje}`).join(' '));
