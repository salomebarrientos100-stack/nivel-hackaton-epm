import { Origen } from '../../components/Estado';
import { n1 } from '../../data';
import { rankingBarrios } from './calc';
import { useHogar } from './HogarShell';

const pct = (v: number) => `${v <= 0 ? '' : '+'}${n1(v * 100)} %`;

export function Barrio() {
  const { h, d } = useHogar();
  const r = rankingBarrios(d);
  const pos = r.findIndex((x) => x.barrio === h.barrio) + 1;
  const mio = h.puntaPrev28 ? (h.puntaUlt28 - h.puntaPrev28) / h.puntaPrev28 : 0;
  const vecinos = d.hogares.filter((x) => x.barrio === h.barrio).map((x) => ({ id: x.id, c: x.puntaPrev28 ? (x.puntaUlt28 - x.puntaPrev28) / x.puntaPrev28 : 0 })).sort((a, b) => a.c - b.c);
  const max = Math.max(...r.map((x) => Math.abs(x.cambio)), 0.01);
  return (
    <div className="screen">
      <section className="league-head">
        <h1>{h.barrio} va de {pos} entre {r.length} barrios</h1>
        <p>Gana el barrio que más baja su consumo de 6 a 10 p. m. frente a las cuatro semanas anteriores. Premio colectivo: arreglo del parque del barrio.</p>
        <p className="fine"><Origen tipo="propuesta">reto y premio</Origen> <Origen tipo="simulado">los datos no traen barrio; los 22 hogares se repartieron en cuatro</Origen></p>
      </section>

      <section>
        <h2>Cambio del consumo en punta</h2>
        <ol className="league">
          {r.map((b, i) => (
            <li key={b.barrio} className={b.barrio === h.barrio ? 'is-mine' : ''}>
              <span className="league-pos num">{i + 1}</span>
              <span className="league-name">{b.barrio}<small>{b.hogares} hogares</small></span>
              <span className="league-bar"><i className={b.cambio <= 0 ? 'down' : 'up'} style={{ ['--w' as string]: (Math.abs(b.cambio) / max).toFixed(3) }} /></span>
              <span className="league-v num">{pct(b.cambio)}</span>
            </li>
          ))}
        </ol>
        <p className="fine"><Origen tipo="real">consumo de 6 a 10 p. m., últimas cuatro semanas medidas frente a las cuatro anteriores</Origen></p>
      </section>

      <section>
        <h2>Tu aporte</h2>
        <p className="mine"><span className="figure">{pct(mio)}</span> en tu casa</p>
        <ul className="neighbors">
          {vecinos.map((v) => <li key={v.id} className={v.id === h.id ? 'is-mine' : ''}><span>{v.id === h.id ? 'Tu casa' : `Vecino ${v.id}`}</span><span className="num">{pct(v.c)}</span></li>)}
        </ul>
      </section>
    </div>
  );
}
