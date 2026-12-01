import { useEffect, useId, useRef, useState, type ReactElement } from 'react';

export type Animo = 'feliz' | 'atento' | 'preocupado' | 'dormido' | 'triste';

const OJOS: Record<Animo, ReactElement> = {
  feliz: <path d="M143 57 q6 -7 12 0" className="cg-line" />,
  atento: <g><circle cx="149" cy="57" r="4.6" className="cg-eye" /><circle cx="150.6" cy="55.4" r="1.5" className="cg-shine" /></g>,
  preocupado: <g><circle cx="149" cy="58" r="4.2" className="cg-eye" /><path d="M141 48 l13 4" className="cg-line" /></g>,
  dormido: <path d="M143 58 q6 5 12 0" className="cg-line" />,
  // Párpado caído y ceja que sube hacia adentro: tristeza, no enojo.
  triste: <g><circle cx="149" cy="59" r="4.2" className="cg-eye" /><path d="M144.2 58.4 A4.8 4.8 0 0 1 153.8 58.4 Z" className="cg-lid" /><path d="M144 58.4 h10" className="cg-line" /><path d="M141.5 51 q7 -0.5 12 -7" className="cg-line" /></g>,
};

// Una ola de 400 de ancho que se desplaza 100 a la izquierda y vuelve a empezar: el agua nunca se ve quieta.
const ola = (y: number, amp: number) => `M-100 ${y} q 25 ${-amp} 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 t 50 0 V260 H-100 Z`;

/**
 * Chigüi, el chigüiro del embalse. `nivel` (0 a 1) es el agua del embalse: sube cuando el hogar ahorra en punta.
 * El agua se mueve con `transform`, así que cada cambio de nivel se anima solo.
 */
export function Chigui({ animo: animoPedido = 'atento', nivel = 0.5, tam = 220, titulo }: { animo?: Animo; nivel?: number; tam?: number; titulo?: string }) {
  const n = Math.max(0, Math.min(1, nivel));
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  // Cuando el agua baja, Chigüi se pone triste un rato; con el embalse casi vacío, sigue triste.
  const antes = useRef(n);
  const [bajo, setBajo] = useState(false);
  useEffect(() => {
    const delta = n - antes.current;
    antes.current = n;
    if (delta > 0.005) { setBajo(false); return; }
    if (delta < -0.005) {
      setBajo(true);
      const t = window.setTimeout(() => setBajo(false), 2600);
      return () => window.clearTimeout(t);
    }
  }, [n]);
  const animo: Animo = bajo || n < 0.25 ? 'triste' : animoPedido;
  return (
    <svg className={`chigui is-${animo}`} viewBox="0 0 200 170" width={tam} height={tam * 0.85} role="img" aria-label={titulo ?? `Chigüi está ${animo}, embalse al ${Math.round(n * 100)} %`}>
      <defs>
        <linearGradient id={`fade-${uid}`} x1="0" x2="1" y1="0" y2="0">
          <stop className="pond-stop" offset="0" stopOpacity="0" /><stop className="pond-stop" offset="0.16" stopOpacity="1" />
          <stop className="pond-stop" offset="0.84" stopOpacity="1" /><stop className="pond-stop" offset="1" stopOpacity="0" />
        </linearGradient>
        <mask id={`mask-${uid}`}><rect x="0" y="0" width="200" height="170" fill={`url(#fade-${uid})`} /></mask>
      </defs>
      <g className="cg-body">
        <g key={animo} className="cg-pop">
          <path className="cg-fur" d="M28 132 C 20 92, 52 62, 100 60 C 128 59, 142 66, 150 82 L 152 132 Z" />
          <path className="cg-fur-dark" d="M44 76 C 60 66, 80 62, 98 62 C 80 70, 62 76, 50 86 Z" />
          <rect className="cg-fur" x="116" y="34" width="70" height="60" rx="26" transform="rotate(8 150 64)" />
          <circle className="cg-fur-dark" cx="128" cy="38" r="8.5" />
          <circle className="cg-ear-in" cx="128" cy="38.5" r="4" />
          <ellipse className="cg-snout" cx="172" cy="74" rx="16" ry="14" />
          <ellipse className="cg-nose" cx="181" cy="68" rx="5" ry="3.6" />
          <path className="cg-line" d={animo === 'triste' ? 'M172 87 q4 -4 9 -1' : 'M172 84 q4 4 9 1'} />
          {OJOS[animo]}
          {animo === 'feliz' && <ellipse className="cg-blush" cx="160" cy="76" rx="6" ry="3.5" />}
          {animo === 'preocupado' && <path className="cg-sweat" d="M118 46 q-5 8 0 11 q5 -3 0 -11 Z" />}
          {animo === 'triste' && <path className="cg-tear" d="M150 64 q-4.6 7.5 0 10 q4.6 -2.5 0 -10 Z" />}
          {animo === 'dormido' && <text className="cg-z" x="168" y="30">z z</text>}
          <path className="cg-leaf" d="M138 26 C 132 14, 140 6, 152 8 C 152 20, 146 26, 138 26 Z" />
          <path className="cg-leaf-vein" d="M139 25 L 150 10" />
        </g>
      </g>
      <g className="cg-water" mask={`url(#mask-${uid})`}>
        <g className="cg-level" style={{ ['--lvl' as string]: (1 - n).toFixed(3) }}>
          <path d={ola(92, 7)} className="cg-water-back cg-wave-slow" />
          <path d={ola(98, -7)} className="cg-water-front cg-wave" />
        </g>
      </g>
    </svg>
  );
}
