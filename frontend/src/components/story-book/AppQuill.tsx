// ─────────────────────────────────────────────────────────────────────────────
// STORY-BOOK · AppQuill
// ─────────────────────────────────────────────────────────────────────────────

type Props = { size?: number; className?: string };

/**
 * SVG de la pluma con gota de tinta (AppMark reducido).
 * Se reusa en tapa + colofón + cualquier lugar del libro.
 */
export function AppQuill({ size = 22, className }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M5 19c6-1 11-6 14-14-6 1-11 6-14 14z" />
      <path d="M5 19l3-3" />
      <path d="M3 21h8" />
      <circle cx="18" cy="6" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  );
}
