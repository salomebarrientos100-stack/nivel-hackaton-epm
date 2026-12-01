import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useDatos, type Datos } from '../data';
import { Chigui } from './Chigui';

/** Envuelve una pantalla que necesita los datos: dibuja cargando, error y listo. */
export function ConDatos({ children, forma = 'lista' }: { children: (d: Datos) => ReactNode; forma?: 'lista' | 'panel' }) {
  const s = useDatos();
  if (s.estado === 'cargando') return <Esqueleto forma={forma} />;
  if (s.estado === 'error') return (
    <div className="state state-error" role="alert">
      <h2>No pudimos leer los datos de los hogares</h2>
      <p>{s.mensaje}. Genera el archivo con <code>npm run datos</code> desde la carpeta del proyecto y recarga la página.</p>
      <button type="button" className="btn btn-primary" onClick={() => location.reload()}>Recargar</button>
    </div>
  );
  return <>{children(s.datos)}</>;
}

export function Esqueleto({ forma }: { forma: 'lista' | 'panel' }) {
  return (
    <div className={`skeleton skeleton-${forma}`} aria-busy="true" aria-label="Cargando datos">
      <div className="sk sk-head" />
      <div className="sk sk-block" />
      <div className="sk sk-line" /><div className="sk sk-line" /><div className="sk sk-line sk-short" />
    </div>
  );
}

export function Vacio({ titulo, texto, accion }: { titulo: string; texto: string; accion?: ReactNode }) {
  return (
    <div className="state state-empty">
      <Chigui animo="atento" nivel={0.3} tam={120} titulo="Chigüi esperando" />
      <h3>{titulo}</h3>
      <p>{texto}</p>
      {accion}
    </div>
  );
}

export function NoEncontrado() {
  return (
    <main className="page-center">
      <Vacio titulo="Esta página no existe" texto="Vuelve al inicio y elige si entras como hogar o como EPM." accion={<Link className="btn btn-primary" to="/">Ir al inicio</Link>} />
    </main>
  );
}

/** Etiqueta honesta del origen de un número. */
export function Origen({ tipo, children }: { tipo: 'real' | 'estimado' | 'simulado' | 'propuesta'; children?: ReactNode }) {
  const txt = { real: 'Dato real del reto', estimado: 'Estimado con los datos', simulado: 'Simulado', propuesta: 'Propuesta' }[tipo];
  return <span className={`origin origin-${tipo}`}>{txt}{children ? <>: {children}</> : null}</span>;
}
