import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Origen } from '../../components/Estado';
import { fuenteRiesgo, n0, n1, n2 } from '../../data';
import { ESCENARIO_BASE, curvaCosto, simular, type Escenario } from '../../lib/nino';
import { useEpm } from './EpmShell';

const CONTROLES: { k: keyof Escenario; t: string; min: number; max: number; step: number; fmt: (v: number) => string }[] = [
  { k: 'adopcion', t: 'Hogares que adoptan', min: 0.05, max: 0.6, step: 0.05, fmt: (v) => `${Math.round(v * 100)} %` },
  { k: 'movible', t: 'Parte de la punta que mueven', min: 0.1, max: 0.5, step: 0.05, fmt: (v) => `${Math.round(v * 100)} %` },
  { k: 'reduccion', t: 'Ahorro por ver su consumo', min: 0, max: 0.06, step: 0.01, fmt: (v) => `${Math.round(v * 100)} %` },
  { k: 'alza', t: 'Alza de la tarifa por El Niño', min: 0, max: 0.3, step: 0.1, fmt: (v) => `${Math.round(v * 100)} %` },
];

export function Nino() {
  const d = useEpm();
  const [params, setParams] = useSearchParams();
  const e: Escenario = { ...ESCENARIO_BASE };
  for (const k of Object.keys(e) as (keyof Escenario)[]) { const v = params.get(k); if (v != null && !Number.isNaN(+v)) e[k] = +v; }
  const set = (k: keyof Escenario, v: number) => { const p = new URLSearchParams(params); p.set(k, String(v)); setParams(p, { replace: true }); };
  const r = useMemo(() => simular(d.hogares, e), [d.hogares, e.adopcion, e.movible, e.reduccion, e.alza, e.clientes]); // eslint-disable-line react-hooks/exhaustive-deps
  const curva = useMemo(() => curvaCosto(d.hogares, e), [d.hogares, e.movible]); // eslint-disable-line react-hooks/exhaustive-deps
  const maxAcc = curva.at(-1)?.acc ?? 1;
  const mitad = curva.findIndex((x) => x.acc >= maxAcc / 2) + 1;
  return (
    <div className="panel">
      <section>
        <h1>Aporte ante El Niño</h1>
        <p className="lead">Mueva los supuestos y vea cuánta potencia sale de la hora pico, cuánta energía se ahorra y cuánta cartera queda expuesta si sube la tarifa.</p>
      </section>

      <section className="sim">
        <div className="sim-controls">
          {CONTROLES.map((c) => (
            <label key={c.k} className="ctl" htmlFor={`s-${c.k}`}>
              <span>{c.t}<strong className="num">{c.fmt(e[c.k])}</strong></span>
              <input id={`s-${c.k}`} type="range" min={c.min} max={c.max} step={c.step} value={e[c.k]} onChange={(ev) => set(c.k, +ev.target.value)} aria-valuetext={c.fmt(e[c.k])} />
            </label>
          ))}
          <label className="ctl" htmlFor="s-clientes">
            <span>Clientes residenciales a extrapolar</span>
            <input id="s-clientes" type="number" inputMode="numeric" min={22} step={1000} value={e.clientes} onChange={(ev) => set('clientes', Math.max(22, +ev.target.value || 22))} />
          </label>
          <p className="fine"><Origen tipo="estimado">el número de clientes es un supuesto para extrapolar; los 22 hogares son la muestra</Origen></p>
        </div>
        <div className="sim-out">
          <div className="stat stat-big">
            <span className="figure">{n1(r.mw.v)} MW</span>
            <span>evitados en punta</span>
            <span className="ci">entre {n1(r.mw.lo)} y {n1(r.mw.hi)}</span>
          </div>
          <div className="stat stat-big">
            <span className="figure">{n1(r.gwh.v)} GWh</span>
            <span>ahorrados al año</span>
            <span className="ci">entre {n1(r.gwh.lo)} y {n1(r.gwh.hi)}</span>
          </div>
          <div className="stat stat-big stat-risk">
            <span className="figure">{n0(r.riesgo.v)}</span>
            <span>clientes en alto riesgo de mora</span>
            <span className="ci">{n0(r.riesgo.pct * 100)} % de la muestra, entre {n0(r.riesgo.lo)} y {n0(r.riesgo.hi)}</span>
          </div>
          <div className="stat stat-big stat-risk">
            <span className="figure">{n0(r.cartera.v)} millones</span>
            <span>de pesos al mes que un alza del {Math.round(e.alza * 100)} % les suma a sus facturas</span>
            <span className="ci">entre {n0(r.cartera.lo)} y {n0(r.cartera.hi)} millones</span>
          </div>
          <p className="fine">Alto riesgo es una probabilidad de mora de 50 % o más según el {fuenteRiesgo(d)}. En estos datos una factura más cara no se asocia con más mora, así que el alza no cambia cuántos clientes están en riesgo: cambia cuánta plata queda expuesta. Intervalos del 90 % por remuestreo de los {d.hogares.length} hogares. En la muestra: {n2(r.muestra.kwPunta)} kW fuera de punta y {r.muestra.enRiesgo} hogares en riesgo. Equivale a {n0(r.gwh.v * 1e6 * d.supuestos.litrosPorKwh / 1e9)} millones de m³ de agua que se quedan en los embalses. <Origen tipo="estimado" /></p>
        </div>
      </section>

      <section>
        <h2>A quién llamar primero</h2>
        <p>Con {mitad} de {curva.length} hogares se logra la mitad de la potencia que se puede mover. Ordenados de más a menos kW movibles:</p>
        <ol className="cost">
          {curva.map((x, i) => (
            <li key={x.id} className={i < mitad ? 'is-first' : ''}>
              <Link to={`/epm/hogar/${x.id}`}>{x.id}</Link>
              <span className="cost-bar"><i style={{ ['--w' as string]: (x.acc / maxAcc).toFixed(3) }} /></span>
              <span className="num">{n2(x.kw)} kW</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
