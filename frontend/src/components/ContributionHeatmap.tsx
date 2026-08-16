import { useMemo, useRef, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import CalendarHeatmap from "react-calendar-heatmap";
import "react-calendar-heatmap/dist/styles.css";
import { Eyebrow } from "@/components/primitives";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · ContributionHeatmap
// ─────────────────────────────────────────────────────────────────────────────

export type ContributionHeatmapProps = {
  /** Buckets sparse del backend — solo dias con count > 0. */
  data: { date: string; count: number }[];
};

type TooltipState = {
  x: number;
  y: number;
  label: string;
  count: number;
};

/**
 * Heatmap de contribuciones estilo GitHub: 7 filas (dias de la semana)
 * × ~53 columnas (semanas del ultimo año). Cada celda colorea segun la
 * cantidad de generaciones en ese dia.
 *
 * Tooltip propio en hover (no el `<title>` nativo del browser que es
 * lento y no se estiliza). Wireado con `onMouseOver` / `onMouseLeave`
 * de la libreria; lo posicionamos relativo al wrapper para no pelearse
 * con scroll de la pagina.
 *
 * Usa `react-calendar-heatmap` (~10KB gz). La paleta la engancho a los
 * tokens del DS via clases `.color-empty`, `.color-scale-{1..4}` en
 * index.css. Asi se adapta light/dark sin tocar el componente.
 */
export function ContributionHeatmap({ data }: ContributionHeatmapProps) {
  const { t, i18n } = useTranslation();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const total = useMemo(() => data.reduce((acc, d) => acc + d.count, 0), [data]);
  const maxBucket = useMemo(() => data.reduce((acc, d) => Math.max(acc, d.count), 0), [data]);

  // Ventana visible: ultimo año hasta hoy (rolling window igual a GitHub).
  const today = new Date();
  const start = new Date(today);
  start.setFullYear(today.getFullYear() - 1);

  // Formateador con el locale activo para el tooltip ('lunes 22 de abril').
  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [i18n.language],
  );

  function handleCellMouseOver(
    event: MouseEvent<SVGRectElement>,
    value: { date?: string; count?: number } | undefined,
  ) {
    const wrap = wrapRef.current;
    if (!wrap || !value) return;
    const wrapBox = wrap.getBoundingClientRect();
    const cellBox = event.currentTarget.getBoundingClientRect();
    const date = value.date ? new Date(value.date) : null;
    const label = date && !isNaN(date.getTime()) ? dateFmt.format(date) : (value.date ?? "—");
    setTooltip({
      x: cellBox.left + cellBox.width / 2 - wrapBox.left,
      y: cellBox.top - wrapBox.top - 8,
      label,
      count: value.count ?? 0,
    });
  }

  function handleCellMouseLeave() {
    setTooltip(null);
  }

  if (total === 0) {
    return (
      <div className="flex flex-col gap-2">
        <Eyebrow tracking="tight" className="text-ink-mute">
          {t("admin.heatmap.title")}
        </Eyebrow>
        <p className="text-xs text-ink-mute italic">
          {t("admin.heatmap.empty")}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <Eyebrow tracking="tight" className="text-ink-mute">
          {t("admin.heatmap.title")}
        </Eyebrow>
        <p className="font-mono text-xs text-ink-mute">
          {t("admin.heatmap.totals", {
            total,
            peak: maxBucket,
          })}
        </p>
      </div>
      <div ref={wrapRef} className="user-heatmap relative">
        <CalendarHeatmap
          startDate={start}
          endDate={today}
          values={data}
          showWeekdayLabels
          gutterSize={2}
          classForValue={(value) => {
            if (!value || !value.count) return "color-empty";
            // Cuatro escalones de intensidad relativos al pico.
            const ratio = value.count / Math.max(1, maxBucket);
            if (ratio > 0.75) return "color-scale-4";
            if (ratio > 0.5) return "color-scale-3";
            if (ratio > 0.25) return "color-scale-2";
            return "color-scale-1";
          }}
          onMouseOver={handleCellMouseOver}
          onMouseLeave={handleCellMouseLeave}
        />
        {tooltip ? (
          <div
            className="user-heatmap__tooltip"
            style={{ left: tooltip.x, top: tooltip.y }}
            role="tooltip"
          >
            <p className="user-heatmap__tooltip-count">
              <strong>{tooltip.count}</strong>{" "}
              {tooltip.count === 1
                ? t("admin.heatmap.story")
                : t("admin.heatmap.stories")}
            </p>
            <p className="user-heatmap__tooltip-date">{tooltip.label}</p>
          </div>
        ) : null}
      </div>
      <div className="flex items-center justify-end gap-2 font-mono text-xs text-ink-mute">
        <span>{t("admin.heatmap.less")}</span>
        <span className="user-heatmap__legend-cell color-empty" />
        <span className="user-heatmap__legend-cell color-scale-1" />
        <span className="user-heatmap__legend-cell color-scale-2" />
        <span className="user-heatmap__legend-cell color-scale-3" />
        <span className="user-heatmap__legend-cell color-scale-4" />
        <span>{t("admin.heatmap.more")}</span>
      </div>
    </div>
  );
}
