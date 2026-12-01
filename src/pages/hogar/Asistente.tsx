import { useEffect, useState } from 'react';
import { horaActual, kwh, n0, pesos, hora, type Datos, type Hogar } from '../../data';
import { VOCES, VOZ_CHIGUI, callar, despertarAudio, elegirVoz, hablar, normalizar, prepararVoz, useEscucha, useVozChigui } from '../../lib/voz';
import { SUB_NOMBRE, enLaHora, prediccionFactura, rankingBarrios } from './calc';

const SALUDOS = ['¡Claro!', '¡Te cuento!', '¡Buena pregunta!', '¡Mira!'];
let iSaludo = 0;

function responder(q: string, h: Hogar, d: Datos): string {
  const r = responderDato(q, h, d);
  return r.startsWith('Puedes preguntarme') ? `¡Hola! ${r}` : `${SALUDOS[iSaludo++ % SALUDOS.length]} ${r}`;
}

function responderDato(q: string, h: Hogar, d: Datos): string {
  const t = normalizar(q);
  const hr = horaActual();
  const a = enLaHora(h, d, hr);
  const has = (...w: string[]) => w.some((x) => t.includes(x));
  if (has('ahorr', 'apag', 'dejo', 'dejar', 'salv')) return `Si apagas lo que no es permanente ahora, a las ${hora(hr)}, ahorras ${pesos(a.pesosHora)} en esta hora y dejas ${n0(a.eq.litros)} litros de agua en el embalse.`;
  if (has('ahora', 'gasto', 'gastando', 'consum')) return `A esta hora tu casa gasta ${kwh(a.kwhHora, 2)}, unos ${pesos(a.kwhHora * h.precioKwh)}. ${a.punta ? 'Es hora pico: es el mejor momento para apagar algo.' : 'No es hora pico.'}`;
  if (has('factura', 'pagar', 'cuenta', 'cobr')) { const p = prediccionFactura(h); return `Si sigues como vas, tu próxima factura sería de unos ${pesos(p.valor)}. ${h.pago.pendientes ? `Tienes ${h.pago.pendientes} facturas pendientes.` : 'Estás al día.'}`; }
  if (has('barrio', 'reto', 'vecin', 'gan')) { const r = rankingBarrios(d); const i = r.findIndex((x) => x.barrio === h.barrio); return `${h.barrio} va de ${i + 1} entre ${r.length} barrios este mes.`; }
  if (has('pico', 'punta')) return 'La hora pico va de 6 a 10 de la noche. Ahí todos los hogares prenden a la vez y producir energía cuesta más, sobre todo con El Niño.';
  if (has('panel', 'solar')) { const s = h.productos.find((p) => p.id === 'solar'); return s ? `Tu casa es candidata a paneles: con ${s.kwp} kWp ahorrarías unos ${pesos(s.pesosMes)} al mes.` : h.solar ? 'Tu casa ya tiene paneles y entrega energía a la red.' : 'Por ahora tu casa no es la mejor candidata a paneles.'; }
  if (has('ice', 'puntaje', 'nota', 'como voy')) return `Tu índice de comportamiento energético es ${h.ice} de 100. Lo que más puedes mejorar es ${SUB_NOMBRE[Object.entries(h.sub).sort((x, y) => x[1] - y[1])[0][0]]}.`;
  if (has('consejo', 'que hago', 'ayuda', 'tip', 'recomend')) { const p = h.productos[0]; return p ? `${p.nombre}. ${p.senal}.` : 'Sigue así: tu casa está entre las más eficientes.'; }
  return 'Puedes preguntarme: cuánto gasto ahora, cuánto ahorro si apago, cómo va mi barrio, o cuánto será mi factura.';
}

export function Asistente({ h, d }: { h: Hogar; d: Datos }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [resp, setResp] = useState<{ q: string; a: string } | null>(null);
  const preguntar = (q: string) => { const a = responder(q, h, d); setResp({ q, a }); hablar(a); };
  const voz = useEscucha(preguntar);
  const vc = useVozChigui();
  const [vozSel, setVozSel] = useState(VOZ_CHIGUI.voz);
  useEffect(() => { if (abierto) prepararVoz(); else callar(); }, [abierto]);
  return (
    <div className={`assistant${abierto ? ' is-open' : ''}`}>
      {abierto && (
        <div className="assistant-panel" role="dialog" aria-label="Pregúntale a Chigüi">
          <div className="assistant-head">
            <h2>Pregúntale a Chigüi</h2>
            <button type="button" className="btn btn-ghost" onClick={() => setAbierto(false)}>Cerrar</button>
          </div>
          <div className="assistant-voces" role="group" aria-label="Voz de Chigüi">
            <span>Voz</span>
            {VOCES.map((v, i) => (
              <button key={v} type="button" className="assistant-voz" aria-pressed={vozSel === v}
                onClick={() => { elegirVoz(v); setVozSel(v); hablar('¡Hola! Soy Chigüi. ¡Juntos cuidamos el embalse!'); }}>{i + 1}</button>
            ))}
          </div>
          {resp ? (
            <div className="assistant-turn" aria-live="polite">
              <p className="assistant-q">{resp.q}</p>
              <p className="assistant-a">{resp.a}</p>
            </div>
          ) : <p className="assistant-hint">Habla o escribe: «¿cuánto ahorro si apago ahora?»</p>}
          {vc.fase === 'cargando' && <p className="assistant-hint" aria-live="polite">Preparando la voz de Chigüi{vc.avance > 0.01 ? ` (${Math.min(99, Math.round(vc.avance * 100))} %)` : ''}. Solo la primera vez.</p>}
          {voz.estado === 'escuchando' && <p className="assistant-live" aria-live="polite">{voz.parcial || 'Te escucho…'}</p>}
          {voz.estado === 'error' && <p className="assistant-error" role="alert">{voz.error}</p>}
          <form className="assistant-form" onSubmit={(e) => { e.preventDefault(); if (texto.trim()) { preguntar(texto); setTexto(''); } }}>
            <label className="visually-hidden" htmlFor="q-hogar">Tu pregunta</label>
            <input id="q-hogar" name="q" autoComplete="off" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe tu pregunta" />
            <button type="submit" className="btn btn-secondary">Preguntar</button>
          </form>
        </div>
      )}
      <button type="button" className={`mic${voz.estado === 'escuchando' ? ' is-live' : ''}`} aria-label={voz.estado === 'escuchando' ? 'Dejar de escuchar' : 'Hablarle a Chigüi'}
        onClick={() => { despertarAudio(); setAbierto(true); if (voz.estado === 'escuchando') voz.parar(); else voz.escuchar(); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
      </button>
    </div>
  );
}
