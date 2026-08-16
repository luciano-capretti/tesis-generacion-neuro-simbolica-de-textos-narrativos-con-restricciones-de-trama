/** Fecha/hora de corrida para listados (puro, sin React). */

// ─────────────────────────────────────────────────────────────────────────────
// LIB · formato de fechas
// ─────────────────────────────────────────────────────────────────────────────

export function formatGenerationRunDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "long",
      timeStyle: "short",
    }).format(d);
  } catch {
    return iso;
  }
}

/** Texto relativo breve; null si hace más de ~7 días o no aplica. */
export function relativeRunHint(iso: string | null | undefined, locale: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  const now = Date.now();
  if (Number.isNaN(d.getTime())) return null;
  const diffSec = Math.round((d.getTime() - now) / 1000);
  const absDays = Math.abs(Math.round(diffSec / 86400));
  if (absDays >= 7) return null;
  try {
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
    if (absDays >= 1) {
      const days = Math.round(diffSec / 86400);
      return rtf.format(days, "day");
    }
    const hours = Math.round(diffSec / 3600);
    if (Math.abs(hours) >= 1) return rtf.format(hours, "hour");
    const mins = Math.round(diffSec / 60);
    return rtf.format(mins, "minute");
  } catch {
    return null;
  }
}
