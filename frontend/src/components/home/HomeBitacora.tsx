import { useTranslation } from "react-i18next";
import { Skeleton } from "../Skeleton";
import { useMyStats } from "@/api/queries/stories";
import { useAuth } from "../../context/AuthContext";

// ─────────────────────────────────────────────────────────────────────────────
// HOME · Bitácora
// ─────────────────────────────────────────────────────────────────────────────

// Constantes editoriales para las vizs derivadas (aprox., labels "≈").
const WORDS_PER_PAGE = 250;
const NOUVELLE_WORDS = 60_000;
// Modos del proyecto en orden; la inicial del nombre rotula cada mini-barra.
const MODE_IDS = ["0", "1", "2", "3", "4"] as const;

/** Polyline del sparkline; si toda la serie es 0 no dibuja nada. */
function Sparkline({ counts }: { counts: number[] }) {
  const peak = Math.max(...counts, 0);
  if (peak === 0 || counts.length < 2) return null;
  const n = counts.length;
  const pt = (v: number, i: number) => [(i / (n - 1)) * 200, 26 - (v / peak) * 22] as const;
  const poly = counts.map((v, i) => pt(v, i).join(",")).join(" ");
  const [lx, ly] = pt(counts[n - 1], n - 1);
  return (
    <svg viewBox="0 0 200 30" preserveAspectRatio="none" className="h-7.5 w-full" aria-hidden>
      <polyline points={poly} fill="none" stroke="var(--accent)" strokeWidth="2" />
      <circle cx={lx} cy={ly} r="3" fill="var(--accent)" />
    </svg>
  );
}

/**
 * "Tu taller" (§02) — bitácora editorial del Home. Solo se renderiza si el
 * usuario ya generó al menos un cuento; un usuario nuevo no la ve.
 */
export function HomeBitacora() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { data: stats, isLoading: loading, isError } = useMyStats({ enabled: Boolean(user) });

  if (isError || (!loading && (!stats || stats.totals.generations === 0))) {
    return null;
  }

  const numFmt = new Intl.NumberFormat(i18n.language);
  const dateLabel = new Intl.DateTimeFormat(i18n.language, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date());

  const modeName = (id: string) =>
    t(`req.modeNames.${id}`, { defaultValue: id }).split("·")[0].trim();

  return (
    <section
      aria-labelledby="home-bitacora-heading"
      className="relative mt-10 border-t-2 border-ink pt-6 before:absolute before:inset-x-0 before:top-1 before:h-px before:bg-ink"
    >
      <div className="mb-6 flex items-baseline justify-between">
        <p className="flex items-baseline gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          <b className="font-display text-base leading-none font-normal text-accent-ink italic">
            §02
          </b>
          {t("home.bitacora.folio")}
        </p>
        <span className="font-mono text-xxs tracking-caps text-ink-faint uppercase">
          {t("home.bitacora.logbook")} · {dateLabel}
        </span>
      </div>

      <h2
        id="home-bitacora-heading"
        className="mb-6 font-display text-2xl leading-tight font-normal tracking-tight text-ink italic"
      >
        {t("home.bitacora.title")}
      </h2>

      {loading || !stats ? (
        <div className="grid gap-6 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex flex-col gap-3">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-9 w-24" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        </div>
      ) : (
        <BitacoraGrid
          stats={stats}
          numFmt={numFmt}
          modeName={modeName}
          storiesFoot={t("home.bitacora.storiesFoot", { n: stats.sparkline.length })}
          deltaLabel={(n: number) => t("home.bitacora.delta", { n })}
          labels={{
            stories: t("home.bitacora.kpiStories"),
            words: t("home.bitacora.kpiWords"),
            topMode: t("home.bitacora.kpiTopMode"),
          }}
          wordsFoot={(pages: number, pct: number) => ({
            pages: t("home.bitacora.wordsPages", { n: pages }),
            nouvelle: t("home.bitacora.wordsNouvelle", { pct }),
          })}
          modeFoot={(runs: number, modes: number) =>
            t("home.bitacora.modeFoot", { runs, modes })
          }
        />
      )}
    </section>
  );
}

type Stats = NonNullable<ReturnType<typeof useMyStats>["data"]>;

function Column({
  label,
  children,
  value,
  foot,
  last,
}: {
  label: string;
  value: React.ReactNode;
  children: React.ReactNode;
  foot: React.ReactNode;
  last?: boolean;
}) {
  return (
    <div
      className={
        last
          ? "flex flex-col"
          : "flex flex-col sm:mr-6 sm:border-r sm:border-line sm:pr-6"
      }
    >
      <p className="mb-3 font-mono text-xxs tracking-caps text-ink-mute uppercase">{label}</p>
      <b className="font-display text-3xl leading-none font-normal whitespace-nowrap text-ink">
        {value}
      </b>
      <div className="mt-2 flex h-8 items-end">{children}</div>
      <div className="mt-1.5 flex flex-wrap justify-between gap-x-2 gap-y-0.5 font-mono text-xxs tracking-wider text-ink-faint uppercase">
        {foot}
      </div>
    </div>
  );
}

function BitacoraGrid({
  stats,
  numFmt,
  modeName,
  storiesFoot,
  deltaLabel,
  labels,
  wordsFoot,
  modeFoot,
}: {
  stats: Stats;
  numFmt: Intl.NumberFormat;
  modeName: (id: string) => string;
  storiesFoot: string;
  deltaLabel: (n: number) => string;
  labels: { stories: string; words: string; topMode: string };
  wordsFoot: (pages: number, pct: number) => { pages: string; nouvelle: string };
  modeFoot: (runs: number, modes: number) => string;
}) {
  const words = stats.totals.words;
  const pages = Math.round(words / WORDS_PER_PAGE);
  const pct = Math.min(100, Math.round((words / NOUVELLE_WORDS) * 100));
  const wf = wordsFoot(pages, pct);

  const counts = new Map(stats.mode_breakdown.map((m) => [m.mode_id, m.count]));
  const peakMode = Math.max(...stats.mode_breakdown.map((m) => m.count), 1);
  const topModeName = stats.top_mode ? modeName(stats.top_mode) : null;

  return (
    <div className="grid grid-cols-1 gap-8 sm:grid-cols-[1.2fr_1fr_1fr] sm:gap-0">
      {/* cuentos */}
      <Column
        label={labels.stories}
        value={
          <>
            {numFmt.format(stats.totals.generations)}
            {stats.weekly_count > 0 ? (
              <span className="ml-2 font-mono text-xxs text-success">
                ↗ {deltaLabel(stats.weekly_count)}
              </span>
            ) : null}
          </>
        }
        foot={<span>{storiesFoot}</span>}
      >
        <Sparkline counts={stats.sparkline.map((p) => p.count)} />
      </Column>

      {/* palabras */}
      <Column
        label={labels.words}
        value={numFmt.format(words)}
        foot={
          <>
            <span>{wf.pages}</span>
            <b className="font-medium whitespace-nowrap text-accent-ink">{wf.nouvelle}</b>
          </>
        }
      >
        <div className="relative h-1.5 w-full self-center overflow-hidden rounded-xs bg-line">
          <span
            className="absolute inset-y-0 left-0 rounded-xs bg-accent"
            style={{ width: `${pct}%` }}
          />
        </div>
      </Column>

      {/* modo más usado */}
      <Column
        last
        label={labels.topMode}
        value={
          <>
            {topModeName ?? "—"}
            {topModeName && stats.top_mode_count > 0 ? (
              <span className="ml-1.5 font-sans text-sm text-ink-mute">· {stats.top_mode_count}</span>
            ) : null}
          </>
        }
        foot={<span>{modeFoot(stats.totals.generations, stats.mode_breakdown.length)}</span>}
      >
        <div className="flex h-full w-full items-end gap-1.5" aria-hidden>
          {MODE_IDS.map((id) => {
            const c = counts.get(id) ?? 0;
            const hi = id === stats.top_mode;
            const h = c === 0 ? 3 : Math.max(4, Math.round((c / peakMode) * 20));
            return (
              <div key={id} className="flex flex-1 flex-col items-stretch justify-end gap-1">
                <span
                  className={`block rounded-[1.5px] ${hi ? "bg-accent" : "bg-line-strong"}`}
                  style={{ height: `${h}px` }}
                />
                <span
                  className={`text-center font-mono text-[8px] tracking-wider ${hi ? "text-accent-ink" : "text-ink-faint"}`}
                >
                  {modeName(id).charAt(0)}
                </span>
              </div>
            );
          })}
        </div>
      </Column>
    </div>
  );
}
