import { memo } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// HOME · DeskLamp
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Lámpara de escritorio articulada (banker's + arquitecto): brazo
 * diagonal desde la base y pantalla rotada 30° apuntando a la pila
 * de libros a su derecha. Las dos capas CSS `.desk-lamp__hotspot` y
 * `.desk-lamp__halo` (en `index.css`) simulan respectivamente la
 * mancha sobre los libros y la luz rebotada ambiental.
 *
 * Memoizada porque no recibe props — Home re-renderea por clicks en
 * radios/flows y no queremos rearmar el SVG en cada ciclo.
 */
function DeskLampInner() {
  return (
    <div className="desk-lamp" aria-hidden>
      <svg viewBox="0 0 180 240" width="150" height="200" className="desk-lamp__svg">
        <defs>
          <linearGradient id="lamp-shade" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="oklch(0.46 0.09 150)" />
            <stop offset="50%" stopColor="oklch(0.34 0.10 155)" />
            <stop offset="100%" stopColor="oklch(0.20 0.08 155)" />
          </linearGradient>
          <linearGradient id="lamp-shade-inside" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="oklch(0.92 0.10 90)" />
            <stop offset="60%" stopColor="oklch(0.68 0.12 75)" />
            <stop offset="100%" stopColor="oklch(0.40 0.08 60)" />
          </linearGradient>
          <linearGradient id="lamp-brass" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="oklch(0.82 0.10 85)" />
            <stop offset="50%" stopColor="oklch(0.64 0.12 80)" />
            <stop offset="100%" stopColor="oklch(0.44 0.08 75)" />
          </linearGradient>
          <radialGradient id="lamp-bulb" cx="0.5" cy="0.5" r="0.6">
            <stop offset="0%" stopColor="oklch(1 0 0)" stopOpacity="1" />
            <stop offset="40%" stopColor="oklch(0.96 0.10 90)" stopOpacity="0.95" />
            <stop offset="100%" stopColor="oklch(0.80 0.14 70)" stopOpacity="0" />
          </radialGradient>
        </defs>

        <ellipse cx="56" cy="228" rx="44" ry="8" fill="url(#lamp-brass)" />
        <ellipse cx="56" cy="224" rx="44" ry="7" fill="oklch(0.55 0.08 75)" opacity="0.5" />
        <ellipse cx="56" cy="223" rx="40" ry="5" fill="oklch(0.30 0.05 70)" opacity="0.25" />

        <rect x="53" y="150" width="6" height="78" fill="url(#lamp-brass)" />
        <circle cx="56" cy="150" r="7" fill="url(#lamp-brass)" />
        <circle cx="56" cy="150" r="2" fill="oklch(0.30 0.04 70)" />

        <line
          x1="56"
          y1="150"
          x2="130"
          y2="78"
          stroke="url(#lamp-brass)"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <circle cx="130" cy="78" r="7" fill="url(#lamp-brass)" />
        <circle cx="130" cy="78" r="2" fill="oklch(0.30 0.04 70)" />

        <g transform="translate(130 78) rotate(30)">
          <path
            d="M -30 -4 Q 0 -14, 30 -4 L 38 40 Q 0 30, -38 40 Z"
            fill="url(#lamp-shade)"
            stroke="oklch(0.10 0.04 150)"
            strokeWidth="1"
            strokeOpacity="0.55"
          />
          <path
            d="M -30 -4 Q 0 -12, 30 -4"
            fill="none"
            stroke="oklch(0.68 0.08 155)"
            strokeWidth="1.5"
            opacity="0.6"
          />
          <ellipse cx="0" cy="36" rx="34" ry="5" fill="url(#lamp-shade-inside)" />
          <circle cx="0" cy="38" r="7" fill="url(#lamp-bulb)" />
          <circle cx="0" cy="37" r="3" fill="oklch(1 0 0)" opacity="0.95" />
        </g>

        <line
          x1="94"
          y1="128"
          x2="94"
          y2="162"
          stroke="oklch(0.55 0.08 70)"
          strokeWidth="0.8"
          strokeDasharray="1.2 1.8"
        />
        <circle cx="94" cy="164" r="2" fill="oklch(0.70 0.12 80)" />
      </svg>
      <span className="desk-lamp__hotspot" />
      <span className="desk-lamp__halo" />
    </div>
  );
}

export const DeskLamp = memo(DeskLampInner);
