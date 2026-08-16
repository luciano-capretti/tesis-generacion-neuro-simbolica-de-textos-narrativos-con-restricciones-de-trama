import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";

import { Skeleton } from "@/components";
import { Tag } from "@/components/primitives";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ApiError } from "@/api/client";
import { useAdminGenerationDetail } from "@/api/queries/admin";
import { cn } from "@/lib/cn";

import { DetailHeader } from "./_components/DetailHeader";

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN · StoryDetail
// ─────────────────────────────────────────────────────────────────────────────

// Tipos interpretativos de los blobs crudos persistidos (`comparison_payload`
// y la evaluación del juez). El wire los expone como dict opaco; acá los
// narrowamos para esta vista (no son contrato del backend).
interface JudgeRationale {
  explanation?: string | null;
  missing_for_excellence?: string | null;
}

interface JudgeEvaluationPayload {
  dimensions?: Record<string, number | null>;
  rationales?: Record<string, JudgeRationale>;
  average_score?: number | null;
  justification?: string | null;
}

interface AdminComparisonCandidate {
  candidate_id: number;
  interleaving_strategy: string;
  story: string;
  dimensions?: Record<string, number | null>;
  average_score?: number | null;
  justification?: string | null;
  rationales?: Record<string, JudgeRationale>;
}

interface AdminComparisonPayload {
  primary_policy?: string;
  selection_policies?: string[];
  candidates: AdminComparisonCandidate[];
  winner_metadata_by_policy?: Record<string, { candidate_id: number }>;
}

// Mismas 5 dimensiones que la rúbrica del evaluador público y el LaaJ
// (Paso 4 — 2026-05-15). Generaciones previas a esta fecha sólo tienen
// las primeras 3; las nuevas tienen las 5. El renderer tolera el caso
// de dimension faltante (muestra "—" via fmtScore).
const DIMENSIONS = [
  "sensicality",
  "novelty",
  "pragmaticality",
  "desarrollo_personajes",
  "cierre_resolucion",
] as const;

function fmtScore(v: number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  return Number(v).toFixed(2);
}

/** Extrae `payload.scores` de una evaluación humana y devuelve un objeto
 *  numérico saneado + su promedio (null si no hay scores válidos). */
function parseHumanScores(payload: Record<string, unknown> | null): {
  scores: Record<string, number>;
  average: number | null;
} {
  const raw = (payload as { scores?: unknown } | null)?.scores;
  const scores: Record<string, number> = {};
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const n = Number(v);
      if (!Number.isNaN(n)) scores[k] = n;
    }
  }
  const values = Object.values(scores);
  const average = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  return { scores, average };
}

function ScoreCard({
  dim,
  score,
  rationale,
}: {
  dim: string;
  score: number | null | undefined;
  rationale?: JudgeRationale;
}) {
  const { t } = useTranslation();
  return (
    <Card className="border-line bg-surface shadow-none">
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="font-mono text-xs tracking-eyebrow text-ink-mute uppercase">
          {dim}
        </CardTitle>
        <span className="font-mono text-2xl text-ink tabular-nums">{fmtScore(score)}</span>
      </CardHeader>
      <CardContent className="space-y-3 pt-0 text-xs leading-relaxed text-ink-soft">
        {rationale?.explanation ? (
          <div>
            <p className="mb-1 font-mono text-xs tracking-wider text-ink-mute uppercase">
              {t("adminStoryDetail.whyScore")}
            </p>
            <p>{rationale.explanation}</p>
          </div>
        ) : null}
        {rationale?.missing_for_excellence ? (
          <div>
            <p className="mb-1 font-mono text-xs tracking-wider text-ink-mute uppercase">
              {t("adminStoryDetail.missingForTen")}
            </p>
            <p>{rationale.missing_for_excellence}</p>
          </div>
        ) : null}
        {!rationale?.explanation && !rationale?.missing_for_excellence ? (
          <p className="text-ink-mute">{t("adminStoryDetail.noRationale")}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default function StoryDetail() {
  const { t, i18n } = useTranslation();
  const { generationId } = useParams<{ generationId: string }>();
  const navigate = useNavigate();

  const detailQ = useAdminGenerationDetail(generationId ?? "");
  const data = detailQ.data ?? null;
  const loading = detailQ.isLoading;

  const [selectedCandidateId, setSelectedCandidateId] = useState<number | null>(null);

  // Cuando llega `data` por primera vez, abrimos el ganador segun primary
  // policy. Si no hay payload de comparacion, queda null y la UI cae al modo
  // legacy (cuento + juez winner-only persistido en data.judge/data.storyText).
  useEffect(() => {
    if (!data) return;
    const cmp = data.comparison_payload as AdminComparisonPayload | null;
    if (cmp?.candidates?.length) {
      const primary = cmp.primary_policy ?? cmp.selection_policies?.[0];
      const winnerFromPolicy = primary
        ? cmp.winner_metadata_by_policy?.[primary]?.candidate_id
        : undefined;
      const winnerId = winnerFromPolicy ?? cmp.candidates[0]?.candidate_id ?? null;
      setSelectedCandidateId(winnerId);
    } else {
      setSelectedCandidateId(null);
    }
  }, [data]);

  // Error en el fetch (404, 403, etc.) → toast + back to admin.
  useEffect(() => {
    if (!detailQ.error) return;
    toast.error(
      detailQ.error instanceof ApiError ? detailQ.error.detail : t("adminStoryDetail.loadError"),
    );
    navigate("/admin", { replace: true });
  }, [detailQ.error, navigate, t]);

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "long",
        timeStyle: "short",
      }),
    [i18n.language],
  );

  const backLink = (
    <Link
      to="/admin"
      className="mb-4 inline-flex items-center gap-1 font-mono text-xs tracking-wider text-ink-mute uppercase hover:text-ink"
    >
      <ArrowLeft className="size-3.5" aria-hidden />
      {t("adminStoryDetail.back")}
    </Link>
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-275 px-4 py-6">
        {backLink}
        <Skeleton className="h-64 w-full bg-line-soft" />
      </div>
    );
  }

  if (!data) {
    return <div className="mx-auto max-w-275 px-4 py-6">{backLink}</div>;
  }

  const comparison = (data.comparison_payload as AdminComparisonPayload | null) ?? null;
  const candidates: AdminComparisonCandidate[] = comparison?.candidates ?? [];
  const hasComparison = candidates.length > 0;

  const primaryPolicy = comparison?.primary_policy ?? comparison?.selection_policies?.[0] ?? null;
  const winnerCandidateId: number | null =
    (primaryPolicy
      ? comparison?.winner_metadata_by_policy?.[primaryPolicy]?.candidate_id
      : undefined) ?? null;

  const selectedCandidate: AdminComparisonCandidate | null = hasComparison
    ? (candidates.find((c) => c.candidate_id === selectedCandidateId) ?? candidates[0])
    : null;

  // Cuando hay comparacion, las secciones de juez y cuento reflejan el
  // candidato elegido en el toggle; si no, caen al cuento + juez "winner-only"
  // que persistio el service en `data.judge` / `data.storyText` (modos 0/1/2).
  const judgeEvalForView: JudgeEvaluationPayload | null = selectedCandidate
    ? {
        dimensions: selectedCandidate.dimensions,
        rationales: selectedCandidate.rationales,
        average_score: selectedCandidate.average_score,
        justification: selectedCandidate.justification,
      }
    : (data.judge?.evaluation ?? null);

  const storyTextForView = selectedCandidate ? selectedCandidate.story : data.story_text;

  const pairEval = data.pair_evaluation ?? null;
  const humanCount = data.human_evaluations.length + (pairEval ? 1 : 0);

  const judgeAvgForHeader = judgeEvalForView?.average_score;

  return (
    <div className="mx-auto max-w-275 px-4 py-6">
      <DetailHeader
        backTo="/admin?tab=stories"
        backLabel={t("adminStoryDetail.back")}
        title={<span className="font-mono text-xl break-all">{data.run_id}</span>}
        meta={
          <>
            {data.created_at ? <span>{dateFmt.format(new Date(data.created_at))}</span> : null}
            <span>{data.user_email ?? t("admin.stories.publicUser")}</span>
            {data.mode_id ? (
              <span>
                {t("adminStoryDetail.mode")} <b>{data.mode_id}</b>
              </span>
            ) : null}
            <span>
              {t("adminStoryDetail.creator")} <b>{data.generation_model ?? "—"}</b>
            </span>
            {data.judge?.judge_model ? (
              <span>
                {t("adminStoryDetail.judge")} <b>{data.judge.judge_model}</b>
              </span>
            ) : null}
          </>
        }
        end={
          judgeAvgForHeader != null ? (
            <>
              <p className="font-mono text-xs tracking-wider text-ink-mute uppercase">
                {t("adminStoryDetail.judgeAvg")}
              </p>
              <p className="font-display text-5xl leading-none text-accent-ink italic">
                {fmtScore(judgeAvgForHeader)}
                <span className="ml-0.5 font-mono text-base text-ink-mute">/10</span>
              </p>
            </>
          ) : null
        }
      />

      {hasComparison ? (
        <section className="mb-8">
          <h2 className="mb-2 font-mono text-xs tracking-eyebrow text-ink-mute uppercase">
            {t("adminStoryDetail.comparisonSection")}
          </h2>
          <p className="mb-3 max-w-[60ch] text-xs leading-relaxed text-ink-soft">
            {t("adminStoryDetail.comparisonHint")}
          </p>
          <div
            role="tablist"
            aria-label={t("adminStoryDetail.comparisonSection")}
            className="flex flex-wrap gap-2"
          >
            {candidates.map((c) => {
              const isSelected = c.candidate_id === selectedCandidate?.candidate_id;
              const isWinner = c.candidate_id === winnerCandidateId;
              return (
                <button
                  key={c.candidate_id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedCandidateId(c.candidate_id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-md border px-3 py-1.5 font-mono text-xs transition-colors",
                    isSelected
                      ? "border-ink bg-surface text-ink"
                      : "border-line bg-transparent text-ink-soft hover:border-ink-mute hover:text-ink",
                  )}
                >
                  <span>{c.interleaving_strategy}</span>
                  <span className="text-ink-mute tabular-nums">{fmtScore(c.average_score)}</span>
                  {isWinner ? (
                    <Tag
                      tone="neutral"
                      className="px-1.5 py-0 font-mono text-xs font-semibold tracking-wider text-ink uppercase"
                    >
                      {t("adminStoryDetail.winnerBadge")}
                    </Tag>
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="mb-8">
        <h2 className="mb-3 font-mono text-xs tracking-eyebrow text-ink-mute uppercase">
          {t("adminStoryDetail.judgeSection")}
        </h2>
        {judgeEvalForView ? (
          <>
            <p className="mb-3 font-mono text-xs text-ink-soft">
              {t("adminStoryDetail.judgeAvg")}:{" "}
              <span className="text-ink tabular-nums">
                {fmtScore(judgeEvalForView.average_score)}
              </span>
              {selectedCandidate ? (
                <>
                  {" · "}
                  {t("adminStoryDetail.candidateStrategy")}:{" "}
                  <span className="text-ink">{selectedCandidate.interleaving_strategy}</span>
                </>
              ) : null}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {DIMENSIONS.map((dim) => (
                <ScoreCard
                  key={dim}
                  dim={dim}
                  score={judgeEvalForView.dimensions?.[dim]}
                  rationale={judgeEvalForView.rationales?.[dim]}
                />
              ))}
            </div>
            {judgeEvalForView.justification ? (
              <Card className="mt-3 border-line bg-surface shadow-none">
                <CardHeader className="pb-2">
                  <CardTitle className="font-mono text-xs tracking-eyebrow text-ink-mute uppercase">
                    {t("adminStoryDetail.judgeSummary")}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-xs leading-relaxed text-ink-soft">
                  {judgeEvalForView.justification}
                </CardContent>
              </Card>
            ) : null}
          </>
        ) : (
          <p className="font-mono text-xs text-ink-mute">{t("adminStoryDetail.noJudge")}</p>
        )}
      </section>

      <Separator className="my-6 bg-line-soft" />

      <section className="mb-8">
        <h2 className="mb-3 font-mono text-xs tracking-eyebrow text-ink-mute uppercase">
          {t("adminStoryDetail.humanSection")} ({humanCount})
        </h2>
        {humanCount === 0 ? (
          <p className="font-mono text-xs text-ink-mute">{t("adminStoryDetail.noHuman")}</p>
        ) : (
          <div className="space-y-3">
            {pairEval ? (
              <Card className="border-line bg-surface shadow-none">
                <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="font-mono text-xs text-ink-soft">
                    {t("adminStoryDetail.publicEvalTitle", {
                      pairType: pairEval.pair_type,
                      side: pairEval.side,
                    })}
                    {pairEval.submitted_at
                      ? ` · ${dateFmt.format(new Date(pairEval.submitted_at))}`
                      : ""}
                  </CardTitle>
                  <span className="font-mono text-xs text-ink tabular-nums">
                    avg {fmtScore(pairEval.average)}
                  </span>
                </CardHeader>
                <CardContent className="space-y-3 pt-0">
                  <p className="font-mono text-xs text-ink-mute">
                    {Object.keys(pairEval.scores).length === 0
                      ? t("adminStoryDetail.noScores")
                      : Object.entries(pairEval.scores)
                          .map(([k, v]) => `${k} ${v}`)
                          .join(" · ")}
                  </p>
                  {pairEval.survey &&
                  (pairEval.survey.liked || pairEval.survey.disliked || pairEval.survey.comments) ? (
                    <div className="space-y-2 border-t border-line-soft pt-3 text-xs leading-relaxed text-ink-soft">
                      {(["liked", "disliked", "comments"] as const).map((k) =>
                        pairEval.survey?.[k] ? (
                          <div key={k}>
                            <p className="mb-0.5 font-mono text-xs tracking-wider text-ink-mute uppercase">
                              {t(`adminPairDetail.survey.${k}`)}
                            </p>
                            <p>{pairEval.survey[k]}</p>
                          </div>
                        ) : null,
                      )}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ) : null}
            {data.human_evaluations.map((he) => {
              const { scores, average } = parseHumanScores(he.payload);
              return (
                <Card key={he.id} className="border-line bg-surface shadow-none">
                  <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="font-mono text-xs text-ink-soft">
                      {he.user_email}
                      {he.created_at ? ` · ${dateFmt.format(new Date(he.created_at))}` : ""}
                    </CardTitle>
                    <span className="font-mono text-xs text-ink tabular-nums">
                      avg {fmtScore(average)}
                    </span>
                  </CardHeader>
                  <CardContent className="pt-0 font-mono text-xs text-ink-mute">
                    {Object.keys(scores).length === 0
                      ? t("adminStoryDetail.noScores")
                      : Object.entries(scores)
                          .map(([k, v]) => `${k} ${v}`)
                          .join(" · ")}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <Separator className="my-6 bg-line-soft" />

      <section className="mb-8">
        <h2 className="mb-3 font-mono text-xs tracking-eyebrow text-ink-mute uppercase">
          {t("adminStoryDetail.storySection")}
          {selectedCandidate ? (
            <span className="ml-2 tracking-normal text-ink-soft normal-case">
              · {selectedCandidate.interleaving_strategy}
            </span>
          ) : null}
        </h2>
        <article className="max-w-[68ch] font-serif text-base leading-relaxed whitespace-pre-wrap text-ink first-letter:float-left first-letter:pr-2 first-letter:font-display first-letter:text-5xl first-letter:leading-[0.8] first-letter:text-accent-ink first-letter:italic">
          {storyTextForView || (
            <span className="text-ink-mute not-italic first-letter:float-none first-letter:text-base">
              {selectedCandidate
                ? t("adminStoryDetail.candidateNoStory")
                : t("adminStoryDetail.emptyStory")}
            </span>
          )}
        </article>
      </section>
    </div>
  );
}
