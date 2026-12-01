import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Origen } from '../../components/Estado';
import { n0, n2, type Hogar } from '../../data';
import { useEpm } from './EpmShell';

type Metrica = 'ice' | 'kw' | 'riesgo';
const METRICAS: Record<Metrica, { t: string; corto: string; v: (h: Hogar) => number; fmt: (v: number) => string; lectura: string }> = {
  ice: { t: 'ICE', corto: 'ICE', v: (h) => h.ice, fmt: (v) => n0(v), lectura: 'Más oscuro, mejor comportamiento energético' },
  kw: { t: 'kW movibles', corto: 'kW movibles', v: (h) => h.kwPuntaMovible, fmt: (v) => `${n2(v)} kW`, lectura: 'Más oscuro, más potencia para sacar de la hora pico' },
  riesgo: { t: 'Riesgo de pago', corto: 'riesgo', v: (h) => h.pago.riesgo, fmt: (v) => n0(v), lectura: 'Más oscuro, más riesgo de mora' },
};

// Barrios esquemáticos a lado y lado de una quebrada. No son lugares reales.
const BARRIOS: { nombre: string; d: string; cx: number; cy: number; r: number; lx: number; ly: number }[] = [
  { nombre: 'Loma Verde', d: 'M28 34 C 120 22, 260 20, 334 30 C 342 90, 348 150, 340 206 C 250 222, 140 228, 36 214 C 24 150, 22 90, 28 34 Z', cx: 186, cy: 132, r: 92, lx: 44, ly: 58 },
  { nombre: 'El Mirador', d: 'M384 30 C 480 22, 600 26, 692 40 C 698 100, 696 160, 686 204 C 590 218, 480 220, 376 200 C 372 140, 374 80, 384 30 Z', cx: 536, cy: 130, r: 92, lx: 400, ly: 58 },
  { nombre: 'La Quebrada', d: 'M36 244 C 140 236, 250 234, 338 228 C 346 290, 344 350, 334 412 C 230 420, 130 418, 46 404 C 30 350, 28 296, 36 244 Z', cx: 186, cy: 336, r: 92, lx: 52, ly: 268 },
  { nombre: 'Los Guaduales', d: 'M376 230 C 480 238, 590 236, 686 228 C 696 290, 698 350, 690 404 C 590 418, 470 420, 364 412 C 358 350, 362 290, 376 230 Z', cx: 536, cy: 336, r: 92, lx: 392, ly: 254 },
];

export function Mapa() {
  const d = useEpm();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const m = (params.get('m') as Metrica) in METRICAS ? (params.get('m') as Metrica) : 'kw';
  const M = METRICAS[m];
  const vals = d.hogares.map(M.v);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const t = (v: number) => (hi > lo ? (v - lo) / (hi - lo) : 0.5);
  const mejor = [...d.hogares].sort((a, b) => M.v(b) - M.v(a))[0];
  const [selId, setSel] = useState<string | null>(null);
  const sel = d.hogares.find((h) => h.id === selId) ?? mejor;

  const porBarrio = BARRIOS.map((b) => {
    const hs = d.hogares.filter((h) => h.barrio === b.nombre);
    const media = hs.reduce((s, h) => s + M.v(h), 0) / (hs.length || 1);
    return { ...b, hs, media, kw: hs.reduce((s, h) => s + h.kwPuntaMovible, 0), ice: hs.reduce((s, h) => s + h.ice, 0) / (hs.length || 1), riesgo: hs.filter((h) => h.pago.riesgo >= 50).length };
  });
  // puntos en espiral dorada dentro de cada barrio: posición estable, sin significado geográfico
  const pos = (b: (typeof porBarrio)[number], i: number) => {
    const n = b.hs.length, a = i * 2.39996, rr = b.r * 0.8 * Math.sqrt((i + 0.6) / n);
    return { x: b.cx + Math.cos(a) * rr * 1.45, y: b.cy + 10 + Math.sin(a) * rr * 0.72 };
  };

  return (
    <div className="panel">
      <section>
        <h1>Mapa de barrios</h1>
        <p className="lead">Dónde está la potencia que se puede mover y dónde está el riesgo, barrio por barrio. Toque un hogar para ver su ficha.</p>
      </section>

      <div className={`map-wrap metric-${m}`}>
        <div className="map-head">
          <div className="seg" role="radiogroup" aria-label="Qué pintar en el mapa">
            {(Object.keys(METRICAS) as Metrica[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={m === k} className="seg-btn"
                onClick={() => { const p = new URLSearchParams(params); p.set('m', k); setParams(p, { replace: true }); setSel(null); }}>
                {METRICAS[k].t}
              </button>
            ))}
          </div>
          <div className="map-legend" aria-hidden="true">
            <span className="num">{M.fmt(lo)}</span><span className="map-ramp" /><span className="num">{M.fmt(hi)}</span>
          </div>
        </div>

        <svg className="map" viewBox="0 0 720 440" role="group" aria-label={`Mapa de los 4 barrios coloreado por ${M.t}`}>
          {porBarrio.map((b) => (
            <g key={b.nombre}>
              <path className="map-barrio" d={b.d} style={{ ['--t' as string]: (t(b.media) * 0.6).toFixed(3) }} />
              <text className="map-name" x={b.lx} y={b.ly}>{b.nombre}</text>
              <text className="map-avg" x={b.lx} y={b.ly + 18}>{m === 'kw' ? `${n2(b.kw)} kW en total` : `${M.corto} promedio ${M.fmt(b.media)}`}</text>
            </g>
          ))}
          <path className="map-river" d="M356 0 C 340 80, 372 150, 356 220 S 338 340, 352 440" />
          {porBarrio.flatMap((b) => b.hs.map((h, i) => {
            const p = pos(b, i);
            return (
              <g key={h.id} className={`map-pt${sel.id === h.id ? ' is-sel' : ''}`} transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`}
                tabIndex={0} role="button" aria-label={`${h.id}, ${b.nombre}: ${M.t} ${M.fmt(M.v(h))}. Abrir ficha`}
                onMouseEnter={() => setSel(h.id)} onFocus={() => setSel(h.id)}
                onClick={() => nav(`/epm/hogar/${h.id}`)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); nav(`/epm/hogar/${h.id}`); } }}>
                <circle className="map-dot" r={h.solar ? 15 : 14} style={{ ['--t' as string]: t(M.v(h)).toFixed(3) }} />
                {h.solar && <circle className="map-solar" r="20" />}
                <text className="map-id" y="4">{h.id.slice(1)}</text>
              </g>
            );
          }))}
        </svg>

        <aside className="map-card" aria-live="polite">
          <h2>{sel.id}</h2>
          <p className="map-card-sub">{sel.barrio}</p>
          <dl>
            <div><dt>ICE</dt><dd className="num">{sel.ice}</dd></div>
            <div><dt>kW movibles</dt><dd className="num">{n2(sel.kwPuntaMovible)}</dd></div>
            <div><dt>Riesgo de pago</dt><dd className="num">{sel.pago.riesgo}</dd></div>
          </dl>
          <p>{sel.arquetipo}{sel.solar ? ', con paneles solares' : ''}. {sel.productos[0]?.nombre}.</p>
          <Link className="btn btn-secondary" to={`/epm/hogar/${sel.id}`}>Abrir ficha de {sel.id}</Link>
        </aside>
      </div>
      <p className="fine">{M.lectura}. El anillo marca hogares con paneles. <Origen tipo="simulado">los barrios y la posición de cada punto son ilustrativos: el reto no trae dirección</Origen></p>

      <section>
        <h2>Resumen por barrio</h2>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Barrio</th><th className="num">Hogares</th><th className="num">ICE promedio</th><th className="num">kW movibles</th><th className="num">En riesgo de pago</th></tr></thead>
          <tbody>
            {[...porBarrio].sort((a, b) => b.kw - a.kw).map((b) => (
              <tr key={b.nombre}><td>{b.nombre}</td><td className="num">{b.hs.length}</td><td className="num">{n0(b.ice)}</td><td className="num">{n2(b.kw)}</td><td className="num">{b.riesgo}</td></tr>
            ))}
          </tbody>
        </table></div>
        <p className="fine"><Origen tipo="real">ICE, kW y riesgo de cada hogar salen de los datos del reto</Origen>; riesgo alto es 50 o más.</p>
      </section>
    </div>
  );
}
