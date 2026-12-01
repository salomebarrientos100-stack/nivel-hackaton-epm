import { useState } from 'react';
import { Chigui } from '../../components/Chigui';
import { Origen } from '../../components/Estado';
import { kwh, n0, pesos } from '../../data';
import { nivelDe } from './calc';
import { useHogar } from './HogarShell';

const DESCUENTO = 0.15; // propuesta: 15 % del valor de los kWh que salen de la punta

export function Beneficios() {
  const { h } = useHogar();
  const [mover, setMover] = useState(20);
  const kwhMovidos = h.puntaDia * (mover / 100) * 30;
  const descuento = kwhMovidos * h.precioKwh * DESCUENTO;
  const solar = h.productos.find((p) => p.id === 'solar');
  return (
    <div className="screen">
      <section className="deal">
        <h1>Baja tu consumo en hora pico y gana descuento</h1>
        <div className="deal-pet">
          <Chigui animo={mover >= 30 ? 'feliz' : 'atento'} nivel={Math.min(0.98, nivelDe(h) + mover / 100 * 0.5)} tam={150} titulo={`Con el ${mover} % fuera de la punta, el embalse de Chigüi sube`} />
        </div>
        <label className="deal-slider" htmlFor="mover">
          <span>Muevo fuera de las 6 a 10 p. m. el <strong className="num">{mover} %</strong> de lo que gasto ahí</span>
          <input id="mover" type="range" min={5} max={60} step={5} value={mover} onChange={(e) => setMover(+e.target.value)} aria-valuetext={`${mover} %`} />
        </label>
        <div className="deal-out">
          <div><span className="figure">{pesos(descuento)}</span><span>de descuento al mes</span></div>
          <div><span className="figure">{n0(kwhMovidos)}</span><span>kWh fuera de la punta</span></div>
        </div>
        <p className="fine"><Origen tipo="propuesta">descuento de {DESCUENTO * 100} % sobre lo que mueves</Origen>. Tu casa gasta {kwh(h.puntaDia, 2)} cada día en punta.</p>
      </section>

      {solar ? (
        <section className="solar">
          <h2>Tu techo puede pagar parte de tu luz</h2>
          <p>Tu casa consume {solar.senal.replace(' al día', ' cada día')}, justo cuando hay sol.</p>
          <div className="deal-out">
            <div><span className="figure">{solar.kwp} kWp</span><span>sistema sugerido</span></div>
            <div><span className="figure">{pesos(solar.pesosMes)}</span><span>menos al mes</span></div>
          </div>
          <button type="button" className="btn btn-primary">Quiero que EPM me visite</button>
          <p className="fine"><Origen tipo="estimado">{solar.nota}</Origen></p>
        </section>
      ) : h.solar ? (
        <section className="solar">
          <h2>Tu casa ya genera energía</h2>
          <p>Entregaste {n0(h.solarKwh)} kWh a la red. Durante El Niño eres un aliado: cada kWh que entregas al mediodía es agua que no sale del embalse.</p>
        </section>
      ) : null}

      <section>
        <h2>Lo que te recomendamos</h2>
        <ul className="offers">
          {h.productos.map((p) => (
            <li key={p.id} className="offer">
              <span className="offer-n num">{p.prioridad}</span>
              <div>
                <h3>{p.nombre}</h3>
                <p>{p.que}</p>
                <p className="offer-por">Lo que vimos en tus datos: {p.senales.filter((s) => !/riesgo de mora/i.test(s)).map((s) => s.charAt(0).toLowerCase() + s.slice(1)).join('; ').replace(/\.$/, '')}.</p>
                {p.pesosMes > 0 && <p className="offer-v"><span className="num">{pesos(p.pesosMes)}</span> al mes, {n0(p.kwhMes)} kWh</p>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
