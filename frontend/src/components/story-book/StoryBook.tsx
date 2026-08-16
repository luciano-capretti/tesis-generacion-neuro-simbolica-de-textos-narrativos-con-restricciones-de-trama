import {
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import HTMLFlipBook from "react-pageflip";
import type { StoryMark } from "@/types/story-marks";
import { cn } from "../../lib/cn";
import { BookCover } from "./BookCover";
import { BookLeaf } from "./BookLeaf";
import { BookFinPage } from "./BookFinPage";
import { BookBackCover, type BackCoverEvaluation } from "./BookBackCover";
import { BookToolbar } from "./BookToolbar";
import { splitIntoPages } from "./splitIntoPages";

// ─────────────────────────────────────────────────────────────────────────────
// STORY-BOOK · StoryBook
// ─────────────────────────────────────────────────────────────────────────────

export type BookMetadata = {
  modeLabel?: string;
  modelHint?: string;
  serial?: string;
};

type StoryBookProps = {
  title: string;
  author?: string;
  body: string;
  marks?: StoryMark[];
  metadata?: BookMetadata;
  evaluation?: BackCoverEvaluation;
  className?: string;
};

type PageFlipInstance = { flipNext?: () => void; flipPrev?: () => void };
type PageFlipRef = { pageFlip?: () => PageFlipInstance };

/** Posición del libro sobre el escritorio (estados del prototipo 11-Libro). */
type BookPos = "cover" | "spread" | "back";

const PAGE_W = 720;
const PAGE_H = 1000;

export function StoryBook({
  title,
  author,
  body,
  marks,
  metadata,
  evaluation,
  className,
}: StoryBookProps) {
  const pages = useMemo(() => splitIntoPages(body), [body]);
  const wordCount = useMemo(() => body.trim().split(/\s+/).filter(Boolean).length, [body]);
  // Tapa + hojas + blank de paridad (si N par) + "fin" + contratapa.
  const bookTotal = pages.length + 3 + (pages.length % 2 === 0 ? 1 : 0);
  const allPages = useMemo<ReactNode[]>(() => {
    const out: ReactNode[] = [
      <BookCover key="cover" title={title} author={author} metadata={metadata} />,
      ...pages.map((slice, i) => (
        <BookLeaf
          key={`leaf-${i}`}
          slice={slice}
          pageIndex={i}
          bookTotal={bookTotal}
          // La hoja i es la página i+1 del flipbook (tapa = 0): par → izquierda.
          side={i % 2 === 0 ? "L" : "R"}
          showRibbon={i === 1}
          marks={marks}
        />
      )),
    ];
    // Con showCover la lib arma spreads [0],[1,2],…: la última página cae
    // sola SOLO si el total es par. El blank garantiza eso y de paso empuja
    // "fin" a página derecha cuando las hojas son pares.
    if (pages.length % 2 === 0) out.push(<BlankLeaf key="blank-filler" />);
    out.push(<BookFinPage key="fin" />);
    out.push(
      <BookBackCover
        key="back-cover"
        totalPages={pages.length}
        wordCount={wordCount}
        metadata={metadata}
        evaluation={evaluation}
      />,
    );
    return out;
  }, [pages, bookTotal, title, author, marks, wordCount, metadata, evaluation]);
  const total = allPages.length;
  const lastIndex = total - 1;

  const flipBookRef = useRef<PageFlipRef | null>(null);
  // La lib ignora flipNext/flipPrev mientras anima; sin este guard el update
  // optimista de `current` quedaría desfasado al spamear los botones.
  const flippingRef = useRef(false);
  const [current, setCurrent] = useState(0);

  // `onFlip` dispara recién cuando el spread asienta; para que el libro se
  // DESLICE en sincronía con el giro (fix "hoja despegada" del handoff),
  // `current` se adelanta optimísticamente al click y onFlip reconcilia.
  const flipPrev = useCallback(() => {
    if (flippingRef.current) return;
    setCurrent((c) => Math.max(c - 2, 0));
    flipBookRef.current?.pageFlip?.()?.flipPrev?.();
  }, []);
  const flipNext = useCallback(() => {
    if (flippingRef.current) return;
    setCurrent((c) => (c === 0 ? 1 : Math.min(c + 2, lastIndex)));
    flipBookRef.current?.pageFlip?.()?.flipNext?.();
  }, [lastIndex]);

  // Flechas ← → para hojear, solo con foco en el body o el escenario: el
  // Meter de la rúbrica del aside usa flechas y no hay que robarle el evento.
  const stageRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const target = e.target as HTMLElement | null;
      const inScope =
        target === document.body || (target != null && stageRef.current?.contains(target));
      if (!inScope) return;
      e.preventDefault();
      if (e.key === "ArrowLeft") flipPrev();
      else flipNext();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [flipPrev, flipNext]);

  const pos: BookPos = current <= 0 ? "cover" : current >= lastIndex ? "back" : "spread";
  const pageLabel =
    pos === "cover"
      ? "1"
      : pos === "back"
        ? String(total)
        : `${current + 1}–${Math.min(current + 2, total)}`;

  return (
    <div
      ref={stageRef}
      className={cn(
        "storybook-stage relative flex h-full w-full items-center justify-center",
        "text-ink",
        className,
      )}
    >
      <BookToolbar
        pageLabel={pageLabel}
        total={total}
        pos={pos}
        onPrev={flipPrev}
        onNext={flipNext}
      />
      <div className="storybook-bookwrap" data-pos={pos}>
        <div className="storybook-book">
          {/* @ts-expect-error — la lib no tipa bien children/handlers */}
          <HTMLFlipBook
            ref={flipBookRef}
            width={PAGE_W}
            height={PAGE_H}
            size="stretch"
            minWidth={360}
            maxWidth={900}
            minHeight={520}
            maxHeight={1260}
            maxShadowOpacity={0.78}
            showCover
            drawShadow
            flippingTime={650}
            usePortrait={false}
            mobileScrollSupport
            startPage={0}
            // Mouse events OFF: el gesto drag queda libre para seleccionar
            // texto (marcar / regenerar). El flip va por botones ‹ › o
            // flechas del teclado.
            useMouseEvents={false}
            className="html-flipbook"
            onFlip={(e: { data: number }) => setCurrent(e.data)}
            onChangeState={(e: { data: string }) => {
              flippingRef.current = e.data === "flipping" || e.data === "user_fold";
            }}
          >
            {allPages}
          </HTMLFlipBook>
        </div>
      </div>
    </div>
  );
}

// forwardRef obligatorio: react-pageflip registra cada página via ref; sin
// él la página se cae silenciosamente de la colección y el total queda impar.
const BlankLeaf = forwardRef<HTMLDivElement>(function BlankLeaf(_props, ref) {
  return (
    <div
      ref={ref}
      data-side="L"
      className="storybook-leaf relative h-full w-full overflow-hidden"
    />
  );
});
