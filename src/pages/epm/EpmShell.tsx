import { Link, NavLink, Outlet, useOutletContext } from 'react-router-dom';
import { ConDatos } from '../../components/Estado';
import { fecha, type Datos } from '../../data';

export const useEpm = () => useOutletContext<Datos>();

export function EpmShell() {
  return (
    <div className="epm">
      <header className="epm-bar">
        <div className="epm-bar-in">
          <Link to="/" className="wordmark wordmark-light" aria-label="Nivel, inicio">nivel</Link>
          <span className="epm-for">para Grupo EPM</span>
          <nav className="epm-nav" aria-label="Panel de EPM">
            <NavLink end to="/epm">Hogares e ICE</NavLink>
            <NavLink to="/epm/mapa">Mapa de barrios</NavLink>
            <NavLink to="/epm/nino">El Niño</NavLink>
            <NavLink to="/epm/piloto">Piloto con usuarios</NavLink>
          </nav>
        </div>
      </header>
      <main className="epm-main">
        <ConDatos forma="panel">
          {(d) => (
            <>
              <Outlet context={d} />
              <footer className="epm-foot">
                {d.fuente}, de {fecha(d.hogares.map((h) => h.desde).sort()[0])} a {fecha(d.hogares[0].hasta)}. Los datos no salen de este computador.
              </footer>
            </>
          )}
        </ConDatos>
      </main>
    </div>
  );
}
