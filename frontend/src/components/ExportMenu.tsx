import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { cn } from "../lib/cn";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · ExportMenu
// ─────────────────────────────────────────────────────────────────────────────

export type ExportMenuProps = {
  onExportMarkdown: () => void;
  /** Si no se pasa, el item "PDF" no se muestra (ej. en flujos sin generación persistida). */
  onExportPdf?: () => void;
  /** Texto custom del trigger (default: t('export.trigger')). */
  label?: string;
  className?: string;
};

/**
 * Menú de exportación sobre shadcn/ui DropdownMenu (Radix). Preserva
 * el look del chip en el trigger y los items con eyebrow `MD` / `PDF`
 * + descripción secundaria del design system.
 */
export function ExportMenu({ onExportMarkdown, onExportPdf, label, className }: ExportMenuProps) {
  const { t } = useTranslation();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("export.menuAria")}
        className={cn(
          "text-ink-2 inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-medium tracking-tight transition-colors duration-150 hover:border-ink hover:bg-bg-sunk hover:text-ink focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:outline-none",
          "data-[state=open]:border-ink data-[state=open]:bg-bg-sunk data-[state=open]:text-ink",
          className,
        )}
      >
        <span aria-hidden className="text-ink-mute">
          ↓
        </span>
        {label ?? t("export.trigger")}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        collisionPadding={12}
        className="w-[min(18rem,calc(100vw-1.5rem))] border-line bg-surface p-1 shadow-popover"
      >
        <DropdownMenuItem
          onSelect={onExportMarkdown}
          className="flex items-start gap-3 px-3 py-2.5 text-sm text-ink focus:bg-bg-sunk"
        >
          <span aria-hidden className="mt-0.5 font-mono text-xs tracking-wide text-accent-ink">
            MD
          </span>
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">{t("export.markdown")}</span>
            <span className="text-xs text-ink-mute">{t("export.markdownHint")}</span>
          </span>
        </DropdownMenuItem>
        {onExportPdf ? <DropdownMenuSeparator className="bg-line-soft" /> : null}
        {onExportPdf ? (
          <DropdownMenuItem
            onSelect={onExportPdf}
            className="flex items-start gap-3 px-3 py-2.5 text-sm text-ink focus:bg-bg-sunk"
          >
            <span
              aria-hidden
              className="mt-0.5 font-mono text-xs tracking-wide text-accent-ink"
            >
              PDF
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">{t("export.pdf")}</span>
              <span className="text-xs text-ink-mute">{t("export.pdfHint")}</span>
            </span>
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
