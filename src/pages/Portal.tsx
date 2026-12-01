import { Link } from 'react-router-dom';
import { Chigui } from '../components/Chigui';
import { ConDatos } from '../components/Estado';
import { Curva24 } from '../components/charts';

export function Portal() {
  return (
    <main className="portal">
      <header className="portal-top container">
        <span className="wordmark">nivel</span>
        <span className="portal-for">Hackatón Innóvate Grupo EPM 2026</span>
      </header>
      <section className="portal-main container">
        <div className="portal-copy">
          <h1>Lo que no gastas a las 8 p. m. se queda en el embalse</h1>
          <p className="lead">Un índice por hogar para que EPM sepa a quién llamar y cada familia vea cuánto ahorra, en pesos y en agua.</p>
          <div className="portal-doors">
            <Link to="/hogar" className="door door-home">
              <span className="door-title">Soy un hogar</span>
              <span className="door-sub">Chigüi, tu casa y tu factura</span>
            </Link>
            <Link to="/epm" className="door door-epm">
              <span className="door-title">Soy EPM</span>
              <span className="door-sub">ICE, búsqueda y El Niño</span>
            </Link>
          </div>
          <div className="portal-more">
            <Link to="/demo?h=H15" className="portal-tablet">Ver la demo guiada del pitch</Link>
            <Link to="/tablet/H07" className="portal-tablet">Ver la pantalla de la casa, para tablet</Link>
          </div>
        </div>
        <div className="portal-stage">
          <Chigui animo="feliz" nivel={0.62} tam={300} titulo="Chigüi, el chigüiro del embalse, sentado en el agua" />
          <ConDatos forma="panel">
            {(d) => (
              <div className="portal-curve">
                <Curva24 serie={d.promedio} etiqueta="Consumo promedio por hora de los 22 hogares del reto" alto={150} />
                <p className="portal-note">Un año de consumo hora a hora de {d.hogares.length} hogares: el pico llega a las 8 p. m.</p>
              </div>
            )}
          </ConDatos>
        </div>
      </section>
    </main>
  );
}
