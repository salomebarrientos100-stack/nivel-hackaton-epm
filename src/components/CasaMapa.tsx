import type { Hogar } from '../data';

export type Cuarto = 'cocina' | 'sala' | 'bano' | 'alcobas' | 'techo';
export const CUARTOS: Record<Cuarto, { nombre: string; senal: keyof Hogar['senales'] }> = {
  cocina: { nombre: 'Cocina', senal: 'permanente' },
  sala: { nombre: 'Sala', senal: 'noche' },
  bano: { nombre: 'Baño', senal: 'picos' },
  alcobas: { nombre: 'Alcobas', senal: 'resto' },
  techo: { nombre: 'Techo solar', senal: 'solar' },
};

const NOCHE = [18, 19, 20, 21, 22];

/**
 * Reparte el kWh de una hora típica entre cuartos, con las mismas señales de la curva:
 * cocina = consumo permanente (nevera), baño = cargas fuertes de esa hora, sala = lo que sobra de 6 a 11 p. m.,
 * alcobas = lo que sobra el resto del día. Es una estimación, no un medidor por aparato.
 */
export function cargaCuarto(h: Hogar, hr: number): Record<Cuarto, number> {
  const total = h.perfil[hr];
  const cocina = Math.min(total, h.base);
  const bano = Math.min(Math.max(0, total - cocina), h.picos24?.[hr] ?? 0);
  const resto = Math.max(0, total - cocina - bano);
  const noche = NOCHE.includes(hr);
  return { cocina, bano, sala: noche ? resto : resto * 0.25, alcobas: noche ? 0 : resto * 0.75, techo: h.solar ? h.inyeccion[hr] : 0 };
}

const esNoche = (hr: number) => hr < 6 || hr >= 18;

/** La casa en corte: dos pisos y un techo. Cada cuarto se enciende con lo que consume a la hora elegida. */
export function CasaMapa({ h, hr, sel, onSel, solarPosible }: { h: Hogar; hr: number; sel: Cuarto | null; onSel: (c: Cuarto) => void; solarPosible?: boolean }) {
  const c = cargaCuarto(h, hr);
  let max = 0.05;
  for (let i = 0; i < 24; i++) { const x = cargaCuarto(h, i); max = Math.max(max, x.cocina, x.bano, x.sala, x.alcobas); }
  const t = (k: Cuarto) => Math.sqrt(Math.min(1, c[k] / max));
  const on = (k: Cuarto) => c[k] > 0.012;
  const noche = esNoche(hr);
  // sol o luna sobre un arco: de 6 a 18 el sol, el resto la luna
  const f = noche ? ((hr + 6) % 24) / 12 : (hr - 6) / 12;
  const sx = 34 + f * 332, sy = 70 - Math.sin(Math.PI * f) * 46;
  const kwhTxt = (v: number) => `${v.toFixed(2).replace('.', ',')} kWh`;

  const hit = (k: Cuarto, x: number, y: number, w: number, hh: number) => (
    <rect className="room-hit" x={x} y={y} width={w} height={hh} rx="4" tabIndex={0} role="button" aria-pressed={sel === k}
      aria-label={`${CUARTOS[k].nombre}: ${kwhTxt(c[k])} a esta hora`}
      onClick={() => onSel(k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSel(k); } }} />
  );
  const rotulo = (k: Cuarto, x: number, y: number, w: number) => (
    <g className="room-tag" transform={`translate(${x} ${y})`}>
      <rect width={w} height="17" rx="8.5" />
      <text x="7" y="12.5"><tspan className="room-tag-n">{CUARTOS[k].nombre}</tspan> {kwhTxt(c[k])}</text>
    </g>
  );
  const cuarto = (k: Cuarto, x: number, y: number, w: number, hh: number) => (
    <rect className={`room-fill${sel === k ? ' is-sel' : ''}`} x={x} y={y} width={w} height={hh} rx="4" style={{ ['--t' as string]: t(k).toFixed(3) }} />
  );

  return (
    <svg className={`casa${noche ? ' is-night' : ''}`} viewBox="0 0 400 360" role="group" aria-label={`Tu casa a esta hora: ${kwhTxt(h.perfil[hr])} en total`}>
      <rect className="casa-sky" x="0" y="0" width="400" height="360" rx="18" />
      <g className="casa-sun" style={{ transform: `translate(${sx}px, ${sy}px)` }}>
        {noche ? <path className="moon" d="M0 -13 a13 13 0 1 0 11 19 a10 10 0 1 1 -11 -19 Z" /> : <circle className="sun" r="13" />}
      </g>
      <rect className="casa-ground" x="0" y="330" width="400" height="30" />

      {/* techo */}
      <path className="casa-roof" d="M36 162 L200 78 L364 162 Z" />
      {(h.solar || solarPosible) && (
        <g transform="translate(200 78) rotate(27.1)" className={h.solar ? 'panel-row' : 'panel-row is-ghost'} style={{ ['--t' as string]: h.solar ? Math.min(1, c.techo / Math.max(0.01, ...h.inyeccion)).toFixed(3) : '0' }}>
          {[22, 66, 110].map((x) => <rect key={x} className="panel" x={x} y="-9" width="40" height="8" rx="1.5" />)}
          <rect className="room-hit" x="18" y="-16" width="136" height="18" tabIndex={0} role="button" aria-pressed={sel === 'techo'}
            aria-label={h.solar ? `Techo solar: entrega ${kwhTxt(c.techo)} a esta hora` : 'Techo: aquí cabrían paneles'}
            onClick={() => onSel('techo')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSel('techo'); } }} />
        </g>
      )}

      {/* muros y pisos */}
      <rect className="casa-wall" x="50" y="160" width="300" height="170" />
      {cuarto('alcobas', 58, 168, 170, 66)}
      {cuarto('bano', 234, 168, 108, 66)}
      {cuarto('cocina', 58, 244, 118, 80)}
      {cuarto('sala', 182, 244, 160, 80)}
      <path className="casa-slab" d="M50 239 H350" />

      {/* aparatos: se encienden cuando su cuarto consume */}
      <g className={`ap${on('alcobas') ? ' is-on' : ''}`}>
        <rect className="ap-fill" x="70" y="212" width="78" height="16" rx="3" />
        <rect className="ap-soft" x="74" y="206" width="20" height="8" rx="3" />
        <path className="ap-line" d="M168 228 V196 M160 196 h16 l-4 -10 h-8 Z" />
        <circle className="ap-glow" cx="168" cy="192" r="9" />
        <g className="fan"><path className="ap-line" d="M206 176 v6" /><path className="ap-fill fan-blades" d="M206 182 l-14 3 l14 1 l14 -1 Z" /></g>
      </g>
      <g className={`ap${on('bano') ? ' is-on' : ''}`}>
        <path className="ap-line" d="M326 230 V178 H300 v8" />
        <rect className="ap-fill" x="292" y="186" width="16" height="6" rx="2" />
        <g className="drops"><path className="ap-water" d="M294 198 v8 M300 200 v10 M306 198 v8 M297 214 v6 M303 216 v6" /></g>
        <rect className="ap-fill" x="268" y="226" width="62" height="6" rx="2" />
        <rect className="ap-box" x="246" y="186" width="14" height="22" rx="2" />
        <circle className="ap-led" cx="253" cy="193" r="2" />
      </g>
      <g className="ap is-on">
        <rect className="ap-fill" x="66" y="262" width="28" height="58" rx="3" />
        <path className="ap-line" d="M66 282 h28 M88 268 v8 M88 288 v10" />
        <circle className="ap-led" cx="72" cy="270" r="2" />
      </g>
      <g className="ap">
        <rect className="ap-fill" x="104" y="292" width="58" height="28" rx="2" />
        <path className="ap-line" d="M112 292 v-3 h14 v3 M138 292 v-3 h14 v3" />
      </g>
      <g className={`ap${on('sala') ? ' is-on' : ''}`}>
        <rect className="ap-fill" x="196" y="262" width="54" height="32" rx="3" />
        <rect className="ap-screen" x="200" y="266" width="46" height="24" rx="2" />
        <path className="ap-line" d="M223 294 v8 M212 302 h22" />
        <path className="ap-fill" d="M262 300 h64 a6 6 0 0 1 6 6 v14 h-76 v-14 a6 6 0 0 1 6 -6 Z" />
        <rect className="ap-soft" x="268" y="292" width="52" height="12" rx="5" />
        <path className="ap-line" d="M338 320 V280 M330 280 h16 l-4 -10 h-8 Z" />
        <circle className="ap-glow" cx="338" cy="276" r="9" />
      </g>

      {/* rótulos e hit areas encima */}
      {rotulo('alcobas', 62, 172, 104)}
      {rotulo('bano', 238, 172, 96)}
      {rotulo('cocina', 62, 248, 104)}
      {rotulo('sala', 186, 248, 92)}
      {hit('alcobas', 58, 168, 170, 66)}
      {hit('bano', 234, 168, 108, 66)}
      {hit('cocina', 58, 244, 118, 80)}
      {hit('sala', 182, 244, 160, 80)}
    </svg>
  );
}
