import { useId, useState } from 'react';
import { PUNTA, hora, horaCorta, n2, mes } from '../data';

/** Curva de 24 horas: la franja de punta sombreada, la hora actual marcada, una serie de referencia opcional. */
export function Curva24({ serie, referencia, marca, alto = 180, etiqueta, refEtiqueta = 'Promedio de los 22 hogares', inyeccion }: {
  serie: (number | null)[]; referencia?: number[]; marca?: number; alto?: number; etiqueta: string; refEtiqueta?: string; inyeccion?: number[];
}) {
  const id = useId();
  const W = 640, H = alto, pl = 36, pr = 8, pt = 12, pb = 26;
  const vals = [...serie.filter((v): v is number => v != null), ...(referencia ?? []), ...(inyeccion ?? [])];
  const max = Math.max(0.1, ...vals) * 1.12;
  const x = (i: number) => pl + (i / 23) * (W - pl - pr);
  const y = (v: number) => pt + (1 - v / max) * (H - pt - pb);
  const path = (s: (number | null)[]) => s.map((v, i) => (v == null ? '' : `${i && s[i - 1] != null ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)).join('');
  const area = (s: (number | null)[]) => { const p = path(s); return p ? `${p}L${x(23)},${y(0)}L${x(0)},${y(0)}Z` : ''; };
  const ticks = [0, max / 2, max].map((v) => Math.round(v * 100) / 100);
  const [hover, setHover] = useState<number | null>(null);
  const hi = hover ?? marca ?? null;
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-t`} onMouseLeave={() => setHover(null)}>
        <title id={`${id}-t`}>{etiqueta}</title>
        <defs>
          <linearGradient id={`${id}-g`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--color-accent)" stopOpacity="0.28" />
            <stop offset="1" stopColor="var(--color-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect className="chart-peak" x={x(PUNTA[0]) - 6} y={pt} width={x(PUNTA.at(-1)!) - x(PUNTA[0]) + 12} height={H - pt - pb} rx="6" />
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart-grid" x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} />
            <text className="chart-axis" x={pl - 6} y={y(t) + 4} textAnchor="end">{n2(t)}</text>
          </g>
        ))}
        {[0, 6, 12, 18, 23].map((i) => <text key={i} className="chart-axis" x={x(i)} y={H - 8} textAnchor="middle">{horaCorta(i)}</text>)}
        <text className="chart-axis chart-axis-peak" x={(x(PUNTA[0]) + x(PUNTA.at(-1)!)) / 2} y={pt + 12} textAnchor="middle">punta</text>
        {referencia && <path className="chart-ref" d={path(referencia)} />}
        {inyeccion && inyeccion.some((v) => v > 0) && <path className="chart-solar" d={path(inyeccion)} />}
        <path d={area(serie)} fill={`url(#${id}-g)`} />
        <path className="chart-line" d={path(serie)} />
        {hi != null && serie[hi] != null && (
          <g>
            <line className="chart-cursor" x1={x(hi)} x2={x(hi)} y1={pt} y2={H - pb} />
            <circle className="chart-dot" cx={x(hi)} cy={y(serie[hi]!)} r="5" />
          </g>
        )}
        {serie.map((_, i) => <rect key={i} x={x(i) - 12} y={pt} width="24" height={H - pt - pb} fill="transparent" onMouseEnter={() => setHover(i)} />)}
      </svg>
      <figcaption className="chart-legend">
        <span><i className="sw sw-accent" />{hi != null && serie[hi] != null ? `${hora(hi)}: ${n2(serie[hi]!)} kWh` : 'kWh por hora'}</span>
        {referencia && <span><i className="sw sw-ref" />{refEtiqueta}</span>}
        {inyeccion && inyeccion.some((v) => v > 0) && <span><i className="sw sw-solar" />Entregado a la red</span>}
      </figcaption>
    </figure>
  );
}

/** Mapa de calor hora del día por mes: conecta consumo y hora. */
export function MapaCalor({ filas, etiqueta }: { filas: { mes: string; h: number[] }[]; etiqueta: string }) {
  const max = Math.max(...filas.flatMap((f) => f.h));
  const [sel, setSel] = useState<{ m: string; h: number; v: number } | null>(null);
  return (
    <figure className="heat">
      <div className="heat-grid" role="table" aria-label={etiqueta}>
        <div className="heat-row heat-head" role="row">
          <span role="columnheader" />
          {Array.from({ length: 24 }, (_, i) => <span key={i} role="columnheader" className={PUNTA.includes(i) ? 'is-peak' : ''}>{i % 3 === 0 ? horaCorta(i) : ''}</span>)}
        </div>
        {filas.map((f) => (
          <div className="heat-row" role="row" key={f.mes}>
            <span role="rowheader">{mes(f.mes)}</span>
            {f.h.map((v, i) => (
              <button type="button" role="cell" key={i} className="heat-cell" aria-label={`${mes(f.mes)}, ${hora(i)}: ${n2(v)} kWh`}
                style={{ ['--t' as string]: (v / max).toFixed(3) }} onMouseEnter={() => setSel({ m: f.mes, h: i, v })} onFocus={() => setSel({ m: f.mes, h: i, v })} />
            ))}
          </div>
        ))}
      </div>
      <figcaption className="chart-legend">
        <span>{sel ? `${mes(sel.m)}, ${hora(sel.h)}: ${n2(sel.v)} kWh promedio` : 'Pasa por una celda para ver el valor'}</span>
        <span className="heat-scale"><i />de menos a más consumo</span>
      </figcaption>
    </figure>
  );
}

/** Barras verticales simples (facturas, barrios). La base siempre en cero. */
export function Barras({ datos, etiqueta, formato, resaltar }: { datos: { k: string; v: number; tono?: 'peak' | 'muted' }[]; etiqueta: string; formato: (v: number) => string; resaltar?: string }) {
  const max = Math.max(...datos.map((d) => d.v), 1);
  return (
    <figure className="bars" aria-label={etiqueta}>
      <div className="bars-row">
        {datos.map((d) => (
          <div key={d.k} className={`bar${d.k === resaltar ? ' is-on' : ''}${d.tono ? ` is-${d.tono}` : ''}`} title={`${d.k}: ${formato(d.v)}`}>
            <div className="bar-fill" style={{ ['--h' as string]: (d.v / max).toFixed(3) }} />
            <span className="bar-k">{d.k}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}

/** Medidor horizontal 0 a 100 para los subíndices del ICE. */
export function Medidor({ valor, etiqueta }: { valor: number; etiqueta: string }) {
  return (
    <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={valor} aria-label={etiqueta}>
      <div className="meter-fill" style={{ ['--v' as string]: valor / 100 }} />
    </div>
  );
}

export function Sparkline({ serie, alto = 36 }: { serie: number[]; alto?: number }) {
  const W = 160; const max = Math.max(...serie, 0.01); const min = Math.min(...serie);
  const p = serie.map((v, i) => `${i ? 'L' : 'M'}${((i / (serie.length - 1)) * W).toFixed(1)},${(alto - 2 - ((v - min) / (max - min || 1)) * (alto - 4)).toFixed(1)}`).join('');
  return <svg className="spark" viewBox={`0 0 ${W} ${alto}`} aria-hidden="true"><path d={p} /></svg>;
}
