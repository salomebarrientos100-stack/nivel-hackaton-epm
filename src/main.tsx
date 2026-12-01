import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, createHashRouter, Navigate, RouterProvider } from 'react-router-dom';
import '@fontsource-variable/fredoka';
import '@fontsource-variable/figtree';
import './styles/app.css';
import { Portal } from './pages/Portal';
import { HogarShell, HogarEntrada } from './pages/hogar/HogarShell';
import { Hoy } from './pages/hogar/Hoy';
import { Casa } from './pages/hogar/Casa';
import { Factura } from './pages/hogar/Factura';
import { Barrio } from './pages/hogar/Barrio';
import { Beneficios } from './pages/hogar/Beneficios';
import { EpmShell } from './pages/epm/EpmShell';
import { Hogares } from './pages/epm/Hogares';
import { Ficha } from './pages/epm/Ficha';
import { Nino } from './pages/epm/Nino';
import { Piloto } from './pages/epm/Piloto';
import { Mapa } from './pages/epm/Mapa';
import { Tablet } from './pages/Tablet';
import { Demo } from './pages/Demo';
import { NoEncontrado } from './components/Estado';

// nivel.html se abre desde el disco (file://), donde solo funcionan las rutas con #
const crearRouter = import.meta.env.MODE === 'standalone' ? createHashRouter : createBrowserRouter;
const router = crearRouter([
  { path: '/', element: <Portal /> },
  { path: '/hogar', element: <HogarEntrada /> },
  {
    path: '/hogar/:id', element: <HogarShell />, children: [
      { index: true, element: <Navigate to="hoy" replace /> },
      { path: 'hoy', element: <Hoy /> },
      { path: 'casa', element: <Casa /> },
      { path: 'factura', element: <Factura /> },
      { path: 'barrio', element: <Barrio /> },
      { path: 'beneficios', element: <Beneficios /> },
    ],
  },
  {
    path: '/epm', element: <EpmShell />, children: [
      { index: true, element: <Hogares /> },
      { path: 'hogar/:id', element: <Ficha /> },
      { path: 'mapa', element: <Mapa /> },
      { path: 'nino', element: <Nino /> },
      { path: 'piloto', element: <Piloto /> },
    ],
  },
  { path: '/tablet/:id', element: <Tablet /> },
  { path: '/demo', element: <Demo /> },
  { path: '*', element: <NoEncontrado /> },
]);

createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router} /></StrictMode>);
