import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import type {
  AdminPairDetail as PairDetailData,
  AdminPairJudgeEval,
  AdminPairSurvey,
  AdminPairUserInput,
} from "@/types/api";
import { useAdminPairDetail } from "@/api/queries/admin";

import { DetailHeader } from "./_components/DetailHeader";
import { Panel } from "./_components/Panel";

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN · PairDetail
// ─────────────────────────────────────────────────────────────────────────────

const ROMAN = ["I", "II"] as const;

function fmt(n: number | null | undefined): string {
  return n === null || n === undefined ? "—" : n.toFixed(2);
}

function avgOf(scores: Record<string, number> | undefined): number | null {
  if (!scores) return null;
  const vals = Object.values(scores);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

function UserInput({ input }: { input: AdminPairUserInput | null | undefined }) {
  const { t } = useTranslation();
  if (!input || (!input.plot && input.characters.length === 0)) return null;
  return (
    <Panel
      eyebrow={t("adminPairDetail.userInput.heading")}
      title={t("adminPairDetail.userInput.title")}
    >
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 font-mono text-xxs tracking-caps text-ink-mute uppercase">
            {t("adminPairDetail.userInput.plot")}
          </p>
          <p className="font-serif text-sm leading-relaxed whitespace-pre-wrap text-ink-soft">
            {input.plot || t("adminPairDetail.userInput.noPlot")}
          </p>
        </div>
        <div>
          <p className="mb-1.5 font-mono text-xxs tracking-caps text-ink-mute uppercase">
            {t("adminPairDetail.userInput.characters")}
          </p>
          {input.characters.length === 0 ? (
            <p className="text-sm text-ink-mute">{t("adminPairDetail.userInput.noCharacters")}</p>
          ) : (
            <ul className="space-y-1.5 text-sm text-ink-soft">
              {input.characters.map((c) => (
                <li key={c.name}>
                  <b className="font-display text-ink italic">{c.name}</b>
                  {c.description ? <span> — {c.description}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
}

function DimensionsRow({ data }: { data: AdminPairJudgeEval | null }) {
  if (!data?.dimensions) return <span className="text-ink-mute">—</span>;
  return (
    <span className="text-ink-soft">
      {Object.entries(data.dimensions)
        .map(([k, v]) => `${k} ${Number(v).toFixed(1)}`)
        .join(" · ")}
    </span>
  );
}

function HumanRow({ scores }: { scores: Record<string, number> | undefined }) {
  if (!scores || Object.keys(scores).length === 0) return <span className="text-ink-mute">—</span>;
  return (
    <span className="text-ink-soft">
      {Object.entries(scores)
        .map(([k, v]) => `${k} ${v}`)
        .join(" · ")}
    </span>
  );
}

function SurveyComments({ survey }: { survey: AdminPairSurvey | null | undefined }) {
  const { t } = useTranslation();
  if (!survey || (!survey.liked && !survey.disliked && !survey.comments)) return null;
  const rows = [
    { label: t("adminPairDetail.survey.liked"), value: survey.liked },
    { label: t("adminPairDetail.survey.disliked"), value: survey.disliked },
    { label: t("adminPairDetail.survey.comments"), value: survey.comments },
  ].filter((r) => r.value);
  return (
    <Panel eyebrow={t("adminPairDetail.surveyHeading")} title={t("adminPairDetail.survey.comments")}>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="mb-1 font-mono text-xxs tracking-caps text-ink-mute uppercase">
              {r.label}
            </dt>
            <dd className="font-serif text-sm whitespace-pre-wrap text-ink italic">{r.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export default function PairDetail() {
  const { t } = useTranslation();
  const { pairId } = useParams<{ pairId: string }>();
  const result = useAdminPairDetail(pairId ?? "");
  const pair: PairDetailData | null = result.data ?? null;
  const loading = result.isLoading;

  useEffect(() => {
    if (result.error)
      toast.error(
        result.error instanceof ApiError ? result.error.detail : t("adminPairDetail.loadError"),
      );
  }, [result.error, t]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-ink-mute">
        {t("adminPairDetail.loading")}
      </div>
    );
  }
  if (!pair) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg">
        <Link to="/admin?tab=pairs" className="inline-flex items-center gap-1.5 underline">
          <ArrowLeft aria-hidden className="h-4 w-4" />
          {t("adminPairDetail.back")}
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <DetailHeader
        backTo="/admin?tab=pairs"
        backLabel={t("adminPairDetail.backToList")}
        title={
          <>
            {t("adminPairDetail.headerTitle", { pairType: pair.pair_type })}{" "}
            <em>· {pair.preset_id}</em>
          </>
        }
        meta={
          <>
            <span>
              A: modo <b>{pair.a_mode}</b>
            </span>
            <span>
              B: modo <b>{pair.b_mode}</b>
            </span>
          </>
        }
      />

      <div className="space-y-6">
        <UserInput input={pair.user_input} />

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {(["a", "b"] as const).map((side, i) => {
            const story = side === "a" ? pair.story_a : pair.story_b;
            const judge = side === "a" ? pair.judge_eval_a : pair.judge_eval_b;
            const human = side === "a" ? pair.human_eval?.scores_a : pair.human_eval?.scores_b;
            return (
              <section
                key={side}
                className="overflow-hidden rounded-md border border-line bg-surface"
              >
                <header className="grid grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-line bg-bg-sunk px-5 py-4">
                  <span className="font-display text-2xl leading-none text-accent-ink italic">
                    {ROMAN[i]}
                  </span>
                  <div className="min-w-0">
                    <b className="font-mono text-xxs font-medium tracking-caps text-ink-soft uppercase">
                      {t("adminPairDetail.storyHeader", {
                        side: side.toUpperCase(),
                        mode: story.mode_id,
                        model: story.generation_model,
                      })}
                    </b>
                    {story.temperature != null || story.interleaving_strategy ? (
                      <p className="mt-0.5 font-mono text-xxs text-ink-mute">
                        {story.temperature != null
                          ? `${t("adminPairDetail.temperature")} ${story.temperature.toFixed(2)}`
                          : null}
                        {story.temperature != null && story.interleaving_strategy ? " · " : null}
                        {story.interleaving_strategy
                          ? `${t("adminPairDetail.interleaving")} ${story.interleaving_strategy}`
                          : null}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 gap-4 font-mono text-xs text-ink-mute">
                    <span>
                      {t("adminPairDetail.judgeLabel")}{" "}
                      <b className="text-ink">{fmt(judge?.average_score)}</b>
                    </span>
                    <span>
                      {t("adminPairDetail.humanLabel")}{" "}
                      <b className="text-ink">{fmt(avgOf(human))}</b>
                    </span>
                  </div>
                </header>

                <div className="grid grid-cols-2 gap-3 border-b border-line-soft px-5 py-3 text-xs">
                  <div>
                    <p className="mb-0.5 font-mono text-xxs tracking-wider text-ink-mute uppercase">
                      {t("adminPairDetail.judgeLabel")}
                    </p>
                    <DimensionsRow data={judge} />
                  </div>
                  <div>
                    <p className="mb-0.5 font-mono text-xxs tracking-wider text-ink-mute uppercase">
                      {t("adminPairDetail.humanLabel")}
                    </p>
                    <HumanRow scores={human} />
                  </div>
                </div>

                <div className="max-h-[70vh] overflow-y-auto px-5 py-4 font-serif text-sm leading-relaxed whitespace-pre-wrap text-ink">
                  {story.text || t("adminPairDetail.noText")}
                </div>
              </section>
            );
          })}
        </div>

        <SurveyComments survey={pair.human_eval?.survey} />
      </div>
    </div>
  );
}
