import { useTranslation } from "react-i18next";
import { AppMark } from "@/components/AppMark";

// ─────────────────────────────────────────────────────────────────────────────
// LAYOUT · Footer
// ─────────────────────────────────────────────────────────────────────────────

/** Convierte 2026 a MMXXVI. Fuera de 1-3999 (rango de los numerales romanos
 *  clásicos) devuelve el año tal cual. */
function yearToRoman(year: number): string {
  if (year < 1 || year > 3999) return String(year);
  const map: [number, string][] = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let out = "";
  let rem = year;
  for (const [v, s] of map) {
    while (rem >= v) {
      out += s;
      rem -= v;
    }
  }
  return out;
}

/**
 * Footer al pie de cada página autenticada. Diseño tight: AppMark + nombre del
 * proyecto en display italic + año en numeral romano. Sin links, sin
 * disclaimers — el footer es ornamental, no informativo.
 *
 * Hereda el markup del antiguo `Colophon`, con el spacing vertical afinado a
 * pedido (pt-6 pb-8 → pt-5, sin pb-*) para reducir el alto de la franja.
 */
export function Footer() {
  const { t } = useTranslation();
  const year = new Date().getFullYear();

  return (
    <footer role="contentinfo" className="mt-20 border-t border-line-soft pt-5">
      <div className="flex items-center justify-center gap-3">
        <AppMark size={18} className="shrink-0 text-ink-mute" />
        <p className="m-0 inline-flex items-baseline gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          <span className="text-ink-2 font-serif text-sm font-normal tracking-normal normal-case italic">
            {t("footer.name")}
          </span>
          <span aria-hidden className="text-ink-faint">
            ·
          </span>
          <span className="tnum">{yearToRoman(year)}</span>
        </p>
      </div>
    </footer>
  );
}
