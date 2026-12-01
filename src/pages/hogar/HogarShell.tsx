import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { ConDatos, NoEncontrado } from '../../components/Estado';
import type { Datos, Hogar } from '../../data';
import { Asistente } from './Asistente';

export type CtxHogar = { h: Hogar; d: Datos };
export const useHogar = () => useOutletContext<CtxHogar>();

/** Entrada sin registro: el hogar elige su número de cuenta (en producción, el link del mensaje de EPM). */
export function HogarEntrada() {
  const nav = useNavigate();
  const [cuenta, setCuenta] = useState('');
  return (
    <main className="phone">
      <header className="phone-top"><Link to="/" className="wordmark" aria-label="Nivel, inicio">nivel</Link></header>
      <ConDatos>
        {(d) => {
          const lista = [...d.hogares].sort((a, b) => a.cuenta.localeCompare(b.cuenta));
          const elegido = lista.find((h) => h.cuenta === cuenta);
          return (
            <section className="entry">
              <h1>Entra con tu número de cuenta</h1>
              <p>Sin contraseña ni registro. En producción llegarías desde el mensaje de WhatsApp o el código QR de la factura.</p>
              <form className="entry-form" onSubmit={(e) => { e.preventDefault(); if (elegido) nav(`/hogar/${elegido.id}/hoy`); }}>
                <label htmlFor="cuenta">Cuenta</label>
                <select id="cuenta" name="cuenta" value={cuenta} onChange={(e) => setCuenta(e.target.value)} required>
                  <option value="">Elige una de las 22 cuentas del reto</option>
                  {lista.map((h) => <option key={h.cuenta} value={h.cuenta}>{h.cuenta}, hogar {h.id}</option>)}
                </select>
                <button type="submit" className="btn btn-primary" disabled={!elegido}>Entrar</button>
              </form>
              <div className="entry-quick">
                <span>Hogares para la demostración</span>
                {['H07', 'H15', 'H02', 'H21'].map((id) => <Link key={id} to={`/hogar/${id}/hoy`} className="chip">{id}</Link>)}
              </div>
            </section>
          );
        }}
      </ConDatos>
    </main>
  );
}

const TABS = [['hoy', 'Hoy'], ['casa', 'Mi casa'], ['factura', 'Factura'], ['barrio', 'Barrio'], ['beneficios', 'Beneficios']] as const;

export function HogarShell() {
  const { id } = useParams();
  return (
    <ConDatos>
      {(d) => {
        const h = d.hogares.find((x) => x.id === id);
        if (!h) return <NoEncontrado />;
        return (
          <div className="phone">
            <header className="phone-top">
              <Link to="/" className="wordmark" aria-label="Nivel, inicio">nivel</Link>
              <span className="phone-who">Cuenta {h.cuenta}</span>
              <Link to="/hogar" className="phone-switch">Cambiar</Link>
            </header>
            <main className="phone-body"><Outlet context={{ h, d } satisfies CtxHogar} /></main>
            <Asistente h={h} d={d} />
            <nav className="tabbar" aria-label="Secciones del hogar">
              {TABS.map(([to, label]) => <NavLink key={to} to={to} className="tab">{label}</NavLink>)}
            </nav>
          </div>
        );
      }}
    </ConDatos>
  );
}
