import { Barras } from '../../components/charts';
import { Origen, Vacio } from '../../components/Estado';
import { fecha, mes, n0, pesos } from '../../data';
import { prediccionFactura } from './calc';
import { useHogar } from './HogarShell';

export function Factura() {
  const { h } = useHogar();
  if (!h.facturas.length) return <div className="screen"><Vacio titulo="Aún no hay facturas" texto="Cuando llegue tu primera factura la verás aquí con su consumo." /></div>;
  const p = prediccionFactura(h);
  const sube = p.valor > p.promedio;
  const pend = h.facturas.filter((f) => f.estado === 'Pendiente');
  const ult = h.facturas.slice(-12);
  return (
    <div className="screen">
      <section className="bill-next">
        <h1>Tu próxima factura</h1>
        <p><span className="figure">{pesos(p.valor)}</span></p>
        <p className={sube ? 'bill-up' : 'bill-down'}>{sube ? `${pesos(p.valor - p.promedio)} más` : `${pesos(p.promedio - p.valor)} menos`} que el promedio de tus últimas tres facturas.</p>
        <p className="fine"><Origen tipo="estimado">tu consumo diario de {n0(p.kwhMes / 30)} kWh por 30 días, al precio de tus últimas facturas</Origen></p>
      </section>

      {pend.length > 0 && (
        <section className="bill-alert" role="status">
          <h2>Tienes {pend.length} {pend.length === 1 ? 'factura pendiente' : 'facturas pendientes'}</h2>
          <p>Antes de que crezcan los intereses, puedes dividir el pago o pasarte a energía prepago.</p>
          <button type="button" className="btn btn-primary">Ver planes de pago</button>
        </section>
      )}

      <section>
        <h2>Tus últimas facturas</h2>
        <Barras datos={ult.map((f) => ({ k: mes(f.fecha.slice(0, 7)), v: f.valor, tono: f.estado === 'Pendiente' ? 'peak' : undefined }))} etiqueta="Valor de tus facturas" formato={pesos} />
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Fecha</th><th className="num">Valor</th><th className="num">kWh</th><th>Estado</th></tr></thead>
          <tbody>
            {[...ult].reverse().map((f) => (
              <tr key={f.fecha + f.valor}>
                <td>{fecha(f.fecha)}</td>
                <td className="num">{pesos(f.valor)}</td>
                <td className="num">{n0(f.kwh)}</td>
                <td><span className={`tag tag-${f.estado.toLowerCase()}`}>{f.estado}{f.diasTarde && f.diasTarde > 0 ? `, ${f.diasTarde} días tarde` : ''}</span></td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <p className="fine"><Origen tipo="real">facturas del reto; incluyen subsidio y alumbrado</Origen></p>
      </section>
    </div>
  );
}
