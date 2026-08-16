import type { HTMLAttributes, Ref } from "react";
import { renderStoryWithMarks } from "@/components/misGeneraciones/StoryMarksPreview";
import { cn } from "@/lib/cn";
import type { StoryMark } from "@/types/story-marks";

// ─────────────────────────────────────────────────────────────────────────────
// STORY · StoryReader
// ─────────────────────────────────────────────────────────────────────────────

// Visor de cuento en modo "read" (texto con drop-cap + marks renderizadas).
// Es solo la capa visual: la pagina pasa el ref para que su hook
// `useTextSelection` enganche el listener de seleccion.
//
// Los modos "editor" (textarea) y "book" (StoryBook con pageflip) viven en
// la pagina, no aca — el shape de cada pagina los compone distinto.
//
// Extiende HTMLAttributes para no allowlistear manualmente cada aria-* / id /
// data-* que un consumer pueda querer pasar al <article>.
export interface StoryReaderProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  story: string;
  marks: StoryMark[];
  ref?: Ref<HTMLElement>;
}

export function StoryReader({ story, marks, ref, className, ...rest }: StoryReaderProps) {
  return (
    <article
      ref={ref}
      className={cn(
        "drop-cap w-full font-serif text-lg leading-relaxed text-pretty whitespace-pre-wrap text-ink select-text",
        className,
      )}
      {...rest}
    >
      {renderStoryWithMarks(story, marks)}
    </article>
  );
}
