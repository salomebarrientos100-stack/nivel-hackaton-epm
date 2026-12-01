import { pesos, type Hogar } from '../data';

/** Mensaje de WhatsApp que EPM le mandaría a este hogar, armado con los datos de su ficha. */
export function mensajeWhatsApp(h: Hogar) {
  const p0 = h.productos[0];
  return h.pago.riesgo >= 50
    ? 'Hola, en EPM vimos que tu factura puede pesar este mes. Puedes dividirla en cuotas o pasarte a prepago sin costo. Responde SÍ y te llamamos.'
    : `Hola, tu índice de energía es ${h.ice} de 100. ${p0 ? `${p0.senal}.` : ''} Si mueves la plancha o la ducha antes de las 6 p. m., ahorras unos ${pesos(h.puntaDia * 0.3 * 30 * h.precioKwh)} al mes.`;
}
