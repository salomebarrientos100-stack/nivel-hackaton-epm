import { useEffect, useState } from 'react';
import { CasaMapa, CUARTOS, cargaCuarto, type Cuarto } from '../../components/CasaMapa';
import { MapaCalor, Medidor } from '../../components/charts';
import { Origen } from '../../components/Estado';
import { hora, horaActual, kwh, n0, pesos } from '../../data';
import { useHogar } from './HogarShell';

const ARQ: Record<string, string> = {
  'Consumo nocturno': 'Tu casa vive de noche: casi todo tu consumo llega después de las 6 p. m.',
  'Consumo diurno': 'Tu casa consume más en el día: buena señal para paneles solares.',
  'Consumo matutino': 'Tu casa arranca temprano: el consumo sube antes de las 8 a. m.',
  'Consumo parejo': 'Tu casa consume parejo todo el día, sin un pico muy marcado.',
};

export function Casa() {
  const { h } = useHogar();
  const [sel, setSel] = useState<Cuarto>('sala');
  const [hr, setHr] = useState(horaActual());
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (!play) return;
    const id = window.setInterval(() => setHr((x) => { if (x >= 23) { setPlay(false); return 23; } return x + 1; }), 650);
    return () => window.clearInterval(id);
  }, [play]);
  const s = h.senales[CUARTOS[sel].senal];
  const c = cargaCuarto(h, hr);
  const top = (['cocina', 'sala', 'bano', 'alcobas'] as const).reduce((a, k) => (c[k] > c[a] ? k : a), 'cocina' as Cuarto);
  const solarPosible = h.productos.some((p) => p.id === 'solar');
  return (
    <div className="screen">
      <section>
        <h1>Tu casa, hora por hora</h1>
        <CasaMapa h={h} hr={hr} sel={sel} onSel={setSel} solarPosible={solarPosible} />
        <div className="day-ctl">
          <button type="button" className="btn btn-primary" onClick={() => { if (!play && hr >= 23) setHr(0); setPlay(!play); }} aria-pressed={play}>
            {play ? 'Pausar' : 'Reproducir el día'}
          </button>
          <label className="scrub" htmlFor="hora-casa">
            <span>{hora(hr)}</span>
            <input id="hora-casa" type="range" min={0} max={23} step={1} value={hr} onChange={(e) => { setPlay(false); setHr(+e.target.value); }} aria-valuetext={hora(hr)} />
          </label>
        </div>
        <p className="day-sum" aria-live="polite">A las {hora(hr)} tu casa gasta {kwh(h.perfil[hr], 2)}{h.perfil[hr] > h.base * 1.1 ? `; lo que más pesa es ${({ cocina: 'la cocina', sala: 'la sala', bano: 'el baño', alcobas: 'las alcobas', techo: 'el techo' } as const)[top]}` : ', casi solo lo que nunca se apaga'}{h.solar && c.techo > 0.01 ? ` y tu techo entrega ${kwh(c.techo, 2)}` : ''}.</p>
        <div className="room-detail" aria-live="polite">
          <h2>{CUARTOS[sel].nombre}</h2>
          {sel === 'techo' && !h.solar ? (
            <p>Aún no tienes paneles. Por cómo consumes de día, tu techo es buen candidato: mira la pestaña Beneficios.</p>
          ) : s ? (
            <>
              <p className="room-detail-n"><span className="figure">{kwh(c[sel], 2)}</span> a las {hora(hr)}</p>
              <p>{n0(s.kwhMes)} kWh al mes, unos {pesos(s.kwhMes * h.precioKwh)}. {s.nota}.</p>
            </>
          ) : <p>Tu casa no tiene paneles solares.</p>}
          <p className="fine"><Origen tipo="estimado">reparto leído en tu curva hora a hora, no un medidor por aparato</Origen></p>
        </div>
      </section>

      <section className="persona">
        <h2>Tu perfil: {h.arquetipo.toLowerCase()}</h2>
        <p>{ARQ[h.arquetipo]}</p>
      </section>

      <section>
        <h2>Tu índice de energía: {h.ice} de 100</h2>
        <dl className="subs">
          {([['punta', 'Hora pico', 'Qué tan poco usas de 6 a 10 p. m.'], ['eficiencia', 'Consumo', 'Frente a los otros 21 hogares'], ['estabilidad', 'Regularidad', 'Qué tan parejo es tu consumo'], ['pago', 'Pagos', 'Puntualidad de tus facturas']] as const).map(([k, t, desc]) => (
            <div key={k} className="sub">
              <dt>{t}<span>{desc}</span></dt>
              <dd><Medidor valor={h.sub[k]} etiqueta={`${t}: ${h.sub[k]} de 100`} /><span className="num">{h.sub[k]}</span></dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2>Tu consumo por hora, mes a mes</h2>
        <MapaCalor filas={h.heatmap} etiqueta="Consumo promedio por hora y mes" />
      </section>
    </div>
  );
}
