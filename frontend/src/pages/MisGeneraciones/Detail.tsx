import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { TooltipProvider } from "../../components/ui/tooltip";
import { Eyebrow } from "@/components/primitives";
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  ExportMenu,
  SegmentedToggle,
  Skeleton,
  SkeletonText,
  UnsavedChangesModal,
} from "../../components";
import { Input, Textarea } from "@/components/primitives";
import { type MarkBubbleState } from "@/components/story";
import { Button } from "@/components/ui/button";
import { Meter } from "@/components/ui/meter";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { diffWords } from "diff";
import { Heart, Info, RefreshCw } from "lucide-react";
import { cn } from "../../lib/cn";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { NOTE_COLORS } from "@/lib/constants/note-colors";
import { storyToMarkdown, buildExportFilename, downloadTextFile } from "../../lib/exportStory";
// StoryBook se carga on-demand: solo entra al bundle si el usuario
// cambia a la vista "Libro". react-pageflip pesa ~50 KB gz.
const StoryBook = lazy(() =>
  import("../../components/story-book").then((m) => ({ default: m.StoryBook })),
);
import { useAuth } from "../../context/AuthContext";
import { ApiError } from "@/api/client";
import { saveLastStoryRequest } from "@/lib/storyRequestStorage";
import type { StoryBodyAux, StoryMarkColor } from "@/types/story-marks";
import { postHumanEvaluation } from "@/api/mutations/evaluator";
import { patchLlmSuggestion, patchMyDocument, postRefineSpan } from "@/api/mutations/stories";
import type { DocumentRevisionItem, DocumentRevisionPair } from "@/types/api";
import { useDocumentRevision, useDocumentRevisions, useMyGeneration } from "@/api/queries/stories";
import { useToggleFavorite } from "@/hooks/useToggleFavorite";
import {
  dequeue as dequeueSave,
  enqueue as enqueueSave,
  flush as flushSaveQueue,
  isNetworkish,
  list as listSaveQueue,
  setupAutoFlush as setupSaveQueueAutoFlush,
  subscribe as subscribeSaveQueue,
} from "../../lib/saveQueue";
import { GENERATION_UI_POST_SUCCESS_HOLD_MS } from "../../lib/generationUiTiming";
import { HistoryTimeline } from "../../components/misGeneraciones/HistoryTimeline";
import { RevisionDiff } from "../../components/misGeneraciones/RevisionDiff";
import {
  extractInlineTitleFromDraft,
  previewPlainFromDraft,
  recomposeStoryWithTitleLine,
  remapMarksAfterLeadChange,
  shiftMarksForPreview,
} from "../../lib/storyDisplay";
import { renderStoryWithMarks } from "../../components/misGeneraciones/StoryMarksPreview";
import {
  CRITERIA_KEYS,
  buildAuxJson,
  buildScoresJson,
  diffAuxVsBaseline,
  editorJsonFromPlain,
  localOffsetIn,
  normalizeAux,
  requestPayloadFromStored,
  shiftMarksAfterReplace,
  type DraftSnapshot,
  type RefineState,
  type StoryView,
  type UnsavedIntent,
} from "./Detail.helpers";

// ─────────────────────────────────────────────────────────────────────────────
// MIS GENERACIONES · Detail
// ─────────────────────────────────────────────────────────────────────────────

// Color de cada swatch en la lista plana de subrayados. Se mapea inline para no
// reusar las reglas `.note-card__swatch` de index.css (compartidas con /evaluacion).
const SWATCH_BG: Record<StoryMarkColor, string> = {
  yellow: "oklch(0.93 0.1 95)",
  mint: "oklch(0.9 0.07 165)",
  rose: "oklch(0.91 0.07 25)",
  lavender: "oklch(0.9 0.06 295)",
  peach: "oklch(0.91 0.08 60)",
};

// Versión saturada para la barra del subrayado (el pastel del swatch casi no se
// ve sobre la superficie). Visible en light y dark.
const SWATCH_BAR: Record<StoryMarkColor, string> = {
  yellow: "oklch(0.8 0.15 90)",
  mint: "oklch(0.72 0.12 165)",
  rose: "oklch(0.68 0.16 20)",
  lavender: "oklch(0.62 0.14 290)",
  peach: "oklch(0.74 0.15 55)",
};

// Botón de acción cuadrado (no alargado) del header del detalle — info, favorito,
// regenerar, exportar comparten este look (cf. `.a-icon` del prototipo).
const ICON_BTN =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-line bg-surface !px-0 text-ink-mute transition-colors hover:border-ink-mute hover:text-ink focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none [&_svg]:size-4";

export default function MisGeneracionesDetail() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  // El router garantiza :generationId en este path; el fallback "" se queda
  // por defensa y se chequea una sola vez al final de los hooks.
  const { generationId = "" } = useParams<{ generationId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const rawV = searchParams.get("v");
  const storyView: StoryView = useMemo(() => {
    if (rawV === "preview") return "preview";
    // `book-view` y `book-edit` mapean a `book` para backcompat con deep-links.
    if (rawV === "book" || rawV === "book-view" || rawV === "book-edit") return "book";
    if (rawV === "history") return "history";
    return "edit";
  }, [rawV]);
  const setStoryView = useCallback(
    (next: StoryView) => {
      setSearchParams(
        (prev) => {
          const n = new URLSearchParams(prev);
          if (next === "edit") n.delete("v");
          else n.set("v", next);
          return n;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );
  const isMobile = useIsMobile();
  // Modo libro requiere ancho de pantalla; en mobile lo escondemos del
  // toggle y forzamos `preview` si el viewport baja del breakpoint lg.
  useEffect(() => {
    if (isMobile && storyView === "book") setStoryView("preview");
  }, [isMobile, storyView, setStoryView]);

  const toggleFavorite = useToggleFavorite();
  const detailQ = useMyGeneration(generationId);
  const detail = detailQ.data ?? null;
  const detailLoading = detailQ.isPending;
  const detailError = detailQ.error
    ? detailQ.error instanceof ApiError
      ? detailQ.error.detail
      : t("common.errorGeneric")
    : null;

  const [draftText, setDraftText] = useState("");
  const [titleDraft, setTitleDraft] = useState("");
  const [aux, setAux] = useState<StoryBodyAux>({ marks: [], notes: "" });
  const [saveState, setSaveState] = useState<"idle" | "saving">("idle");
  const [pendingSavesCount, setPendingSavesCount] = useState(0);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== "undefined" && navigator.onLine === false,
  );
  const storyInputRef = useRef<HTMLTextAreaElement>(null);
  const annotationsAsideRef = useRef<HTMLElement>(null);
  const previewArticleRef = useRef<HTMLElement | null>(null);
  const refineStateRef = useRef<RefineState>(null);
  const refineAcceptedSuggestionRef = useRef<string | null>(null);

  const [selectionBubble, setSelectionBubble] = useState<MarkBubbleState | null>(null);
  // Pestaña activa del panel derecho (pantalla 10). Al seleccionar texto salta a
  // "regenerar"; arranca en "subrayados".
  const [panelTab, setPanelTab] = useState<"regenerar" | "notas" | "subrayados">("subrayados");
  const regenTablistRef = useRef<HTMLDivElement>(null);
  const lastSelKeyRef = useRef<string | null>(null);
  const refinePreviewRef = useRef<HTMLDivElement>(null);
  // Revisions list y revision-pair fetcheados por TanStack Query con
  // enabled gates (solo activos en storyView=history y con doc cargado).
  // Filtramos los meaningful (rev 0 o con cambios de cuerpo) en el page.
  const documentId = detail?.document_id;
  const revisionsQueryEnabled = storyView === "history" && Boolean(documentId);
  const revisionsQuery = useDocumentRevisions(documentId ?? "", {
    enabled: revisionsQueryEnabled,
  });
  const revisions: DocumentRevisionItem[] = useMemo(() => {
    const items = revisionsQuery.data?.items ?? [];
    return items.filter((r) => r.revision === 0 || r.words_added > 0 || r.words_removed > 0);
  }, [revisionsQuery.data]);
  const revisionsLoading = revisionsQueryEnabled && revisionsQuery.isPending;
  const [selectedRevId, setSelectedRevId] = useState<string | null>(null);
  const revPairQuery = useDocumentRevision(documentId ?? "", selectedRevId ?? "", {
    enabled: Boolean(documentId) && Boolean(selectedRevId),
  });
  const revPair: DocumentRevisionPair | null = revPairQuery.data ?? null;
  const revPairLoading = Boolean(documentId && selectedRevId) && revPairQuery.isPending;
  const [bubbleRefineError, setBubbleRefineError] = useState<string | null>(null);

  const [refineState, setRefineState] = useState<RefineState>(null);
  refineStateRef.current = refineState;
  /** Diff word-level entre lo que se va y lo nuevo, computado con
   *  jsdiff. Se recomputa cuando cambia el texto propuesto (mientras
   *  el usuario edita) o el original. */
  const diffParts = useMemo(() => {
    if (!refineState || refineState.mode !== "preview") return null;
    return diffWords(refineState.removed, refineState.proposed);
  }, [refineState]);
  // Conteo de palabras que salen/entran, para el meta y el resumen del diff.
  const refineWordStats = useMemo(() => {
    const countWords = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);
    const out = (diffParts ?? [])
      .filter((p) => p.removed)
      .reduce((n, p) => n + countWords(p.value), 0);
    const inn = (diffParts ?? [])
      .filter((p) => p.added)
      .reduce((n, p) => n + countWords(p.value), 0);
    return { out, in: inn };
  }, [diffParts]);
  // Contexto previo al tramo, sin la línea `**Título: …**` cruda (el resto del
  // cuento sí va como texto plano).
  const refineContextBefore = useMemo(() => {
    if (!refineState || refineState.mode !== "preview") return "";
    return previewPlainFromDraft(draftText.slice(0, refineState.start), titleDraft).body;
  }, [refineState, draftText, titleDraft]);
  const [refineBusy, setRefineBusy] = useState(false);
  /** Tras un refine OK: la burbuja sigue abierta un instante para que la barra llegue al 100% antes de ir al preview. */
  const [refineClosing, setRefineClosing] = useState(false);
  const [refineProgress, setRefineProgress] = useState(0);
  const refineCloseTimerRef = useRef<number | null>(null);
  const refinePendingPreviewRef = useRef<NonNullable<RefineState> | null>(null);

  const [scores, setScores] = useState<Record<string, number>>(() =>
    Object.fromEntries(CRITERIA_KEYS.map((k) => [k, 8])),
  );
  const [evalSaveState, setEvalSaveState] = useState<"idle" | "saving">("idle");

  const [baseline, setBaseline] = useState<DraftSnapshot | null>(null);
  const [hasSavedDraftOnce, setHasSavedDraftOnce] = useState(false);
  const [unsavedIntent, setUnsavedIntent] = useState<UnsavedIntent>(null);

  const isDirty = useMemo(() => {
    if (!baseline) return false;
    return (
      draftText !== baseline.draftText ||
      titleDraft.trim() !== baseline.titleDraft ||
      buildAuxJson(aux) !== baseline.auxJson ||
      buildScoresJson(scores) !== baseline.scoresJson
    );
  }, [baseline, draftText, titleDraft, aux, scores]);

  /** Sin documento no se puede guardar borrador; solo descartar o guardar evaluación si aplica. */
  const saveLeaveDisabled = useMemo(() => {
    if (!baseline) return true;
    const draftDirty =
      draftText !== baseline.draftText ||
      titleDraft.trim() !== baseline.titleDraft ||
      buildAuxJson(aux) !== baseline.auxJson;
    return Boolean(draftDirty && !detail?.document_id);
  }, [baseline, draftText, titleDraft, aux, detail?.document_id]);

  const previewStory = useMemo(() => {
    const { body, removed } = previewPlainFromDraft(draftText, titleDraft);
    return { body, marks: shiftMarksForPreview(aux.marks, removed, body.length) };
  }, [draftText, titleDraft, aux.marks]);

  /** Si el usuario edita la línea `**Título: …**` en el cuerpo, reflejarlo en el campo de arriba. */
  useEffect(() => {
    const ex = extractInlineTitleFromDraft(draftText);
    if (ex === null) return;
    setTitleDraft((td) => (td !== ex ? ex : td));
  }, [draftText]);

  /* Auto-flush de la cola persistente: intenta al montar y cada vez que el
     navegador vuelve online. También espeja el tamaño de la cola en el estado
     para mostrar el indicador en el modal de "cambios sin guardar". */
  useEffect(() => {
    const refreshCount = () => {
      void listSaveQueue().then((items) => setPendingSavesCount(items.length));
    };
    const dispose = setupSaveQueueAutoFlush((docId, body) => patchMyDocument(docId, body));
    const unsub = subscribeSaveQueue(refreshCount);
    refreshCount();
    const onOnline = () => {
      setIsOffline(false);
      refreshCount();
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      dispose();
      unsub();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const navigationBlocker = useBlocker(isDirty || pendingSavesCount > 0);
  const unsavedModalOpen = navigationBlocker.state === "blocked" || unsavedIntent != null;

  /* F5/cierre de pestaña dispara el prompt NATIVO del navegador (no se puede reemplazar con
     un modal propio). El modal custom cubre navegación interna vía `useBlocker`. */
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isDirty]);

  // Hidratacion al recibir el detail: lead reckoning, remap de marks,
  // scores desde la ultima evaluacion humana, y reset del save state.
  // Guard contra wipe de edits: si TQ refetchea con la misma reference
  // (structuralSharing default), no rehidrata; y si hay edits sin guardar,
  // tampoco — preserva el draft del usuario hasta que decida descartar.
  const hydratedFromRef = useRef<typeof detailQ.data>(undefined);
  useEffect(() => {
    const d = detailQ.data;
    if (!d) return;
    if (hydratedFromRef.current === d) return;
    if (isDirty && hydratedFromRef.current !== undefined) return;
    hydratedFromRef.current = d;
    const docTitle = (d.document_title ?? "").trim();
    const initialRaw = d.body_plain ?? d.story_text ?? "";
    const { removed: lead0 } = previewPlainFromDraft(initialRaw, docTitle);
    const normalized = recomposeStoryWithTitleLine(
      previewPlainFromDraft(initialRaw, docTitle).body,
      docTitle,
    );
    const { removed: lead1 } = previewPlainFromDraft(normalized, docTitle);
    setDraftText(normalized);
    setTitleDraft(docTitle);
    const auxNorm = normalizeAux(d.body_aux_json);
    const marksLoaded = remapMarksAfterLeadChange(auxNorm.marks, lead0, lead1);
    setAux({ ...auxNorm, marks: marksLoaded });
    const defaults = Object.fromEntries(CRITERIA_KEYS.map((k) => [k, 8])) as Record<string, number>;
    const persisted = d.last_human_evaluation?.scores;
    const initialScores: Record<string, number> = { ...defaults };
    if (persisted) {
      for (const k of CRITERIA_KEYS) {
        const v = persisted[k];
        if (typeof v === "number" && Number.isFinite(v)) initialScores[k] = v;
      }
    }
    setScores(initialScores);
    setBaseline({
      draftText: normalized,
      titleDraft: docTitle,
      auxJson: buildAuxJson({ marks: marksLoaded, notes: auxNorm.notes ?? "" }),
      scoresJson: buildScoresJson(initialScores),
    });
    setHasSavedDraftOnce(false);
    setSaveState("idle");
    setEvalSaveState("idle");
  }, [detailQ.data, isDirty]);

  useEffect(() => {
    if (detailQ.error instanceof ApiError && detailQ.error.status === 401) {
      navigate("/login", { state: { from: `/mis-generaciones/${generationId}` } });
    }
  }, [detailQ.error, navigate, generationId]);

  const evalAvg = useMemo(() => {
    const vals = CRITERIA_KEYS.map((k) => scores[k] ?? 0);
    return vals.reduce((a, b) => a + b, 0) / (vals.length || 1);
  }, [scores]);

  const bookMetadata = useMemo(
    () => ({
      modeLabel: detail?.mode_id ? `Modo ${detail.mode_id}` : undefined,
      modelHint: detail?.model ?? undefined,
      serial: detail?.run_id?.slice(0, 6),
    }),
    [detail?.mode_id, detail?.model, detail?.run_id],
  );

  /** Memoizado: sin esto, el `allPages` del StoryBook se invalidaría en
   *  cada render del padre y rebuildearía todo el árbol de páginas. */
  const bookEvaluation = useMemo(
    () => ({
      criteria: CRITERIA_KEYS.map((k) => ({
        key: k,
        label: t(`eval.criteria.${k}`),
        score: scores[k] ?? 0,
      })),
      max: 10,
      avg: evalAvg,
      evaluatedAt: detail?.last_human_evaluation?.saved_at ?? null,
      evaluator: user?.display_name ?? undefined,
    }),
    [scores, evalAvg, detail?.last_human_evaluation?.saved_at, user?.display_name, t],
  );

  const metaRows = useMemo(() => {
    if (!detail) return [];
    const rows: { labelKey: string; v: string }[] = [];
    rows.push({ labelKey: "runId", v: detail.run_id });
    if (detail.mode_id) rows.push({ labelKey: "modo", v: detail.mode_id });
    if (detail.model) rows.push({ labelKey: "modelo", v: detail.model });
    if (detail.created_at) rows.push({ labelKey: "fecha", v: detail.created_at });
    const req: Record<string, unknown> = detail.request_json ?? {};
    const aois = req.interleaving_aois;
    if (Array.isArray(aois) && aois.length) rows.push({ labelKey: "aois", v: aois.join(" · ") });
    const ils = req.interleaving_strategy;
    if (typeof ils === "string" && ils) rows.push({ labelKey: "interleaving", v: ils });
    return rows;
  }, [detail]);

  /** Metadatos técnicos para el panel (la corrida se muestra aparte, fija). */
  const metaPanelRows = useMemo(() => {
    if (!detail) return [];
    return metaRows.filter((m) => m.labelKey !== "runId");
  }, [detail, metaRows]);

  function confirmSelectionBubble() {
    if (!selectionBubble) return;
    const id = crypto.randomUUID();
    const note = selectionBubble.note.trim();
    setAux((prev) => ({
      ...prev,
      marks: [
        ...(prev.marks ?? []),
        {
          id,
          start: selectionBubble.start,
          end: selectionBubble.end,
          kind: "highlight",
          ...(note ? { note } : {}),
        },
      ],
    }));
    setSelectionBubble(null);
  }

  async function submitRefineFromBubble() {
    if (!selectionBubble || selectionBubble.panel !== "refine" || !generationId) return;
    const instr = selectionBubble.refineInstructions.trim();
    if (!instr) return;
    const { start, end } = selectionBubble;
    const full = draftText;
    if (end > full.length || start < 0 || start >= end) {
      setBubbleRefineError(t("myGen.refineRangeError"));
      return;
    }
    setRefineBusy(true);
    setBubbleRefineError(null);
    try {
      const { replacement, suggestion_id } = await postRefineSpan(generationId, {
        full_text: full,
        start,
        end,
        instructions: instr,
      });
      const removed = full.slice(start, end);
      const previewPayload: NonNullable<RefineState> = {
        mode: "preview",
        start,
        end,
        removed,
        proposed: replacement,
        instructions: instr,
        suggestionId: suggestion_id,
      };
      refinePendingPreviewRef.current = previewPayload;
      setRefineBusy(false);
      setRefineClosing(true);
      if (refineCloseTimerRef.current != null) {
        window.clearTimeout(refineCloseTimerRef.current);
      }
      refineCloseTimerRef.current = window.setTimeout(() => {
        refineCloseTimerRef.current = null;
        refinePendingPreviewRef.current = null;
        setSelectionBubble(null);
        // Si el usuario estaba leyendo en Vista/Libro, lo llevamos a
        // Edición: es donde puede aceptar o ajustar la propuesta.
        setStoryView("edit");
        setRefineState(previewPayload);
        setRefineClosing(false);
      }, GENERATION_UI_POST_SUCCESS_HOLD_MS);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        navigate("/login", { state: { from: `/mis-generaciones/${generationId}` } });
        return;
      }
      setBubbleRefineError(e instanceof ApiError ? e.detail : String(e));
    } finally {
      setRefineBusy(false);
    }
  }

  /** Sincroniza la burbuja con la selección del textarea (ratón o teclado). */
  useEffect(() => {
    if (storyView !== "edit" || refineState) return;
    const onSelectionChange = () => {
      const ta = storyInputRef.current;
      if (!ta || document.activeElement !== ta) return;
      const a = ta.selectionStart;
      const b = ta.selectionEnd;
      if (a === b || b <= a) {
        // Selección colapsada: NO limpiamos. Al clickear el textarea de
        // instrucciones del panel, el editor colapsa su selección y dispara
        // selectionchange mientras sigue siendo activeElement un instante —
        // limpiar acá cerraba el panel de regenerar. El fragmento queda fijo
        // hasta "Quitar selección", Esc o una selección nueva.
        return;
      }
      const rect = ta.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + Math.min(72, rect.height * 0.12);
      setSelectionBubble((prev) => {
        if (prev && prev.start === a && prev.end === b) return prev;
        return { start: a, end: b, x, y, note: "", panel: "refine" as const, refineInstructions: "" };
      });
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
  }, [storyView, refineState]);

  /** Book mode: al soltar el mouse, mapea la selección de texto a
   *  offsets absolutos en el draft y abre la burbuja. El `<p>` guarda
   *  su offset absoluto en `data-paragraph-offset`, así no hace falta
   *  buscar con `indexOf` (que fallaría con párrafos repetidos). */
  useEffect(() => {
    if (storyView !== "book" || refineState) return;
    const onMouseUp = (e: MouseEvent) => {
      if (annotationsAsideRef.current?.contains(e.target as Node | null)) return;
      // Defer un tick para que la selección termine de asentarse.
      window.setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
        const range = sel.getRangeAt(0);
        const startP = (range.startContainer as Node).parentElement?.closest<HTMLElement>(
          ".storybook-leaf__p",
        );
        const endP = (range.endContainer as Node).parentElement?.closest<HTMLElement>(
          ".storybook-leaf__p",
        );
        if (!startP || startP !== endP) return;
        const baseOffset = Number(startP.dataset.paragraphOffset ?? "NaN");
        if (!Number.isFinite(baseOffset)) return;
        const localStart = localOffsetIn(startP, range.startContainer, range.startOffset);
        const localEnd = localOffsetIn(startP, range.endContainer, range.endOffset);
        const absStart = baseOffset + localStart;
        const absEnd = baseOffset + localEnd;
        if (absEnd <= absStart) return;
        const rect = range.getBoundingClientRect();
        setSelectionBubble((prev) =>
          prev && prev.start === absStart && prev.end === absEnd
            ? prev
            : {
                start: absStart,
                end: absEnd,
                x: rect.left + rect.width / 2,
                y: rect.top - 8,
                note: "",
                panel: "refine" as const,
                refineInstructions: "",
              },
        );
      }, 0);
    };
    document.addEventListener("mouseup", onMouseUp);
    return () => document.removeEventListener("mouseup", onMouseUp);
  }, [storyView, refineState]);

  /** Preview mode: el cuento se renderiza como un solo article con
   *  renderStoryWithMarks. Para subrayar texto y abrir la burbuja
   *  necesitamos calcular offsets absolutos via Range.toString() (no
   *  hay paragraphs con data-paragraph-offset acá). Mismo patron que
   *  /evaluacion. */
  useEffect(() => {
    if (storyView !== "preview" || refineState) return;
    const onMouseUp = (e: MouseEvent) => {
      if (annotationsAsideRef.current?.contains(e.target as Node | null)) return;
      window.setTimeout(() => {
        const article = previewArticleRef.current;
        if (!article) return;
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
        const range = sel.getRangeAt(0);
        if (!article.contains(range.startContainer) || !article.contains(range.endContainer)) {
          return;
        }
        const startRange = document.createRange();
        startRange.selectNodeContents(article);
        startRange.setEnd(range.startContainer, range.startOffset);
        const start = startRange.toString().length;
        const endRange = document.createRange();
        endRange.selectNodeContents(article);
        endRange.setEnd(range.endContainer, range.endOffset);
        const end = endRange.toString().length;
        if (end <= start) return;
        const rect = range.getBoundingClientRect();
        setSelectionBubble((prev) =>
          prev && prev.start === start && prev.end === end
            ? prev
            : {
                start,
                end,
                x: rect.left + rect.width / 2,
                y: rect.top - 8,
                note: "",
                panel: "refine" as const,
                refineInstructions: "",
              },
        );
      }, 0);
    };
    document.addEventListener("mouseup", onMouseUp);
    return () => document.removeEventListener("mouseup", onMouseUp);
  }, [storyView, refineState]);

  // Cuando llega la propuesta del modelo, traer el diff a la vista: aparece en
  // la columna de lectura (no en el panel donde se apretó Generar), así que sin
  // esto el usuario podía no verlo y creer que "no regeneró nada".
  useEffect(() => {
    if (refineState?.mode === "preview") {
      refinePreviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [refineState?.mode]);

  // Progreso fake del botón Generar: mientras el modelo trabaja (refineBusy) la
  // barra crece desacelerando hacia 90%; al cerrar tras un OK (refineClosing)
  // salta a 100%; en idle/error vuelve a 0. Nunca llega solo a 100 para no
  // "mentir" que terminó antes de tiempo.
  useEffect(() => {
    if (refineBusy) {
      setRefineProgress((p) => (p > 8 ? p : 8));
      const id = window.setInterval(() => {
        setRefineProgress((p) => (p >= 90 ? p : p + Math.max(0.6, (90 - p) * 0.1)));
      }, 140);
      return () => window.clearInterval(id);
    }
    if (refineClosing) {
      setRefineProgress(100);
      return;
    }
    setRefineProgress(0);
  }, [refineBusy, refineClosing]);

  // Al aparecer una selección, abrir la pestaña Regenerar del panel (pantalla 10)
  // y traerla a la vista (el scorecard la empuja bajo el fold). Sólo scrollea
  // ante una selección nueva (start/end distintos), no al tipear instrucciones.
  useEffect(() => {
    if (!selectionBubble) {
      lastSelKeyRef.current = null;
      return;
    }
    setPanelTab("regenerar");
    const key = `${selectionBubble.start}-${selectionBubble.end}`;
    if (lastSelKeyRef.current !== key) {
      lastSelKeyRef.current = key;
      regenTablistRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [selectionBubble]);

  // Revisions + revPair: migrados a useDocumentRevisions + useDocumentRevision
  // (TanStack Query) arriba. Aca solo queda el side-effect de "auto-seleccionar
  // la rev mas reciente cuando llegan las revisions".
  useEffect(() => {
    if (revisions.length === 0) return;
    setSelectedRevId((prev) => prev ?? revisions[revisions.length - 1].id);
  }, [revisions]);

  useEffect(() => {
    if (!selectionBubble) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (storyInputRef.current?.contains(t)) return;
      if (annotationsAsideRef.current?.contains(t)) return;
      if (previewArticleRef.current?.contains(t)) return;
      setSelectionBubble(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setBubbleRefineError(null);
      setSelectionBubble((b) => {
        if (!b) return null;
        if (b.panel === "refine") return { ...b, panel: "mark", refineInstructions: "" };
        return null;
      });
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [selectionBubble]);

  /**
   * Si el usuario cierra la burbuja o sale del panel refine durante el cierre post-éxito,
   * cancelar el timer y aplicar igual el preview (el modelo ya respondió).
   */
  useEffect(() => {
    if (!refineClosing) return;
    if (selectionBubble?.panel === "refine") return;
    const pending = refinePendingPreviewRef.current;
    if (refineCloseTimerRef.current != null) {
      window.clearTimeout(refineCloseTimerRef.current);
      refineCloseTimerRef.current = null;
    }
    if (!pending) {
      setRefineClosing(false);
      return;
    }
    refinePendingPreviewRef.current = null;
    setRefineClosing(false);
    // Mismo razonamiento que arriba: el preview del refine se revisa en Edición.
    setStoryView("edit");
    setRefineState(pending);
  }, [selectionBubble, refineClosing, setStoryView]);

  useEffect(() => {
    return () => {
      if (refineCloseTimerRef.current != null) {
        window.clearTimeout(refineCloseTimerRef.current);
        refineCloseTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!refineState) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || refineBusy) return;
      const sid = refineStateRef.current?.suggestionId;
      if (refineStateRef.current?.mode === "preview" && sid) {
        void patchLlmSuggestion(sid, { status: "rejected" }).catch(() => {});
      }
      setRefineState(null);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [refineState, refineBusy]);

  function updateMarkNote(id: string, note: string) {
    setAux((prev) => ({
      ...prev,
      marks: (prev.marks ?? []).map((m) => (m.id === id ? { ...m, note } : m)),
    }));
  }

  function removeMark(id: string) {
    setAux((prev) => ({
      ...prev,
      marks: (prev.marks ?? []).filter((m) => m.id !== id),
    }));
  }

  function updateMarkColor(id: string, color: StoryMarkColor) {
    setAux((prev) => ({
      ...prev,
      marks: (prev.marks ?? []).map((m) =>
        m.id === id ? { ...m, color: color === "yellow" ? undefined : color } : m,
      ),
    }));
  }

  const applyRefinePreview = useCallback(async () => {
    const rs = refineStateRef.current;
    if (!rs || rs.mode !== "preview") return;
    const { start, end, proposed, suggestionId } = rs;
    try {
      await patchLlmSuggestion(suggestionId, { status: "accepted" });
      refineAcceptedSuggestionRef.current = suggestionId;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        navigate("/login", { state: { from: `/mis-generaciones/${generationId}` } });
        return;
      }
      return;
    }
    setDraftText((dt) => dt.slice(0, start) + proposed + dt.slice(end));
    setAux((prev) => ({
      ...prev,
      marks: shiftMarksAfterReplace(prev.marks ?? [], start, end, proposed.length),
    }));
    setRefineState(null);
  }, [navigate, generationId]);

  /** Atajo tipo IDE: aceptar cambio con Ctrl/Cmd + Enter en vista previa. */
  useEffect(() => {
    if (!refineState || refineState.mode !== "preview") return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void applyRefinePreview();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [refineState, applyRefinePreview]);

  useEffect(() => {
    if (!selectionBubble) setBubbleRefineError(null);
  }, [selectionBubble]);

  useEffect(() => {
    if (storyView === "edit") return;
    const r = refineStateRef.current;
    if (r?.mode === "preview" && r.suggestionId) {
      void patchLlmSuggestion(r.suggestionId, { status: "rejected" }).catch(() => {});
    }
    setSelectionBubble(null);
    setRefineState(null);
  }, [storyView]);

  async function handleSave(): Promise<boolean> {
    if (!detail?.document_id) {
      toast.error(t("myGen.noDocument"));
      return false;
    }
    /* Snapshot de lo que cambió ANTES del save (luego del save, baseline queda en sync). */
    const changes = diffAuxVsBaseline(baseline?.auxJson ?? null, aux);
    const bodyOrTitleChanged =
      (baseline?.draftText ?? "") !== draftText ||
      (baseline?.titleDraft ?? "") !== titleDraft.trim();

    const patchBody = {
      body_plain: draftText,
      body_editor_json: editorJsonFromPlain(draftText),
      body_aux_json: { marks: aux.marks ?? [], notes: aux.notes ?? "" },
      title: titleDraft.trim() || null,
    };
    const docId = detail.document_id;

    setSaveState("saving");
    /* Encolamos ANTES de intentar el PATCH: si el usuario cierra la pestaña
       durante el request, el cambio queda persistido para retry. La cola
       coalesce por documentId, así que múltiples saves rápidos no acumulan. */
    await enqueueSave(docId, patchBody);
    try {
      const saveRes = await patchMyDocument(docId, patchBody);
      await dequeueSave(docId);
      const pendingSug = refineAcceptedSuggestionRef.current;
      if (pendingSug && saveRes.revision_id) {
        try {
          await patchLlmSuggestion(pendingSug, {
            status: "accepted",
            resolved_revision_id: saveRes.revision_id,
          });
        } catch {
          /* best-effort link to revision */
        }
      }
      refineAcceptedSuggestionRef.current = null;
      setBaseline({
        draftText,
        titleDraft: titleDraft.trim(),
        auxJson: buildAuxJson(aux),
        scoresJson: buildScoresJson(scores),
      });
      setHasSavedDraftOnce(true);
      /* Toasts personalizados por categoría. Si cambió más de una
         categoría a la vez (multi-cambio), colapsamos a un único
         toast genérico para no spamear 2-4 sonner stacks superpuestos. */
      const specifics: string[] = [];
      if (changes.notesChanged) specifics.push(t("myGen.savedOkNotes"));
      if (changes.marksWithNoteChanged) specifics.push(t("myGen.savedOkMarksWithNote"));
      if (changes.marksWithoutNoteChanged) specifics.push(t("myGen.savedOkMarksWithoutNote"));
      if (specifics.length === 0) {
        if (bodyOrTitleChanged) toast.success(t("myGen.savedOk"));
      } else if (specifics.length === 1 && !bodyOrTitleChanged) {
        toast.success(specifics[0]);
      } else {
        toast.success(t("myGen.savedOk"));
      }
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        navigate("/login", { state: { from: `/mis-generaciones/${generationId}` } });
        return false;
      }
      if (isNetworkish(e)) {
        /* Persistencia optimista: dejamos el ítem en la cola y avanzamos el
           baseline como si el save hubiera pasado. Se reintenta al volver
           online o en el próximo save. */
        setBaseline({
          draftText,
          titleDraft: titleDraft.trim(),
          auxJson: buildAuxJson(aux),
          scoresJson: buildScoresJson(scores),
        });
        setHasSavedDraftOnce(true);
        toast.success(t("myGen.savedOffline"));
        return true;
      }
      /* Error de validación / rechazo del server: no podemos reintentar
         automáticamente con el mismo body. Sacamos de la cola para que no
         quede zombi. */
      await dequeueSave(docId);
      toast.error(e instanceof ApiError ? e.detail : t("myGen.saveError"));
      return false;
    } finally {
      setSaveState("idle");
      /* La UI refleja el tamaño de la cola sin esperar al subscribe. */
      void listSaveQueue().then((items) => setPendingSavesCount(items.length));
      /* Oportunista: si quedó algo pendiente (p. ej. item viejo de otro doc),
         intentamos flushearlo ahora que sabemos que la red respondió. */
      void flushSaveQueue((id, body) => patchMyDocument(id, body));
    }
  }

  async function handleSaveHumanEvaluation(): Promise<boolean> {
    if (!detail) return false;
    setEvalSaveState("saving");
    try {
      await postHumanEvaluation({
        run_id: (detail.response_json?.run_id as string | undefined) ?? detail.run_id ?? null,
        mode: detail.mode_id ?? null,
        model: detail.model ?? null,
        evaluator_flow: false,
        story_source: "requerimiento",
        scores: { ...scores },
      });
      toast.success(t("eval.savedOk"));
      setBaseline((b) =>
        b
          ? {
              ...b,
              scoresJson: buildScoresJson(scores),
            }
          : b,
      );
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        navigate("/login", { state: { from: `/mis-generaciones/${generationId}` } });
        return false;
      }
      toast.error(
        e instanceof ApiError ? e.detail : e instanceof Error ? e.message : t("eval.saveError"),
      );
      return false;
    } finally {
      setEvalSaveState("idle");
    }
  }

  function revertDraftToBaseline() {
    if (!baseline) return;
    setDraftText(baseline.draftText);
    setTitleDraft(baseline.titleDraft);
    try {
      const parsed = JSON.parse(baseline.scoresJson) as Record<string, unknown>;
      setScores((prev) => {
        const next = { ...prev };
        for (const k of CRITERIA_KEYS) {
          const v = parsed[k];
          if (typeof v === "number") next[k] = v;
        }
        return next;
      });
    } catch {
      /* ignore */
    }
    try {
      setAux(normalizeAux(JSON.parse(baseline.auxJson)));
    } catch {
      setAux({ marks: [], notes: "" });
    }
  }

  function executeRegenerate() {
    if (!detail) return;
    try {
      saveLastStoryRequest(requestPayloadFromStored(detail.request_json ?? {}), "requerimiento");
    } catch {
      /* ignore */
    }
    navigate("/requerimiento", { state: { restoreFromEval: true } });
  }

  function goRegenerate() {
    if (isDirty) {
      if (hasSavedDraftOnce) {
        setSelectionBubble(null);
        setBubbleRefineError(null);
        setRefineState(null);
      }
      setUnsavedIntent({ kind: "regenerate" });
      return;
    }
    executeRegenerate();
  }

  function handleUnsavedKeepEditing() {
    if (navigationBlocker.state === "blocked") {
      navigationBlocker.reset?.();
    }
    if (unsavedIntent?.kind === "regenerate" && hasSavedDraftOnce) {
      setSelectionBubble(null);
      setBubbleRefineError(null);
      setRefineState(null);
    }
    setUnsavedIntent(null);
  }

  function handleUnsavedDiscard() {
    const wasRegenerate = unsavedIntent?.kind === "regenerate";
    const blockedNav = navigationBlocker.state === "blocked";
    setUnsavedIntent(null);
    revertDraftToBaseline();
    if (blockedNav) {
      navigationBlocker.proceed?.();
      return;
    }
    if (wasRegenerate) {
      executeRegenerate();
    }
  }

  async function handleUnsavedSaveAndLeave() {
    const wasRegenerate = unsavedIntent?.kind === "regenerate";
    const blockedNav = navigationBlocker.state === "blocked";
    if (!blockedNav && !wasRegenerate) return;
    if (detail?.document_id) {
      const okDraft = await handleSave();
      if (!okDraft) return;
    }
    if (detail) {
      const okEval = await handleSaveHumanEvaluation();
      if (!okEval) return;
    }
    setUnsavedIntent(null);
    if (blockedNav) {
      navigationBlocker.proceed?.();
    } else if (wasRegenerate) {
      executeRegenerate();
    }
  }

  if (!user) return null;
  if (!generationId) return null;

  if (detailLoading) {
    return (
      <div className="py-8" aria-busy="true" aria-label={t("common.loading")}>
        <div className="mb-6 flex flex-col gap-3 border-b border-line pb-5">
          <Skeleton height={14} width="20%" />
          <Skeleton height={34} width="70%" />
          <Skeleton height={14} width="45%" />
        </div>
        <div className="mb-6 flex flex-wrap gap-2">
          <Skeleton height={32} width={110} pill />
          <Skeleton height={32} width={140} pill />
          <Skeleton height={32} width={120} pill />
        </div>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex flex-col gap-4">
            <SkeletonText lines={6} lineHeight={14} gap={10} />
            <SkeletonText lines={4} lineHeight={14} gap={10} />
            <SkeletonText lines={5} lineHeight={14} gap={10} />
          </div>
          <aside className="hidden flex-col gap-3 lg:flex">
            <Skeleton height={18} width="50%" />
            <Skeleton height={80} />
            <Skeleton height={18} width="60%" />
            <Skeleton height={120} />
          </aside>
        </div>
      </div>
    );
  }

  if (detailError || !detail) {
    return (
      <div className="max-w-lg py-12">
        <p className="mb-2 font-serif text-lg text-ink">{t("myGen.detailErrorTitle")}</p>
        <p className="mb-6 text-sm text-ink-soft">{detailError ?? t("myGen.detailErrorBody")}</p>
        <Link
          to="/mis-generaciones"
          className="text-sm font-medium text-ink underline underline-offset-4"
        >
          {t("myGen.backToList")}
        </Link>
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={280}>
      <>
        <div className="pb-12">
          <h1 className="sr-only">{titleDraft.trim() || detail.run_id}</h1>
          <div className="mb-3 border-b border-line pb-3">
            <Link
              to="/mis-generaciones"
              className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-ink"
            >
              <span aria-hidden>←</span> {t("myGen.backToList")}
            </Link>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
              <div className="min-w-0 flex-1">
                <p className="mb-1.5 font-mono text-xxs font-medium tracking-widest text-ink-mute uppercase">
                  {t("myGen.runIdLabel")}
                  <span className="mx-1 text-ink-faint">·</span>
                  <span className="normal-case select-all">{detail.run_id}</span>
                </p>
                <Input
                  id="gen-book-title"
                  value={titleDraft}
                  onChange={(e) => {
                    const next = e.target.value;
                    const { body, removed: r0 } = previewPlainFromDraft(draftText, titleDraft);
                    const composed = recomposeStoryWithTitleLine(body, next);
                    const { removed: r1 } = previewPlainFromDraft(composed, next.trim());
                    setTitleDraft(next);
                    setDraftText(composed);
                    setAux((a) => ({
                      ...a,
                      marks: remapMarksAfterLeadChange(a.marks, r0, r1),
                    }));
                  }}
                  placeholder={t("myGen.bookTitlePlaceholder")}
                  maxLength={220}
                  className="!h-auto w-full min-w-0 rounded-none border-0 border-b border-transparent bg-transparent !px-0 !py-1 font-display !text-[clamp(2rem,5vw,3.25rem)] !leading-none font-normal tracking-tight text-ink italic !shadow-none transition-colors hover:border-line placeholder:font-serif placeholder:!text-[clamp(1.1rem,2vw,1.5rem)] placeholder:tracking-tight placeholder:text-ink-mute placeholder:not-italic focus:border-ink focus:!ring-0 focus:outline-none"
                  aria-label={t("myGen.bookTitleInputAria")}
                />
              </div>
              {/* controles agrupados: tabs | acciones (íconos) | Guardar */}
              <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                <SegmentedToggle
                  value={storyView}
                  onChange={(v) => setStoryView(v)}
                  options={[
                    { value: "edit" as const, label: t("myGen.viewEdit") },
                    { value: "preview" as const, label: t("myGen.viewPreview") },
                    ...(isMobile ? [] : [{ value: "book" as const, label: t("myGen.viewBook") }]),
                    { value: "history" as const, label: t("myGen.viewHistory") },
                  ]}
                  role="tablist"
                  aria-label={t("myGen.storyViewToggleAria")}
                />
                <div className="flex items-center gap-1.5">
                  <Popover>
                    <PopoverTrigger
                      aria-label={t("myGen.metaToggleAria")}
                      className={cn(
                        ICON_BTN,
                        "data-[state=open]:border-ink-mute data-[state=open]:bg-bg-sunk data-[state=open]:text-ink",
                      )}
                    >
                      <Info aria-hidden />
                    </PopoverTrigger>
                    <PopoverContent
                      align="end"
                      aria-label={t("myGen.metaPanelTitle")}
                      className="w-[min(90vw,18rem)] border-line bg-surface p-3 text-left shadow-popover"
                    >
                      {metaPanelRows.length === 0 ? (
                        <p className="text-xs leading-relaxed text-ink-soft">
                          {t("myGen.metaEmpty")}
                        </p>
                      ) : (
                        <dl className="grid gap-2 text-xs leading-snug text-ink-soft">
                          {metaPanelRows.map((m) => (
                            <div key={m.labelKey}>
                              <dt className="font-mono text-xxs tracking-wide text-ink-mute uppercase">
                                {t(`eval.meta.${m.labelKey}`)}
                              </dt>
                              <dd className="mt-0.5 break-words text-ink">{m.v}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </PopoverContent>
                  </Popover>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      void toggleFavorite(detail.id, !detail.is_favorite).catch(() => {});
                    }}
                    aria-pressed={detail.is_favorite}
                    aria-label={detail.is_favorite ? t("myGen.unfavorite") : t("myGen.favorite")}
                    className={cn(
                      ICON_BTN,
                      detail.is_favorite &&
                        "!border-accent !bg-accent-soft !text-accent-ink hover:!text-accent-ink",
                    )}
                  >
                    <Heart
                      aria-hidden
                      className={cn("transition-colors", detail.is_favorite ? "fill-accent-ink" : "fill-none")}
                      strokeWidth={detail.is_favorite ? 2 : 1.75}
                    />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={goRegenerate}
                    aria-label={t("eval.regenerate")}
                    title={t("eval.regenerate")}
                    className={ICON_BTN}
                  >
                    <RefreshCw aria-hidden />
                  </Button>
                  <ExportMenu
                    label=""
                    className="!w-9 justify-center !gap-0 !rounded-sm !px-0"
                    onExportMarkdown={() => {
                      const md = storyToMarkdown(detail);
                      downloadTextFile(
                        buildExportFilename(detail.document_title, detail.run_id, "md"),
                        md,
                        "text/markdown",
                      );
                    }}
                    onExportPdf={async () => {
                      // Fetch + blob: evita navegar el tab al endpoint, que si
                      // falla (401/404/red) replaceaba el SPA y disparaba el
                      // errorElement de react-router frente al usuario.
                      const url = `/api/my/generations/${detail.id}/export.pdf?locale=${encodeURIComponent(i18n.language)}`;
                      try {
                        const res = await fetch(url, { credentials: "include" });
                        if (!res.ok) throw new Error(String(res.status));
                        const blob = await res.blob();
                        const objectUrl = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = objectUrl;
                        a.download = buildExportFilename(detail.document_title, detail.run_id, "pdf");
                        a.rel = "noopener";
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
                      } catch {
                        toast.error(t("export.pdfError"));
                      }
                    }}
                  />
                  <Button
                    variant="default"
                    type="button"
                    className="h-9 px-4 text-xs"
                    disabled={saveState === "saving"}
                    onClick={() => void handleSave()}
                  >
                    {saveState === "saving" ? t("eval.saving") : t("myGen.saveDraft")}
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {storyView === "history" ? (
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(280px,320px)_1fr] lg:gap-8">
              <aside aria-label={t("revisions.timeline.aria")}>
                <Eyebrow
                  tracking="tight"
                  rule="h-px w-7 bg-accent"
                  className="mb-3 flex text-ink-mute"
                >
                  {t("revisions.timeline.eyebrow")}
                </Eyebrow>
                {revisionsLoading ? (
                  <Skeleton className="h-65 w-full bg-line-soft" />
                ) : (
                  <HistoryTimeline
                    items={revisions}
                    selectedId={selectedRevId}
                    onSelect={setSelectedRevId}
                    locale={i18n.language}
                  />
                )}
              </aside>
              <div className="min-w-0">
                {revPairLoading ? (
                  <Skeleton className="h-100 w-full bg-line-soft" />
                ) : revPair ? (
                  <RevisionDiff current={revPair.current} previous={revPair.previous} />
                ) : revisions.length === 0 && !revisionsLoading ? (
                  <p className="font-serif text-sm text-ink-mute italic">
                    {t("revisions.timeline.empty")}
                  </p>
                ) : (
                  <p className="font-serif text-sm text-ink-mute italic">
                    {t("revisions.diff.pickOne")}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="grid items-stretch gap-8 lg:grid-cols-[13fr_7fr] lg:gap-10">
              <div className="min-w-0">
                {/* Meta-strip de la corrida sobre la lectura (el ℹ del header
                    conserva el detalle completo). */}
                {detail.mode_id || detail.model ? (
                  <div className="mb-5 flex flex-wrap gap-x-5 gap-y-1 border-b border-line-soft pb-4 font-mono text-xxs tracking-widest text-ink-mute uppercase">
                    {detail.mode_id ? (
                      <span>
                        <span className="text-ink-faint">{t("eval.meta.modo")}</span>{" "}
                        <b className="font-medium text-ink">{detail.mode_id}</b>
                      </span>
                    ) : null}
                    {detail.model ? (
                      <span>
                        <span className="text-ink-faint">{t("eval.meta.modelo")}</span>{" "}
                        <b className="font-medium text-ink">{detail.model}</b>
                      </span>
                    ) : null}
                  </div>
                ) : null}
                {storyView === "edit" ? (
                  <>
                    {!refineState ? (
                      <p className="mb-2 text-xs leading-relaxed text-ink-mute">
                        {t("myGen.markHint")}
                      </p>
                    ) : null}

                    {refineState?.mode === "preview" ? (
                      <div
                        ref={refinePreviewRef}
                        className="flex min-h-[min(68vh,720px)] w-full flex-col overflow-hidden rounded-lg border border-line bg-surface scroll-mt-4"
                        role="region"
                        aria-labelledby="refine-inline-preview-title"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bg-sunk px-4 py-3 sm:px-5">
                          <p
                            id="refine-inline-preview-title"
                            className="font-display text-lg text-ink"
                          >
                            {t("myGen.refineProposalTitle")}
                          </p>
                          <div className="flex items-center gap-4">
                            <span className="font-mono text-xxs tracking-wide text-ink-mute">
                              {t("myGen.refineDelta", { count: refineWordStats.in })}
                            </span>
                            <Button
                              type="button"
                              variant="link"
                              className="h-auto p-0 font-mono text-xxs font-medium text-ink-mute underline decoration-ink-faint underline-offset-4 hover:text-ink"
                              onClick={() => {
                                setSelectionBubble({
                                  start: refineState.start,
                                  end: refineState.end,
                                  x: 0,
                                  y: 0,
                                  note: "",
                                  panel: "refine",
                                  refineInstructions: refineState.instructions,
                                });
                                setRefineState(null);
                                setPanelTab("regenerar");
                              }}
                            >
                              {t("myGen.refineBackToPrompt")}
                            </Button>
                          </div>
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
                          {refineContextBefore.trim() ? (
                            <p className="mb-3 font-serif text-base leading-relaxed break-words whitespace-pre-wrap text-ink">
                              {refineContextBefore}
                            </p>
                          ) : null}

                          <div
                            className="mb-3 rounded-sm border px-4 py-3"
                            style={{
                              background: "var(--diff-del-bg)",
                              borderColor: "var(--diff-del-border)",
                            }}
                            role="status"
                            aria-label={t("myGen.refineRemovedLabel")}
                          >
                            <p
                              className="mb-2 font-mono text-xxs font-medium tracking-widest uppercase"
                              style={{ color: "var(--diff-del-label)" }}
                            >
                              − {t("myGen.refineRemovedLabel")}
                            </p>
                            <p className="font-serif text-base leading-relaxed break-words whitespace-pre-wrap text-ink-mute">
                              {(diffParts ?? [])
                                .filter((p) => !p.added)
                                .map((p, i) =>
                                  p.removed ? (
                                    <span
                                      key={i}
                                      className="line-through decoration-[3px] decoration-[var(--diff-del-strike)]"
                                    >
                                      {p.value}
                                    </span>
                                  ) : (
                                    <span key={i}>{p.value}</span>
                                  ),
                                )}
                            </p>
                          </div>

                          <div
                            className="relative mb-3 rounded-sm border px-4 py-3"
                            style={{
                              background: "var(--diff-add-bg)",
                              borderColor: "var(--diff-add-border)",
                            }}
                          >
                            <div className="absolute -top-4 right-3 z-10 flex items-center gap-0.5 rounded-full border border-line-strong bg-surface-raised p-1 shadow-md">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectionBubble({
                                    start: refineState.start,
                                    end: refineState.end,
                                    x: 0,
                                    y: 0,
                                    note: "",
                                    panel: "refine",
                                    refineInstructions: refineState.instructions,
                                  });
                                  setRefineState(null);
                                  setPanelTab("regenerar");
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-ink-soft transition-colors hover:bg-bg-sunk hover:text-ink"
                              >
                                ↻ {t("myGen.refineRetry")}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (refineState?.mode === "preview" && refineState.suggestionId) {
                                    void patchLlmSuggestion(refineState.suggestionId, {
                                      status: "rejected",
                                    }).catch(() => {});
                                  }
                                  setRefineState(null);
                                }}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-ink-soft transition-colors hover:bg-bg-sunk hover:text-ink"
                              >
                                ✕ {t("myGen.refineFloatingReject")}
                              </button>
                              <span aria-hidden className="mx-0.5 h-4 w-px bg-line" />
                              <button
                                type="button"
                                onClick={() => void applyRefinePreview()}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-accent px-3 py-1 text-xs font-medium text-bg transition hover:brightness-105"
                              >
                                ✓ {t("myGen.refineFloatingAccept")}
                              </button>
                            </div>
                            <p
                              className="mb-2 font-mono text-xxs font-medium tracking-widest uppercase"
                              style={{ color: "var(--diff-add-label)" }}
                            >
                              + {t("myGen.refineNewLabel")}
                            </p>
                            <p className="font-serif text-base leading-relaxed break-words whitespace-pre-wrap text-ink">
                              {(diffParts ?? [])
                                .filter((p) => !p.removed)
                                .map((p, i) =>
                                  p.added ? (
                                    <mark
                                      key={i}
                                      className="rounded-xs px-0.5 text-ink"
                                      style={{ background: "var(--diff-add-mark)" }}
                                    >
                                      {p.value}
                                    </mark>
                                  ) : (
                                    <span key={i}>{p.value}</span>
                                  ),
                                )}
                            </p>
                          </div>

                          {draftText.slice(refineState.end).trim() ? (
                            <p className="font-serif text-base leading-relaxed break-words whitespace-pre-wrap text-ink">
                              {draftText.slice(refineState.end)}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 border-t border-line bg-bg-sunk px-4 py-3 font-mono text-xxs tracking-wide text-ink-mute sm:px-5">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              aria-hidden
                              className="size-2 rounded-xs"
                              style={{ background: "var(--diff-del-label)" }}
                            />
                            {t("myGen.refineSummaryOut", { count: refineWordStats.out })}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              aria-hidden
                              className="size-2 rounded-xs"
                              style={{ background: "var(--diff-add-label)" }}
                            />
                            {t("myGen.refineSummaryIn", { count: refineWordStats.in })}
                          </span>
                          <span className="text-ink-faint">{t("myGen.refineSummaryRest")}</span>
                        </div>
                      </div>
                    ) : (
                      <>
                        <textarea
                          ref={storyInputRef}
                          value={draftText}
                          onChange={(e) => setDraftText(e.target.value)}
                          onMouseUp={(e) => {
                            if (storyView !== "edit" || refineState) return;
                            const el = e.currentTarget;
                            const a = el.selectionStart;
                            const b = el.selectionEnd;
                            if (a !== b && b > a) {
                              setSelectionBubble({
                                start: a,
                                end: b,
                                x: e.clientX,
                                y: e.clientY,
                                note: "",
                                panel: "refine",
                                refineInstructions: "",
                              });
                            }
                          }}
                          onBlur={() => {
                            window.setTimeout(() => {
                              const ae = document.activeElement;
                              // Si el foco pasó al panel (textarea de instrucciones de
                              // regenerar, notas, etc.) NO limpiamos la selección: cerrarla
                              // al tipear dejaría sin fragmento al refine.
                              if (annotationsAsideRef.current?.contains(ae)) return;
                              setSelectionBubble(null);
                            }, 0);
                          }}
                          spellCheck={false}
                          className="min-h-[min(68vh,720px)] w-full resize-y rounded-lg border border-line bg-surface p-4 font-serif text-base leading-relaxed text-ink focus:border-ink focus:ring-[3px] focus:ring-[oklch(0.58_0.12_40_/.2)] focus:outline-none"
                          aria-label={t("myGen.storyEditorAria")}
                        />
                      </>
                    )}
                  </>
                ) : storyView === "book" ? (
                  // Alto fijo: calc(100vh-288px) deja ~80px de aire contra el
                  // eval-bar fijo (sin ese gap, el frame queda pegado a la barra).
                  // El `viewTransitionName` pairea con el lomo clickeado en
                  // `/mis-generaciones` para la transición spine → cover.
                  // El marco visual (borde, gradiente, padding) lo aporta el
                  // escenario del propio StoryBook (.storybook-stage).
                  <div
                    className="h-[calc(100vh-288px)] min-h-140 w-full"
                    style={{ viewTransitionName: "book-jump" } as React.CSSProperties}
                  >
                    <Suspense
                      fallback={
                        <p className="font-mono text-xxs tracking-caps text-ink-mute uppercase">
                          {t("myGen.loadingBook")}
                        </p>
                      }
                    >
                      <StoryBook
                        title={
                          titleDraft ||
                          detail.document_title ||
                          t("myGen.untitled")
                        }
                        author={user?.display_name || user?.email}
                        body={previewStory.body}
                        marks={previewStory.marks}
                        metadata={bookMetadata}
                        evaluation={bookEvaluation}
                      />
                    </Suspense>
                  </div>
                ) : (
                  <div className="min-h-[min(68vh,720px)] overflow-y-auto rounded-lg border border-line bg-bg-sunk p-5">
                    <p className="mb-3 font-mono text-xxs tracking-widest text-ink-mute uppercase">
                      {t("myGen.previewMarks")}
                    </p>
                    <article
                      ref={previewArticleRef}
                      className="drop-cap w-full max-w-none font-serif text-base leading-relaxed text-pretty whitespace-pre-wrap text-ink select-text"
                    >
                      {renderStoryWithMarks(previewStory.body, previewStory.marks)}
                    </article>
                  </div>
                )}
              </div>

              <aside
                ref={annotationsAsideRef}
                className={cn(
                  "relative flex min-h-0 min-w-0 flex-col border-l border-line pl-6 lg:pl-8",
                  // En book mode el aside comparte altura con el libro y scrollea.
                  storyView === "book" && "h-[calc(100vh-288px)] min-h-140 overflow-y-auto",
                )}
              >
                {/* Scorecard: la rúbrica vive en el panel (ya no flota sobre el
                    texto). Guardar va arriba, junto al promedio. */}
                <div className="mb-6 rounded-md border border-line bg-surface p-4">
                  <div className="mb-3 flex items-baseline justify-between gap-3">
                    <p className="font-mono text-xxs tracking-caps text-ink-mute uppercase">
                      {t("eval.scoreFinal")}
                      <span className="text-ink-faint">
                        {" · "}
                        {t("myGen.criteriaCount", { count: CRITERIA_KEYS.length })}
                      </span>
                    </p>
                    <p className="tnum font-display text-3xl leading-none text-accent-ink">
                      {evalAvg.toFixed(1)}
                      <span className="font-mono text-sm text-ink-mute">/10</span>
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    {CRITERIA_KEYS.map((c) => (
                      <div
                        key={c}
                        className="grid grid-cols-[7rem_1fr_1.5rem] items-center gap-3"
                      >
                        <span className="text-xs text-ink-soft">{t(`eval.criteria.${c}`)}</span>
                        <Meter
                          interactive
                          value={scores[c]}
                          max={10}
                          onValueChange={(v) => setScores((prev) => ({ ...prev, [c]: v }))}
                          label={t(`eval.criteria.${c}`)}
                        />
                        <span className="text-right font-mono text-xxs text-ink">{scores[c]}</span>
                      </div>
                    ))}
                  </div>
                  <Button
                    type="button"
                    className="mt-4 w-full justify-center"
                    disabled={evalSaveState === "saving"}
                    onClick={() => void handleSaveHumanEvaluation()}
                  >
                    {evalSaveState === "saving" ? t("eval.saving") : t("eval.saveEval")}
                  </Button>
                </div>
                <div
                  ref={regenTablistRef}
                  role="tablist"
                  aria-label={t("myGen.panelTabsAria")}
                  className="mb-4 flex border-b border-line"
                >
                  {(
                    [
                      ["regenerar", t("myGen.tabRegenerar")],
                      ["notas", t("myGen.tabNotas")],
                      ["subrayados", t("myGen.tabSubrayados")],
                    ] as const
                  ).map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={panelTab === tab}
                      onClick={() => setPanelTab(tab)}
                      className={cn(
                        "flex-1 border-b-2 px-3 py-2.5 font-mono text-xxs tracking-widest uppercase transition-colors",
                        panelTab === tab
                          ? "border-accent bg-surface text-ink"
                          : "border-transparent text-ink-mute hover:text-ink",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {panelTab === "regenerar" ? (
                  selectionBubble ? (
                    <div>
                      <p className="mb-2 flex items-center gap-1.5 font-mono text-xxs tracking-widest text-accent-ink uppercase">
                        <span aria-hidden className="size-1.5 rounded-full bg-accent" />
                        {t("myGen.refineFragmentLabel")}
                      </p>
                      <p className="mb-4 border-l-2 border-accent bg-accent-fog px-3 py-2 font-serif text-sm leading-relaxed text-ink-soft italic">
                        {draftText.slice(selectionBubble.start, selectionBubble.end)}
                      </p>
                      <label
                        htmlFor="regenerate-instructions"
                        className="mb-1 block text-sm font-medium text-ink"
                      >
                        {t("myGen.refineInstructions")}
                      </label>
                      <textarea
                        id="regenerate-instructions"
                        value={selectionBubble.refineInstructions}
                        onChange={(e) =>
                          setSelectionBubble((b) =>
                            b ? { ...b, refineInstructions: e.target.value } : null,
                          )
                        }
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                            e.preventDefault();
                            void submitRefineFromBubble();
                          }
                        }}
                        rows={4}
                        spellCheck={false}
                        disabled={refineBusy || refineClosing}
                        placeholder={t("myGen.refineInstructionsPh")}
                        className="w-full resize-y rounded-sm border border-line bg-surface p-2.5 font-serif text-sm text-ink placeholder:text-ink-mute focus:border-ink focus:ring-2 focus:ring-ring focus:outline-none"
                      />
                      {bubbleRefineError ? (
                        <p role="alert" className="mt-2 text-xs font-medium text-danger">
                          {bubbleRefineError}
                        </p>
                      ) : null}
                      <div className="mt-4 grid gap-2">
                        <Button
                          type="button"
                          className="relative w-full justify-center overflow-hidden"
                          aria-busy={refineBusy || refineClosing}
                          disabled={
                            refineBusy ||
                            refineClosing ||
                            !selectionBubble.refineInstructions.trim()
                          }
                          onClick={() => void submitRefineFromBubble()}
                        >
                          {refineBusy || refineClosing ? (
                            <>
                              <span
                                aria-hidden
                                className="absolute inset-y-0 left-0 bg-white/24 transition-[width] duration-200 ease-out"
                                style={{ width: `${refineProgress}%` }}
                              />
                              <span className="relative z-10 tabular-nums">
                                {t("myGen.refineWorking")} {Math.round(refineProgress)}%
                              </span>
                            </>
                          ) : (
                            <>
                              {t("myGen.refineGenerate")}{" "}
                              <span aria-hidden className="font-display italic">
                                →
                              </span>
                            </>
                          )}
                        </Button>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            className="flex-1 justify-center"
                            disabled={refineBusy || refineClosing}
                            onClick={() => {
                              setSelectionBubble(null);
                              setPanelTab("subrayados");
                            }}
                          >
                            {t("myGen.refineRemoveSelection")}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            className="flex-1 justify-center border border-line"
                            disabled={refineBusy || refineClosing}
                            onClick={() => {
                              confirmSelectionBubble();
                              setPanelTab("subrayados");
                            }}
                          >
                            {t("myGen.refineSaveAsMark")}
                          </Button>
                        </div>
                      </div>
                      <p className="mt-3 text-center font-mono text-xxs text-ink-faint">
                        {t("myGen.refineKbdHint")}
                      </p>
                    </div>
                  ) : (
                    <p className="font-serif text-sm text-ink-mute italic">
                      {t("myGen.regenerarEmptyHint")}
                    </p>
                  )
                ) : panelTab === "notas" ? (
                  <div>
                    {!detail.document_id ? (
                      <p className="mb-3 text-sm text-amber-800">{t("myGen.noDocument")}</p>
                    ) : null}
                    <label
                      className="mb-1 block text-sm font-medium text-ink-soft"
                      htmlFor="gen-notes"
                    >
                      {t("myGen.notesLabel")}
                    </label>
                    <Textarea
                      id="gen-notes"
                      value={aux.notes ?? ""}
                      onChange={(e) => setAux((p) => ({ ...p, notes: e.target.value }))}
                      rows={6}
                      placeholder={t("myGen.notesPlaceholder")}
                    />
                  </div>
                ) : (
                  <div>
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="font-mono text-xxs tracking-widest text-ink-mute uppercase">
                    {t("myGen.marksList")}
                  </p>
                  {(aux.marks?.length ?? 0) > 0 ? (
                    <p className="font-mono text-xxs tracking-widest text-ink-mute uppercase">
                      {t("eval.notesCount", { count: aux.marks?.length ?? 0 })}
                    </p>
                  ) : null}
                </div>
                {(aux.marks ?? []).length === 0 ? (
                  <p className="font-serif text-sm text-ink-mute italic">{t("myGen.marksEmpty")}</p>
                ) : (
                  <ul aria-label={t("eval.notesStackAria")} className="flex flex-col">
                    {(aux.marks ?? []).map((m) => (
                      <li
                        key={m.id}
                        className="grid grid-cols-[4px_1fr] gap-3 border-b border-line-soft py-3 last:border-b-0"
                      >
                        <span
                          aria-hidden
                          className="rounded-full"
                          style={{ background: SWATCH_BAR[m.color ?? "yellow"] }}
                        />
                        <div className="min-w-0">
                          <q className="block font-serif text-sm text-ink italic">
                            {draftText.slice(m.start, m.end)}
                          </q>
                          <textarea
                            value={m.note ?? ""}
                            onChange={(e) => updateMarkNote(m.id, e.target.value)}
                            rows={2}
                            placeholder={t("myGen.markNotePlaceholder")}
                            aria-label={t("myGen.markNoteLabel")}
                            className="mt-2 w-full resize-y rounded-sm border border-line bg-surface p-2 font-serif text-sm text-ink placeholder:text-ink-mute focus:border-ink focus:ring-2 focus:ring-ring focus:outline-none"
                          />
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  setBubbleRefineError(null);
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  setSelectionBubble({
                                    start: m.start,
                                    end: m.end,
                                    x: rect.left + rect.width / 2,
                                    y: rect.top,
                                    note: "",
                                    panel: "refine",
                                    refineInstructions: "",
                                  });
                                }}
                                className="font-mono text-xxs tracking-wide text-ink-mute uppercase transition-colors hover:text-accent-ink"
                              >
                                {t("myGen.refineWithLlm")}
                              </button>
                              <div
                                role="group"
                                aria-label={t("eval.notesColorAria")}
                                className="flex items-center gap-1"
                              >
                                {NOTE_COLORS.map((c) => (
                                  <button
                                    key={c}
                                    type="button"
                                    aria-label={c}
                                    aria-pressed={(m.color ?? "yellow") === c}
                                    onClick={() => updateMarkColor(m.id, c)}
                                    style={{ background: SWATCH_BG[c] }}
                                    className="size-3.5 rounded-full border border-line transition-shadow aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-offset-1"
                                  />
                                ))}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeMark(m.id)}
                              aria-label={t("myGen.removeMark")}
                              className="text-ink-mute transition-colors hover:text-danger"
                            >
                              <span aria-hidden className="text-base leading-none">
                                ×
                              </span>
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-4 flex items-center gap-2 font-mono text-xxs text-ink-mute">
                  <span aria-hidden className="h-px w-4 bg-ink-faint" />
                  {t("myGen.marksHint")}
                </p>
                  </div>
                )}
              </aside>
            </div>
          )}
        </div>

        <UnsavedChangesModal
          open={unsavedModalOpen}
          variant={hasSavedDraftOnce ? "sinceLastSave" : "neverSaved"}
          onKeepEditing={handleUnsavedKeepEditing}
          onDiscard={handleUnsavedDiscard}
          onSaveAndLeave={handleUnsavedSaveAndLeave}
          saveAndLeaveLoading={saveState === "saving" || evalSaveState === "saving"}
          saveAndLeaveDisabled={saveLeaveDisabled}
          pendingSavesCount={pendingSavesCount}
          offline={isOffline}
        />
      </>
    </TooltipProvider>
  );
}
