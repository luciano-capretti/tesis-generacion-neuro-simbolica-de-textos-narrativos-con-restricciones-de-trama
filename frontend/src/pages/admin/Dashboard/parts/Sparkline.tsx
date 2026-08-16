import { cn } from "@/lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · Sparkline
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Mini sparkline inline. `variant="bars"` (default) dibuja un bar chart estilo
 * Linear/Vercel; `variant="line"` dibuja una polilínea (el del ledger de KPIs
 * del admin v2). Normaliza al max de la serie. Accesible por aria-label del
 * contenedor que lo envuelve.
 */
export function Sparkline({
  data,
  tone = "warm",
  width = 72,
  height = 24,
  variant = "bars",
  className,
}: {
  data: number[];
  tone?: "warm" | "cool";
  width?: number;
  height?: number;
  variant?: "bars" | "line";
  className?: string;
}) {
  if (!data.length) return null;
  const max = Math.max(...data, 1);
  const color = tone === "cool" ? "var(--color-accent-cool)" : "var(--color-accent)";
  const pts = data.slice(-14);

  if (variant === "line") {
    const n = pts.length;
    const d = pts
      .map((p, i) => {
        const x = n > 1 ? (i / (n - 1)) * width : 0;
        const y = height - 2 - (p / max) * (height - 6);
        return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-hidden
        className={cn("shrink-0", className)}
      >
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  const gap = 2;
  const barW = Math.max(1, (width - gap * (pts.length - 1)) / pts.length);
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden
      className={cn("shrink-0", className)}
    >
      {pts.map((v, i) => {
        const h = v > 0 ? Math.max(2, (v / max) * height) : 0;
        const x = i * (barW + gap);
        const y = height - h;
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={barW}
            height={h}
            rx={0.5}
            fill={color}
            opacity={i === pts.length - 1 ? 1 : 0.55}
          />
        );
      })}
    </svg>
  );
}
