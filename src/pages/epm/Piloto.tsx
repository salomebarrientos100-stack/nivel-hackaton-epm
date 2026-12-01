import { useState } from 'react';
import { Origen, Vacio } from '../../components/Estado';
import { n0, n2 } from '../../data';
import { tamanoMuestra } from '../../lib/nino';
import { useEpm } from './EpmShell';

export function Piloto() {
  const d = useEpm();
  const [efecto, setEfecto] = useState(0.05);
  const puntas = d.hogares.map((h) => h.puntaDia);
  const media = puntas.reduce((s, v) => s + v, 0) / puntas.length;
  const sigma = Math.sqrt(puntas.reduce((s, v) => s + (v - media) ** 2, 0) / (puntas.length - 1));
  const n = tamanoMuestra(sigma, media * efecto);
  return (
    <div className="panel">
      <section>
        <h1>¿La app cambia el consumo? Un piloto para saberlo</h1>
        <p className="lead">Comparar hogares que usan Nivel con hogares que no, elegidos al azar dentro del mismo segmento, para medir el efecto real y no solo estimarlo.</p>
      </section>

      <section className="pilot">
        <ol className="steps">
          <li><h3>Sortear</h3><p>Dentro de cada segmento del ICE, la mitad recibe Nivel y la otra mitad sigue igual.</p></li>
          <li><h3>Medir antes</h3><p>Cuatro semanas de consumo hora a hora de ambos grupos, sin intervenir.</p></li>
          <li><h3>Intervenir</h3><p>Ocho semanas con Chigüi, mensajes, reto de barrio y descuento en punta.</p></li>
          <li><h3>Comparar</h3><p>Diferencia en diferencias del consumo de 6 a 10 p. m., la mora y la factura.</p></li>
        </ol>
      </section>

      <section className="sim">
        <div className="sim-controls">
          <label className="ctl" htmlFor="efecto">
            <span>Efecto mínimo que queremos detectar en la punta<strong className="num">{Math.round(efecto * 100)} %</strong></span>
            <input id="efecto" type="range" min={0.02} max={0.2} step={0.01} value={efecto} onChange={(e) => setEfecto(+e.target.value)} aria-valuetext={`${Math.round(efecto * 100)} %`} />
          </label>
          <p className="fine">Con la variación real entre los {d.hogares.length} hogares: punta media de {n2(media)} kWh al día, desviación de {n2(sigma)}. Confianza del 95 % y poder del 80 %.</p>
        </div>
        <div className="sim-out">
          <div className="stat stat-big">
            <span className="figure">{n0(n)}</span>
            <span>hogares por grupo</span>
            <span className="ci">{n0(n * 2)} en total</span>
          </div>
          <p className="fine"><Origen tipo="estimado">prueba t de dos grupos; un diseño con medición antes y después necesita menos hogares</Origen></p>
        </div>
      </section>

      <section>
        <h2>Resultados</h2>
        <Vacio titulo="El piloto aún no empieza" texto="Cuando los grupos tengan ocho semanas de datos, aquí aparecerá la diferencia entre usuarios y no usuarios, con su intervalo." />
      </section>
    </div>
  );
}
