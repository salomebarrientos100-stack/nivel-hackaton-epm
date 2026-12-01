import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Chigui } from '../components/Chigui';
import { Curva24 } from '../components/charts';
import { ConDatos, NoEncontrado, Origen } from '../components/Estado';
import { PUNTA, esPunta, median, pesos, type Datos, type Hogar } from '../data';
import { animoDe, enLaHora, nivelDe, rankingBarrios } from './hogar/calc';

type Alerta = { tono: 'peak' | 'info' | 'risk' | 'win'; titulo: string; texto: string };

function alertas(h: Hogar, d: Datos, hr: number, min: number): Alerta[] {
  const a = enLaHora(h, d, hr);
  const out: Alerta[] = [];
  if (esPunta(hr)) out.push({ tono: 'peak', titulo: 'Hora pico hasta las 10 p. m.', texto: `Apagar lo que no necesitas ahorra ${pesos(a.pesosHora)} esta hora.` });
  else if (hr < PUNTA[0]) { const faltan = (PUNTA[0] - hr) * 60 - min; out.push({ tono: 'info', titulo: `La hora pico empieza en ${faltan >= 60 ? `${Math.floor(faltan / 60)} h ${faltan % 60} min` : `${faltan} min`}`, texto: 'Buen momento para la lavadora, la plancha o cargar el celular.' }); }
  else out.push({ tono: 'win', titulo: 'Ya pasó la hora pico', texto: 'Desde ahora y hasta las 6 p. m. de mañana la energía le cuesta menos al sistema.' });
  if (h.pago.pendientes) out.push({ tono: 'risk', titulo: `${h.pago.pendientes} ${h.pago.pendientes === 1 ? 'factura pendiente' : 'facturas pendientes'}`, texto: 'Puedes dividirla en cuotas desde la app.' });
  if (h.nocheExtra > median(d.hogares.map((x) => x.nocheExtra))) out.push({ tono: 'info', titulo: 'Tus noches gastan más que las de tus vecinos', texto: 'Revisa luces y televisor encendidos sin nadie.' });
  const r = rankingBarrios(d); const pos = r.findIndex((x) => x.barrio === h.barrio) + 1;
  out.push({ tono: pos === 1 ? 'win' : 'info', titulo: `${h.barrio} va de ${pos} en el reto`, texto: pos === 1 ? 'Tu barrio va ganando el arreglo del parque.' : 'Baja tu punta esta semana para subir.' });
  if (h.productos.some((p) => p.id === 'solar')) out.push({ tono: 'win', titulo: 'Tu techo sirve para paneles', texto: 'Pide la visita de EPM desde la app.' });
  return out.slice(0, 4);
}

export function Tablet() {
  const { id } = useParams();
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setAhora(new Date()), 30_000); return () => clearInterval(t); }, []);
  const hr = ahora.getHours(), min = ahora.getMinutes();
  return (
    <main className="tablet">
      <ConDatos forma="panel">
        {(d) => {
          const h = d.hogares.find((x) => x.id === id);
          if (!h) return <NoEncontrado />;
          return (
            <div className={`tablet-in${esPunta(hr) ? ' is-peak' : ''}`}>
              <section className="tablet-left">
                <p className="tablet-clock num">{String(hr).padStart(2, '0')}:{String(min).padStart(2, '0')}</p>
                <p className="tablet-state">{esPunta(hr) ? 'Hora pico' : 'Fuera de punta'}</p>
                <Chigui animo={animoDe(h, hr)} nivel={nivelDe(h)} tam={300} />
              </section>
              <section className="tablet-mid">
                <h1>Tu casa hoy</h1>
                <Curva24 serie={h.hoy.horas} referencia={h.perfil} refEtiqueta="Tu promedio" marca={hr} etiqueta="Consumo por hora" alto={220} />
                <p className="fine"><Origen tipo="real">último día medido</Origen> <Origen tipo="propuesta">pantalla instalada por EPM en la casa</Origen></p>
              </section>
              <section className="tablet-right" aria-label="Alertas">
                <ul className="alerts">
                  {alertas(h, d, hr, min).map((a) => (
                    <li key={a.titulo} className={`alert alert-${a.tono}`}><h2>{a.titulo}</h2><p>{a.texto}</p></li>
                  ))}
                </ul>
                <Link to={`/hogar/${h.id}/hoy`} className="tablet-exit">Abrir la app del hogar</Link>
              </section>
            </div>
          );
        }}
      </ConDatos>
    </main>
  );
}
