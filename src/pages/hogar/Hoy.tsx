import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Chigui } from '../../components/Chigui';
import { Curva24 } from '../../components/charts';
import { Origen } from '../../components/Estado';
import { fecha, hora, horaActual, kwh, n0, pesos } from '../../data';
import { SUB_NOMBRE, animoDe, enLaHora, nivelSiApagas } from './calc';
import { useHogar } from './HogarShell';

export function Hoy() {
  const { h, d } = useHogar();
  const [hr, setHr] = useState(horaActual());
  const a = enLaHora(h, d, hr);
  const lv = nivelSiApagas(h, hr);
  const animo = lv.sube > 0.12 && hr >= 5 ? 'feliz' : animoDe(h, hr);
  const peor = Object.entries(h.sub).sort((x, y) => x[1] - y[1])[0][0];
  return (
    <div className="screen">
      <section className={`stage${a.punta ? ' is-peak' : ''}`}>
        <div className="stage-status">
          <span className="stage-hour">{hora(hr)}</span>
          <span className="stage-state">{a.punta ? 'Hora pico' : hr < 5 ? 'Madrugada' : 'Fuera de punta'}</span>
        </div>
        <Chigui animo={animo} nivel={lv.despues} tam={250} titulo={`Si apagas a las ${hora(hr)}, el embalse de Chigüi sube al ${Math.round(lv.despues * 100)} %`} />
        <span className="level-chip" aria-live="polite">Embalse {Math.round(lv.antes * 100)} %{lv.sube > 0.005 ? ` → ${Math.round(lv.despues * 100)} % si apagas` : ''}</span>
        <label className="scrub" htmlFor="hora">
          <span>Mueve la hora</span>
          <input id="hora" type="range" min={0} max={23} step={1} value={hr} onChange={(e) => setHr(+e.target.value)} aria-valuetext={hora(hr)} />
        </label>
      </section>

      <section className="save">
        <h1>Si apagas lo que no necesitas a las {hora(hr)}</h1>
        {a.minimo ? (
          <p className="save-min">A esta hora tu casa ya está en su mínimo: solo queda lo que nunca se apaga. Prueba con las 8 p. m.</p>
        ) : (
          <>
            <div className="save-money">
              <span className="figure">{pesos(a.pesosMes)}</span>
              <span className="save-unit">al mes, si lo haces todos los días</span>
            </div>
            <p className="save-more">{pesos(a.pesosHora)} cada vez{a.punta && a.restantePunta > a.evitables ? `, ${pesos(a.pesosPunta)} si lo sostienes hasta las 10 p. m.` : '.'}</p>
            <h2 className="save-who">A quién salvas en un mes</h2>
            <ul className="who">
              <li><span className="who-n figure">{n0(a.litrosMes)}</span><span>litros de agua que se quedan en el embalse de Chigüi</span></li>
              <li><span className="who-n figure">{n0(a.eq.horasNeveraVecino * 30)}</span><span>horas de nevera y router de una vecina</span></li>
              <li><span className="who-n figure">{n0(a.eq.hogaresEnPunta * 30)}</span><span>horas pico de un hogar del reto</span></li>
            </ul>
          </>
        )}
        <p className="fine">En un día típico tu casa gasta {kwh(a.kwhHora, 2)} a esa hora; {kwh(h.base, 2)} son permanentes y no se cuentan. <Origen tipo="estimado">1 kWh equivale a unos {d.supuestos.litrosPorKwh} litros en una central de 600 m de caída</Origen></p>
      </section>

      <section className="today">
        <h2>Tu día, hora por hora</h2>
        <Curva24 serie={h.hoy.horas} referencia={h.perfil} refEtiqueta="Tu promedio del año" marca={hr} etiqueta={`Consumo por hora del ${fecha(h.hoy.fecha)}`} inyeccion={h.solar ? h.inyeccion : undefined} />
        <p className="fine"><Origen tipo="real">último día medido, {fecha(h.hoy.fecha)}</Origen>. La hora es la de tu reloj.</p>
      </section>

      <Link to="../casa" className="ice-strip">
        <span className="ice-n figure">{h.ice}</span>
        <span className="ice-txt"><strong>Tu índice de energía, de 100</strong><span>{h.segmento}. Donde más puedes subir: {SUB_NOMBRE[peor]}.</span></span>
      </Link>
    </div>
  );
}
