import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Medidor } from '../../components/charts';
import { Origen, Vacio } from '../../components/Estado';
import { n1, n2, pesos } from '../../data';
import { EJEMPLOS, aplicar, interpretar } from '../../lib/consulta';
import { useEscucha } from '../../lib/voz';
import { useEpm } from './EpmShell';

export function Hogares() {
  const d = useEpm();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [texto, setTexto] = useState(q);
  const nav = useNavigate();
  const buscar = (t: string) => { setTexto(t); setParams(t ? { q: t } : {}, { replace: false }); };
  const voz = useEscucha(buscar);
  const c = useMemo(() => interpretar(q), [q]);
  const filas = useMemo(() => aplicar(c, d.hogares), [c, d.hogares]);
  const riesgo = d.hogares.filter((h) => h.pago.riesgo >= 50).length;
  const iceProm = Math.round(d.hogares.reduce((s, h) => s + h.ice, 0) / d.hogares.length);
  const ahorroSolar = d.hogares.reduce((s, h) => s + (h.productos.find((p) => p.id === 'solar')?.pesosMes ?? 0), 0);

  return (
    <div className="panel">
      <section className="ask">
        <h1>¿Qué hogares busca hoy?</h1>
        <form className="ask-form" role="search" onSubmit={(e) => { e.preventDefault(); buscar(texto.trim()); }}>
          <label className="visually-hidden" htmlFor="q-epm">Describa los hogares que busca</label>
          <input id="q-epm" name="q" type="search" autoComplete="off" value={voz.estado === 'escuchando' ? voz.parcial || texto : texto}
            onChange={(e) => setTexto(e.target.value)} placeholder="Ej.: hogares con mucho consumo en punta que pagan bien" />
          <button type="button" className={`mic mic-inline${voz.estado === 'escuchando' ? ' is-live' : ''}`} aria-label={voz.estado === 'escuchando' ? 'Dejar de escuchar' : 'Buscar por voz'}
            onClick={() => (voz.estado === 'escuchando' ? voz.parar() : voz.escuchar())}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
          </button>
          <button type="submit" className="btn btn-primary">Buscar</button>
        </form>
        {voz.estado === 'error' && <p className="assistant-error" role="alert">{voz.error}</p>}
        {q ? (
          <div className="ask-read" aria-live="polite">
            {c.entendido ? (
              <>
                <span>Entendí:</span>
                {c.filtros.map((f) => <span key={f.id} className="chip chip-filter">{f.texto}</span>)}
                <span className="chip chip-order">Orden: {c.orden.texto}</span>
                {c.limite && <span className="chip chip-order">Primeros {c.limite}</span>}
              </>
            ) : <span>No reconocí criterios en «{q}». Pruebe con punta, mora, paneles, nevera, barrio o ICE mayor que 60.</span>}
            <button type="button" className="btn btn-ghost" onClick={() => buscar('')}>Quitar búsqueda</button>
          </div>
        ) : (
          <div className="ask-examples">
            {EJEMPLOS.map((e) => <button key={e} type="button" className="chip" onClick={() => buscar(e)}>{e}</button>)}
          </div>
        )}
        <p className="fine"><Origen tipo="propuesta">búsqueda en lenguaje natural</Origen> En este MVP la interpretan reglas locales y los filtros quedan a la vista; en producción, un modelo de lenguaje.</p>
      </section>

      <section className="stats" aria-label="Resumen">
        <div className="stat"><span className="figure">{iceProm}</span><span>ICE promedio de {d.hogares.length} hogares</span></div>
        <div className="stat"><span className="figure">{riesgo}</span><span>hogares con riesgo de pago alto</span></div>
        <div className="stat"><span className="figure">{pesos(ahorroSolar)}</span><span>al mes, si los candidatos ponen paneles</span></div>
      </section>

      <section>
        <div className="table-head">
          <h2>{q ? `${filas.length} de ${d.hogares.length} hogares` : 'Tabla del ICE'}</h2>
          <span className="fine">Pesos: punta 30 %, consumo 25 %, pagos 25 %, regularidad 20 %. <Origen tipo="estimado">pesos iniciales</Origen></span>
        </div>
        {filas.length === 0 ? (
          <Vacio titulo="Ningún hogar cumple todos los criterios" texto="Quite un criterio o pruebe otra frase." accion={<button type="button" className="btn btn-primary" onClick={() => buscar('')}>Ver los 22 hogares</button>} />
        ) : (
          <div className="table-wrap">
            <table className="table table-dense">
              <thead>
                <tr><th>Hogar</th><th>ICE</th><th>Segmento</th><th>Arquetipo</th><th className="num">kWh al día</th><th className="num">En punta</th><th className="num">Riesgo de pago</th><th>Primera oferta</th></tr>
              </thead>
              <tbody>
                {filas.map((h) => (
                  <tr key={h.id} className="row-link" tabIndex={0} onClick={() => nav(`/epm/hogar/${h.id}`)} onKeyDown={(e) => { if (e.key === 'Enter') nav(`/epm/hogar/${h.id}`); }}>
                    <td><Link to={`/epm/hogar/${h.id}`} onClick={(e) => e.stopPropagation()}>{h.id}</Link><small>{h.cuenta}</small></td>
                    <td><div className="cell-ice"><span className="num">{h.ice}</span><Medidor valor={h.ice} etiqueta={`ICE ${h.ice}`} /></div></td>
                    <td><span className={`tag tag-${h.segmento.toLowerCase()}`}>{h.segmento}</span></td>
                    <td>{h.arquetipo}</td>
                    <td className="num">{n2(h.kwhDia)}</td>
                    <td className="num">{n1(h.puntaShare * 100)} %</td>
                    <td className={`num${h.pago.riesgo >= 50 ? ' is-risk' : ''}`}>{h.pago.riesgo}</td>
                    <td>{h.productos[0]?.nombre ?? 'Ninguna'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
