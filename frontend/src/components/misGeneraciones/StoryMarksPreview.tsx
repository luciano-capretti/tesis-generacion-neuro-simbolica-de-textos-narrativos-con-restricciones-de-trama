import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import type { StoryMark } from "@/types/story-marks";

// ─────────────────────────────────────────────────────────────────────────────
// MIS GENERACIONES · StoryMarksPreview
// ─────────────────────────────────────────────────────────────────────────────

// Usamos el mismo token `--mark-bg` que aplica el book mode (ver
// `.storybook-leaf__body mark` en index.css): amarillo translúcido que se
// adapta a light/dark. Sin underline decorativo — el fondo alcanza.
const PREVIEW_MARK_BASE = "rounded-xs px-0.5 bg-[var(--mark-bg)] text-[color:inherit]";

// PR 6 cleanup: MarkPreviewTooltip es helper interno; el archivo exporta
// `renderStoryWithMarks` (función, no componente) que lo usa. PR 6 mueve el helper
// a su propio archivo cuando reorganiza components/story/.
// eslint-disable-next-line react-refresh/only-export-components
function MarkPreviewTooltip({ note, children }: { note?: string; children: React.ReactNode }) {
  const { t } = useTranslation();
  const trimmed = (note ?? "").trim();
  if (!trimmed) {
    return <mark className={PREVIEW_MARK_BASE}>{children}</mark>;
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <mark
          className={`${PREVIEW_MARK_BASE} cursor-help transition duration-150 hover:[filter:brightness(0.96)]`}
        >
          {children}
        </mark>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        align="center"
        sideOffset={10}
        className="z-[200] max-w-[min(320px,calc(100vw-1.5rem))] rounded-md border border-line bg-card px-3.5 py-3 text-left text-ink shadow-[0_2px_8px_oklch(0_0_0_/0.06),0_18px_44px_oklch(0.22_0.02_75_/0.12)]"
      >
        <p className="m-0 mb-1.5 font-mono text-xxs font-medium tracking-caps text-ink-mute uppercase">
          {t("myGen.previewMarkNoteEyebrow")}
        </p>
        <p className="m-0 max-h-[min(40vh,280px)] overflow-y-auto font-serif text-sm leading-relaxed break-words whitespace-pre-wrap text-ink-soft">
          {trimmed}
        </p>
      </TooltipContent>
    </Tooltip>
  );
}

export function renderStoryWithMarks(text: string, marks: StoryMark[]): ReactNode[] {
  const sorted = [...marks].sort((a, b) => a.start - b.start || a.end - b.end);
  const parts: ReactNode[] = [];
  let pos = 0;
  let i = 0;
  for (const m of sorted) {
    if (m.end <= m.start) continue;
    if (m.start > text.length) continue;
    const s = Math.min(m.start, text.length);
    const e = Math.min(m.end, text.length);
    if (s > pos) parts.push(<span key={`t-${i++}`}>{text.slice(pos, s)}</span>);
    parts.push(
      <MarkPreviewTooltip key={m.id} note={m.note}>
        {text.slice(s, e)}
      </MarkPreviewTooltip>,
    );
    pos = Math.max(pos, e);
  }
  if (pos < text.length) parts.push(<span key={`t-${i++}`}>{text.slice(pos)}</span>);
  return parts.length ? parts : [<span key="empty">{text}</span>];
}
