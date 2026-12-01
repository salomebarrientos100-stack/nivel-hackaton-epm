import { useEffect, useMemo, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CasaMapa } from '../components/CasaMapa';
import { Chigui } from '../components/Chigui';
import { Barras, Curva24, Medidor } from '../components/charts';
import { ConDatos, Origen } from '../components/Estado';
import { fuenteRiesgo, kwh, n0, n1, pesos, type Datos, type Hogar } from '../data';
import { mensajeWhatsApp } from '../lib/mensaje';
import { ESCENARIO_BASE, curvaCosto, simular } from '../lib/nino';
import { enLaHora } from './hogar/calc';

type Paso = { t: string; p: ReactNode; v: ReactNode; nota?: ReactNode };

function pasos(h: Hogar, d: Datos): Paso[] {
  // El Niño: la tabla del notebook si existe (mismos números que el informe); si no, la simulación de la app
  const s = simular(d.hogares, ESCENARIO_BASE);
  const r = d.nino ? { mw: d.nino.MW, gwh: d.nino.GWh, riesgo: d.nino.alto_riesgo, cartera: d.nino.cartera_mes } : s;
  const curva = curvaCosto(d.hogares, ESCENARIO_BASE);
  const total = curva.at(-1)?.acc ?? 1;
  const mitad = curva.findIndex((x) => x.acc >= total / 2) + 1;
  const a = enLaHora(h, d, 20);
  const subs = [['punta', 'Hora pico'], ['eficiencia', 'Consumo'], ['estabilidad', 'Regularidad'], ['pago', 'Pagos']] as const;
  const pct = Math.round(ESCENARIO_BASE.adopcion * 100);
  return [
    {
      t: 'Lo que no gastas a las 8 p. m. se queda en el embalse',
      p: 'Nivel convierte el consumo hora a hora de cada hogar en un índice para EPM y en una mascota para la familia.',
      v: <Chigui animo="feliz" nivel={0.7} tam={380} titulo="Chigüi, el chigüiro del embalse" />,
    },
    {
      t: 'El pico llega a las 8 de la noche',
      p: `Un año de datos de los ${d.hogares.length} hogares del reto: el consumo sube de 6 a 10 p. m., la hora en que la red está más exigida.`,
      v: <Curva24 serie={d.promedio} etiqueta="Consumo promedio por hora de los 22 hogares" alto={260} />,
      nota: <Origen tipo="real">promedio de los 22 hogares</Origen>,
    },
    {
      t: `Conozca al hogar ${h.id}`,
      p: `Perfil de ${h.arquetipo.toLowerCase()}. Gasta ${kwh(h.kwhDia, 1)} al día y el ${n0(h.puntaShare * 100)} % cae en la hora pico.${h.solar ? ' Además tiene paneles: de día le entrega energía a la red.' : ''}`,
      v: <Curva24 serie={h.perfil} referencia={d.promedio} etiqueta={`Día típico de ${h.id}`} alto={260} inyeccion={h.solar ? h.inyeccion : undefined} />,
      nota: <Origen tipo="real">día típico del año medido</Origen>,
    },
    {
      t: `Su índice de energía: ${h.ice} de 100`,
      p: 'Cuatro piezas: cuánto evita la hora pico, cuánto consume frente a sus vecinos, qué tan parejo es y cómo paga.',
      v: (
        <dl className="demo-subs">
          {subs.map(([k, t]) => <div key={k}><dt>{t}</dt><dd><Medidor valor={h.sub[k]} etiqueta={`${t}: ${h.sub[k]} de 100`} /><span className="num">{h.sub[k]}</span></dd></div>)}
        </dl>
      ),
      nota: <Origen tipo="real">calculado con los datos del reto</Origen>,
    },
    {
      t: 'Su casa por dentro, sin medidores nuevos',
      p: 'La curva se lee como cuartos: a las 8 p. m. se enciende la sala; la nevera nunca se apaga.',
      v: <CasaMapa h={h} hr={20} sel={null} onSel={() => {}} solarPosible={h.productos.some((p) => p.id === 'solar')} />,
      nota: <Origen tipo="estimado">reparto inferido de la curva</Origen>,
    },
    {
      t: `Riesgo de pago: ${h.pago.riesgo} de 100`,
      p: `${h.pago.fuente === 'modelo' ? 'Es la probabilidad, en porcentaje, de que pague tarde su próxima factura. ' : ''}${h.pago.tarde} de ${h.pago.facturas} facturas pagadas tarde, ${h.pago.pendientes} pendientes y hasta ${n0(h.pago.moraMaxDias)} días de mora.`,
      v: <div className="demo-big"><span className={`figure${h.pago.riesgo >= 50 ? ' is-risk' : ''}`}>{h.pago.riesgo}</span><span>{h.pago.riesgo >= 50 ? 'Alto: EPM llega antes de que la deuda crezca' : 'Bajo: buen candidato para ofertas'}</span></div>,
      nota: <Origen tipo="estimado">{fuenteRiesgo(d)}</Origen>,
    },
    {
      t: 'Qué le ofrece EPM',
      p: 'Del portafolio de EPM, los productos que sus propios datos justifican, en orden de prioridad.',
      v: (
        <ul className="demo-offers">
          {h.productos.map((p) => <li key={p.id}><strong>{p.nombre}</strong><span>{p.senal}</span>{p.pesosMes > 0 && <span className="num">{pesos(p.pesosMes)} al mes</span>}</li>)}
        </ul>
      ),
      nota: <Origen tipo="propuesta">portafolio sugerido</Origen>,
    },
    {
      t: 'Y se lo dice por WhatsApp',
      p: 'Un mensaje corto, escrito con los datos de su ficha, en el canal que ya usa.',
      v: <div className="bubble demo-bubble"><p>{mensajeWhatsApp(h)}</p></div>,
      nota: <Origen tipo="propuesta">mensaje generado</Origen>,
    },
    {
      t: 'La familia ve a Chigüi, no kilovatios',
      p: a.minimo ? 'A las 8 p. m. esta casa ya está en su mínimo: Chigüi la felicita.' : `Si apagan lo que no necesitan a las 8 p. m., ahorran ${pesos(a.pesosMes)} al mes y dejan ${n0(a.litrosMes)} litros en el embalse.`,
      v: <Chigui animo="feliz" nivel={0.85} tam={360} titulo="Chigüi con el embalse lleno" />,
      nota: <Origen tipo="estimado">{d.supuestos.litrosPorKwh} litros por kWh</Origen>,
    },
    {
      t: 'A quién llamar primero',
      p: `La mitad de la potencia que se puede mover está en ${mitad} de los ${d.hogares.length} hogares. EPM empieza por ellos.`,
      v: <Barras datos={curva.slice(0, 8).map((x) => ({ k: x.id, v: x.kw * 1000 }))} etiqueta="Vatios que cada hogar puede sacar de la hora pico" formato={(v) => `${n0(v)} W`} resaltar={h.id} />,
      nota: <Origen tipo="estimado">30 % de la punta de cada hogar</Origen>,
    },
    {
      t: 'Ante El Niño, en un millón de hogares',
      p: `Si el ${pct} % adopta y mueve el 30 % de su punta:`,
      v: (
        <div className="demo-nino">
          <div><span className="figure">{n1(r.mw.v)} MW</span><span>fuera de la hora pico, entre {n1(r.mw.lo)} y {n1(r.mw.hi)}</span></div>
          <div><span className="figure">{n1(r.gwh.v)} GWh</span><span>al año, entre {n1(r.gwh.lo)} y {n1(r.gwh.hi)}</span></div>
          <div><span className="figure">{n0(r.riesgo.v / 1000)} mil</span><span>clientes en alto riesgo de mora; si la tarifa sube {Math.round(ESCENARIO_BASE.alza * 100)} %, sus facturas suman {n0(r.cartera.v)} millones de pesos más al mes</span></div>
        </div>
      ),
      nota: <Origen tipo="simulado">extrapolación de {d.hogares.length} hogares, intervalo del 90 % por remuestreo{d.nino ? ', cifras del notebook' : ''}</Origen>,
    },
    {
      t: 'Nivel: cada hogar cuenta',
      p: 'Un índice para decidir, un panel para buscar y una mascota para que la familia no la desinstale.',
      v: (
        <div className="demo-end">
          <Chigui animo="feliz" nivel={0.9} tam={300} titulo="Chigüi feliz" />
          <div className="demo-end-links">
            <Link className="btn btn-primary" to={`/hogar/${h.id}/hoy`}>Abrir la app del hogar</Link>
            <Link className="btn btn-secondary" to="/epm">Abrir el panel de EPM</Link>
          </div>
        </div>
      ),
    },
  ];
}

function Presentacion({ d }: { d: Datos }) {
  const [params, setParams] = useSearchParams();
  const h = d.hogares.find((x) => x.id === params.get('h')) ?? d.hogares.find((x) => x.id === 'H15') ?? d.hogares[0];
  const lista = useMemo(() => pasos(h, d), [h, d]);
  const i = Math.max(0, Math.min(lista.length - 1, +(params.get('p') ?? 1) - 1 || 0));
  const ir = (n: number) => { const p = new URLSearchParams(params); p.set('p', String(Math.max(1, Math.min(lista.length, n + 1)))); setParams(p, { replace: true }); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, textarea')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); ir(i + 1); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); ir(i - 1); }
      if (e.key === 'Home') ir(0);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const s = lista[i];
  return (
    <main className="demo">
      <header className="demo-top">
        <Link to="/" className="wordmark" aria-label="Nivel, inicio">nivel</Link>
        <label className="demo-pick">
          <span>Hogar</span>
          <select value={h.id} onChange={(e) => { const p = new URLSearchParams(params); p.set('h', e.target.value); setParams(p, { replace: true }); }}>
            {d.hogares.map((x) => <option key={x.id} value={x.id}>{x.id}</option>)}
          </select>
        </label>
      </header>
      <section className="demo-slide" key={`${h.id}-${i}`} aria-live="polite">
        <div className="demo-copy">
          <p className="demo-step">{i + 1} de {lista.length}</p>
          <h1>{s.t}</h1>
          <p className="demo-p">{s.p}</p>
          {s.nota && <p className="fine">{s.nota}</p>}
        </div>
        <div className="demo-visual">{s.v}</div>
      </section>
      <footer className="demo-bar">
        <button type="button" className="btn btn-ghost" onClick={() => ir(i - 1)} disabled={i === 0}>Anterior</button>
        <div className="demo-progress" role="progressbar" aria-valuemin={1} aria-valuemax={lista.length} aria-valuenow={i + 1} aria-label="Avance de la demo">
          <span style={{ transform: `scaleX(${(i + 1) / lista.length})` }} />
        </div>
        <button type="button" className="btn btn-primary" onClick={() => ir(i + 1)} disabled={i === lista.length - 1}>Siguiente</button>
      </footer>
    </main>
  );
}

/** Modo demo para el pitch: un recorrido guiado por un hogar real, con flechas del teclado. */
export function Demo() {
  return <ConDatos forma="panel">{(d) => <Presentacion d={d} />}</ConDatos>;
}
