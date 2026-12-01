import { Link, useParams } from 'react-router-dom';
import { Curva24, MapaCalor, Medidor } from '../../components/charts';
import { NoEncontrado, Origen } from '../../components/Estado';
import { fecha, fuenteRiesgo, kwh, n0, n1, n2, pesos } from '../../data';
import { mensajeWhatsApp } from '../../lib/mensaje';
import { useEpm } from './EpmShell';

const SENALES = [['permanente', 'Permanente'], ['noche', 'Noche, 6 a 11 p. m.'], ['picos', 'Cargas fuertes cortas'], ['resto', 'Resto']] as const;

export function Ficha() {
  const d = useEpm();
  const { id } = useParams();
  const h = d.hogares.find((x) => x.id === id);
  if (!h) return <NoEncontrado />;
  const total = h.kwhDia * 30;
  const explicado = h.senales.permanente.kwhMes + h.senales.noche.kwhMes + h.senales.picos.kwhMes;
  const suma = explicado + h.senales.resto.kwhMes;
  const mensaje = mensajeWhatsApp(h);
  return (
    <div className="panel">
      <nav className="crumbs" aria-label="Ruta"><Link to="/epm">Hogares e ICE</Link><span aria-hidden="true">/</span><span>{h.id}</span></nav>
      <section className="ficha-head">
        <div>
          <h1>Hogar {h.id}, cuenta {h.cuenta}</h1>
          <p>{h.arquetipo}. {kwh(h.kwhDia, 2)} al día, {n1(h.puntaShare * 100)} % en punta, {h.dias} días medidos. Barrio {h.barrio} <Origen tipo="simulado" />.</p>
          <div className="ficha-links">
            <Link className="btn btn-secondary" to={`/hogar/${h.id}/hoy`}>Ver como el hogar</Link>
            <Link className="btn btn-ghost" to={`/tablet/${h.id}`}>Pantalla de la casa</Link>
          </div>
        </div>
        <div className="ficha-ice">
          <span className="figure">{h.ice}</span>
          <span className={`tag tag-${h.segmento.toLowerCase()}`}>{h.segmento}</span>
        </div>
      </section>

      <section className="ficha-grid">
        <div>
          <h2>Subíndices</h2>
          <dl className="subs subs-dense">
            {([['punta', 'Punta'], ['eficiencia', 'Consumo'], ['estabilidad', 'Regularidad'], ['pago', 'Pagos']] as const).map(([k, t]) => (
              <div key={k} className="sub"><dt>{t}</dt><dd><Medidor valor={h.sub[k]} etiqueta={`${t}: ${h.sub[k]}`} /><span className="num">{h.sub[k]}</span></dd></div>
            ))}
          </dl>
        </div>
        <div>
          <h2>Señales de uso al mes</h2>
          <table className="table table-dense">
            <thead><tr><th>Señal</th><th className="num">kWh</th><th className="num">Pesos</th></tr></thead>
            <tbody>
              {SENALES.map(([k, t]) => <tr key={k}><td>{t}</td><td className="num">{n0(h.senales[k].kwhMes)}</td><td className="num">{pesos(h.senales[k].kwhMes * h.precioKwh)}</td></tr>)}
              {h.senales.solar && <tr><td>Entregado a la red</td><td className="num">{n0(h.senales.solar.kwhMes)}</td><td className="num">sin dato</td></tr>}
            </tbody>
            <tfoot><tr><td>Explicado por las tres señales</td><td className="num">{n0(explicado)} de {n0(total)}</td><td className="num">{n0((explicado / total) * 100)} % de lo medido</td></tr></tfoot>
          </table>
          <p className="fine"><Origen tipo="estimado">balance de energía</Origen> «Resto» es lo que las señales no explican; si las señales sumaran más que lo medido, el modelo estaría mal.{suma > total * 1.01 ? ' Aquí suman de más: revisar.' : ''}</p>
        </div>
      </section>

      <section className="ficha-grid">
        <div>
          <h2>Entre semana y fin de semana</h2>
          <Curva24 serie={h.semana} referencia={h.finde} refEtiqueta="Fin de semana" etiqueta="Perfil por hora entre semana" inyeccion={h.solar ? h.inyeccion : undefined} />
        </div>
        <div>
          <h2>Hora por mes</h2>
          <MapaCalor filas={h.heatmap} etiqueta={`Mapa de calor del hogar ${h.id}`} />
        </div>
      </section>

      <section className="ficha-grid">
        <div>
          <h2>Portafolio sugerido</h2>
          <p className="fine">Hasta 3 productos del portafolio de EPM, en orden de prioridad. El puntaje va de 0 a 100 y cada producto se justifica con señales de los datos del hogar.</p>
          <ol className="offers offers-dense">
            {h.productos.map((p) => (
              <li key={p.id} className="offer">
                <span className="offer-n num">{p.prioridad}</span>
                <div>
                  <h3>{p.nombre} <code className="offer-code">{p.codigo}</code></h3>
                  <p className="offer-que">{p.que}</p>
                  <p className="offer-por">Por qué, puntaje <span className="num">{p.puntaje}</span> de 100:</p>
                  <ul className="offer-senales">{p.senales.map((s) => <li key={s}>{s.endsWith('.') ? s : `${s}.`}</li>)}</ul>
                  <p className="offer-v">{p.kwhMes > 0 ? `${n0(p.kwhMes)} kWh al mes` : 'Sin ahorro de energía'}{p.pesosMes > 0 ? `, ${pesos(p.pesosMes)} al mes` : ''}. {p.nota}.</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h2>Pagos</h2>
          <dl className="facts">
            <div><dt>Facturas</dt><dd className="num">{h.pago.facturas}</dd></div>
            <div><dt>Pagadas tarde</dt><dd className="num">{h.pago.tarde}</dd></div>
            <div><dt>Pendientes</dt><dd className="num">{h.pago.pendientes}</dd></div>
            <div><dt>Mora más larga</dt><dd className="num">{h.pago.moraMaxDias ? `${h.pago.moraMaxDias} días` : 'Ninguna'}</dd></div>
            <div><dt>Factura promedio</dt><dd className="num">{pesos(h.facturaMedia)}</dd></div>
            <div><dt>Precio del kWh</dt><dd className="num">{pesos(h.precioKwh)}</dd></div>
            <div><dt>Riesgo de pago</dt><dd className={`num${h.pago.riesgo >= 50 ? ' is-risk' : ''}`}>{h.pago.riesgo} de 100</dd></div>
          </dl>
          <p className="fine"><Origen tipo="estimado">{fuenteRiesgo(d)}</Origen></p>
          {h.mora.length > 0 && <p className="fine">Facturas en mora: {h.mora.slice(0, 4).map((m) => `${fecha(m.vence)} (${m.dias} días)`).join(', ')}{h.mora.length > 4 ? ` y ${h.mora.length - 4} más` : ''}.</p>}
        </div>
      </section>

      <section className="message">
        <h2>Mensaje que recibiría el hogar</h2>
        <div className="bubble"><p>{mensaje}</p></div>
        <p className="fine"><Origen tipo="propuesta">enviado por WhatsApp, generado con los datos de esta ficha</Origen> Consumo permanente: {n2(h.base)} kWh cada hora.</p>
      </section>
    </div>
  );
}
