import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { GenderToggle, HelpFab, OnboardingFlow, SegmentedToggle } from "../components";
import { Button } from "@/components/ui/button";
import { Eyebrow, Input, Textarea } from "@/components/primitives";
import {
  EvaluatorGenerating,
  EvaluatorRubric,
  EvaluatorTopbar,
  IS_DEV,
  PAIR_TYPE_CHOICES,
  SESSION_GOAL,
  SendBar,
  isComplete,
  toRoman,
  type RubricSide,
} from "@/components/evaluator";
import { useEvaluatorFlow } from "@/hooks/useEvaluatorFlow";
import { RUBRIC_KEYS, SURVEY_KEYS } from "@/types/evaluator";
import type {
  PairTypeChoice,
  PublicCharacterIn,
  PublicPairDebug,
  PublicPairSideDebug,
  PublicPresetOut,
  SurveyAnswers,
  SurveyKey,
} from "@/types/evaluator";

// ─────────────────────────────────────────────────────────────────────────────
// PAGE · EvaluatorApp
// ─────────────────────────────────────────────────────────────────────────────

function CharacterEditor({
  characters,
  onChange,
}: {
  characters: PublicCharacterIn[];
  onChange: (next: PublicCharacterIn[]) => void;
}) {
  const { t } = useTranslation();

  function patch(idx: number, partial: Partial<PublicCharacterIn>) {
    onChange(characters.map((c, i) => (i === idx ? { ...c, ...partial } : c)));
  }

  return (
    <ul className="m-0 grid list-none grid-cols-1 gap-5 p-0 sm:grid-cols-2 lg:grid-cols-3">
      {characters.map((c, i) => {
        const monogram = (c.name.trim()[0] || "·").toUpperCase().slice(0, 1);
        return (
          <li
            key={i}
            className="relative overflow-hidden rounded-xs border border-line bg-bg px-5 pt-5 pb-4"
            style={{
              boxShadow:
                "0 1px 0 oklch(0 0 0 / 0.03), 0 12px 26px oklch(0 0 0 / 0.07), inset 0 0 0 1px oklch(0 0 0 / 0.015)",
            }}
          >
            {/* margen izquierdo a la cuaderno escolar */}
            <span
              aria-hidden
              className="pointer-events-none absolute top-0 bottom-0 left-0 w-0.5 bg-accent/70"
            />
            {/* esquina dotada superior izquierda */}
            <span
              aria-hidden
              className="absolute top-2 left-2 inline-block h-1 w-1 rounded-full bg-accent/60"
            />

            {/* monograma inline con el nombre: en su versión columna (48px) le
                robaba ancho al toggle y a la descripción en viewports angostos */}
            <div className="mb-1.5 flex items-center gap-3">
              <div
                aria-hidden
                className="relative flex shrink-0 items-center justify-center"
                style={{ width: 28, height: 28 }}
              >
                <span
                  className="absolute inset-0 rounded-full border border-accent/55"
                  style={{
                    boxShadow: "inset 0 0 0 1px oklch(1 0 0 / 0.55), 0 1px 0 oklch(0 0 0 / 0.04)",
                  }}
                />
                <span
                  className="absolute inset-0.5 rounded-full"
                  style={{
                    background:
                      "radial-gradient(circle at 32% 28%, oklch(1 0 0 / 0.45) 0%, transparent 55%), color-mix(in oklch, var(--accent) 12%, var(--paper))",
                  }}
                />
                <span
                  className="relative font-display leading-none text-accent italic"
                  style={{
                    fontSize: 15,
                    letterSpacing: "-0.04em",
                    textShadow: "0 1px 0 oklch(1 0 0 / 0.65)",
                  }}
                >
                  {monogram}
                </span>
              </div>
              <label className="block min-w-0 flex-1">
                <span className="sr-only">
                  {t("evaluator.landing.charactersLabel")} {i + 1}
                </span>
                <Input
                  type="text"
                  value={c.name}
                  onChange={(e) => patch(i, { name: e.target.value })}
                  className="h-auto border-0 bg-transparent px-0 py-0 font-display text-ink italic shadow-none focus-visible:ring-0 focus-visible:outline-none"
                  style={{
                    fontSize: 22,
                    lineHeight: 1.05,
                    letterSpacing: "-0.016em",
                  }}
                  placeholder="—"
                />
              </label>
            </div>
            <div className="mb-2">
              <GenderToggle
                value={c.gender === "m" || c.gender === "f" ? c.gender : undefined}
                onChange={(g) => patch(i, { gender: g })}
              />
            </div>
            <span aria-hidden className="mb-2 block h-px w-full bg-line" />
            <Textarea
              placeholder={t("evaluator.landing.characterDescPlaceholder")}
              value={c.description ?? ""}
              onChange={(e) => patch(i, { description: e.target.value })}
              rows={2}
              className="min-h-13 resize-none border-0 bg-transparent px-0 py-0 font-mono text-ink shadow-none [field-sizing:content] placeholder:text-ink-mute/60 focus-visible:ring-0 focus-visible:outline-none"
              style={{ fontSize: 13, lineHeight: 1.6, letterSpacing: "-0.005em" }}
            />
          </li>
        );
      })}
    </ul>
  );
}

function PresetPager({
  presets,
  selectedId,
  onSelect,
  disabled,
}: {
  presets: PublicPresetOut[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const idx = presets.findIndex((p) => p.id === selectedId);
  const safeIdx = idx >= 0 ? idx : 0;
  const total = presets.length;
  const current = presets[safeIdx];

  function go(delta: number) {
    const next = (safeIdx + delta + total) % total;
    onSelect(presets[next].id);
  }

  return (
    <div className="mb-5">
      <div className="mb-2 flex items-center gap-3">
        <span aria-hidden className="h-px flex-1 bg-line" />
        <span className="font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          {t("evaluator.landing.presetLabel")}
        </span>
        <span aria-hidden className="h-px flex-1 bg-line" />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="pager"
          onClick={() => go(-1)}
          disabled={disabled}
          aria-label={t("evaluator.landing.presetPrev")}
          className="h-auto px-2 py-0"
        >
          ‹
        </Button>
        <div className="min-w-0 flex-1 px-2 text-center">
          <div className="truncate font-display text-xl leading-tight text-ink italic">
            {current?.label ?? "—"}
          </div>
          <div className="mt-1 flex items-center justify-center gap-2 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
            <span aria-hidden>·</span>
            <span className="tnum">
              {t("evaluator.landing.presetCount", { i: safeIdx + 1, n: total })}
            </span>
            <span aria-hidden>·</span>
          </div>
        </div>
        <Button
          type="button"
          variant="pager"
          onClick={() => go(1)}
          disabled={disabled}
          aria-label={t("evaluator.landing.presetNext")}
          className="h-auto px-2 py-0"
        >
          ›
        </Button>
      </div>
      <div className="mt-2 flex items-center justify-center gap-1.5" aria-hidden>
        {presets.map((p, i) => (
          <span
            key={p.id}
            className={`h-1 rounded-full transition-all ${
              i === safeIdx ? "w-6 bg-accent" : "w-1.5 bg-line"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

function Landing({
  presets,
  loadingPresets,
  selectedId,
  onSelect,
  plotOverride,
  onPlotChange,
  charactersOverride,
  onCharactersChange,
  onStart,
}: {
  presets: PublicPresetOut[];
  loadingPresets: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  plotOverride: string;
  onPlotChange: (next: string) => void;
  charactersOverride: PublicCharacterIn[];
  onCharactersChange: (next: PublicCharacterIn[]) => void;
  onStart: () => void;
}) {
  const { t } = useTranslation();
  const current = presets.find((p) => p.id === selectedId) ?? null;

  return (
    <main className="relative mx-auto max-w-320 px-4 py-8 sm:py-10 lg:px-10">
      <div
        className="grid overflow-hidden rounded-lg border border-line lg:grid-cols-[340px_1fr]"
        style={{ boxShadow: "var(--shadow-lg)" }}
      >
        <aside
          className="acceso-left relative flex flex-col overflow-hidden px-7 py-9 text-acceso-paper sm:px-8 sm:py-10 lg:min-h-160"
          aria-hidden={false}
        >
          {/* círculo decorativo del hero (espeja .consigna__hero::after del proto) */}
          <span
            aria-hidden
            className="pointer-events-none absolute -right-10 -bottom-8 z-0 h-50 w-50 rounded-full border border-[oklch(0.97_0.012_75/0.18)]"
          />
          <div className="relative z-[1] mb-8 flex items-start gap-4">
            <Eyebrow
              rule="h-px w-6 bg-white/60"
              className="text-acceso-paper/82"
            >
              {t("evaluator.landing.eyebrow")}
            </Eyebrow>
          </div>
          <h2
            className="relative z-[1] m-0 mb-5 max-w-[15ch] font-display leading-none font-normal tracking-tight text-acceso-paper italic"
            style={{ fontSize: "clamp(36px, 4.6vw, 60px)" }}
          >
            {t("evaluator.landing.title")}
          </h2>
          <span
            aria-hidden
            className="relative z-[1] mb-6 block h-0.5 w-14 bg-white/55"
          />
          <p className="relative z-[1] m-0 mb-5 max-w-[40ch] font-serif text-base leading-relaxed text-acceso-paper/92">
            {t("evaluator.landing.lead1")}
          </p>
          <p className="relative z-[1] m-0 max-w-[40ch] font-serif text-sm leading-normal text-acceso-paper/78 italic">
            {t("evaluator.landing.lead2")}
          </p>
          <ul className="relative z-[1] m-0 mt-auto grid list-none gap-2.5 p-0 pt-7">
            {(["1", "2", "3"] as const).map((n, i) => (
              <li
                key={n}
                className="flex items-baseline gap-2.5 font-mono text-xxs tracking-caps text-[oklch(0.92_0.03_60)] uppercase"
              >
                <span
                  aria-hidden
                  className="font-display text-base tracking-normal text-acceso-paper normal-case italic"
                >
                  {toRoman(i + 1)}
                </span>
                {t(`evaluator.landing.steps.${n}`)}
              </li>
            ))}
          </ul>
        </aside>

        <div
          className="relative flex flex-col overflow-hidden bg-card px-7 py-9 sm:px-12 sm:py-12"
          style={{
            // textura sutil de papel: ruido fino + tinte calido apenas perceptible
            backgroundImage:
              "radial-gradient(circle at 20% 0%, oklch(1 0 0 / 0.6) 0%, transparent 55%), radial-gradient(circle at 100% 100%, color-mix(in oklch, var(--accent) 6%, transparent) 0%, transparent 60%)",
          }}
        >
          {/* esquinas decorativas tipo manuscrito */}
          <span
            aria-hidden
            className="pointer-events-none absolute top-3 right-3 font-mono text-xxs tracking-eyebrow text-ink-mute/60 uppercase"
          >
            §
          </span>
          <span
            aria-hidden
            className="pointer-events-none absolute right-4 bottom-3 font-mono text-xxs tracking-eyebrow text-ink-mute/40 uppercase"
          >
            ⸻
          </span>

          {/* HEADER: eyebrow + titulo + lead + doble hairline */}
          <header className="mb-6">
            <p className="m-0 inline-flex items-center gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
              <span aria-hidden className="inline-block h-px w-8 bg-line" />
              {t("evaluator.landing.eyebrowRight")}
            </p>
            <h1
              className="m-0 mt-3 font-display leading-none font-normal tracking-tight text-ink italic"
              style={{ fontSize: "clamp(34px, 4.2vw, 46px)" }}
            >
              {t("evaluator.landing.h1")}
            </h1>
            <div aria-hidden className="mt-3 flex items-center gap-2">
              <span className="block h-0.5 w-10 bg-accent/85" />
              <span className="block h-px flex-1 bg-line" />
            </div>
            <p className="m-0 mt-3 max-w-[44ch] font-serif text-sm leading-normal text-ink-mute italic">
              {t("evaluator.landing.sublead")}
            </p>
          </header>

          {loadingPresets && (
            <p className="font-serif text-sm text-ink-mute italic">
              {t("evaluator.landing.loadingPresets")}
            </p>
          )}

          {!loadingPresets && presets.length > 0 && (
            <>
              {/* Switcher de "Consigna" solo en dev: en prod el evaluador
                  publico no debe poder elegir/ver de que preset salio su par
                  (sesgo) — el preset_id se elige random en init y se manda
                  igual al BE para que arme el par. */}
              {IS_DEV && (
                <PresetPager
                  presets={presets}
                  selectedId={selectedId}
                  onSelect={onSelect}
                  disabled={false}
                />
              )}

              {current && (
                <>
                  {/* SECCION I — LA TRAMA, hoja con margen rojo y reglones */}
                  <section className="mb-7">
                    <h2
                      className="m-0 mb-2 font-display leading-none tracking-tight text-ink italic"
                      style={{ fontSize: 18 }}
                    >
                      <span className="mr-1.5 text-accent/85">§</span>
                      <span className="mr-1.5 font-mono text-xxs tracking-eyebrow text-ink-mute/80 uppercase not-italic">
                        I.
                      </span>
                      {t("evaluator.landing.tramaLabel")}
                    </h2>
                    <div
                      className="relative overflow-hidden rounded-xs border border-line bg-bg"
                      style={{
                        // reglones tipo cuaderno, casi imperceptibles
                        backgroundImage:
                          "repeating-linear-gradient(to bottom, transparent 0, transparent 27px, color-mix(in oklch, var(--ink) 6%, transparent) 27px, color-mix(in oklch, var(--ink) 6%, transparent) 28px)",
                        backgroundPosition: "0 14px",
                        boxShadow:
                          "0 1px 0 oklch(0 0 0 / 0.03), 0 10px 22px oklch(0 0 0 / 0.06), inset 0 0 0 1px oklch(0 0 0 / 0.015)",
                      }}
                    >
                      {/* margen rojo izquierdo */}
                      <span
                        aria-hidden
                        className="pointer-events-none absolute top-0 bottom-0 left-3.5 w-px bg-accent/35"
                      />
                      <Textarea
                        value={plotOverride}
                        onChange={(e) => onPlotChange(e.target.value)}
                        placeholder={t("evaluator.landing.tramaPlaceholder")}
                        rows={4}
                        className="resize-none border-0 bg-transparent px-6 py-3.5 font-serif text-ink shadow-none placeholder:text-ink-mute/55 focus-visible:ring-0 focus-visible:outline-none"
                        style={{
                          fontSize: 15.5,
                          lineHeight: "28px",
                          minHeight: 120,
                        }}
                      />
                    </div>
                  </section>

                  {/* SECCION II — DRAMATIS PERSONAE */}
                  {charactersOverride.length > 0 && (
                    <section className="mb-7">
                      <h2
                        className="m-0 mb-3 font-display leading-none tracking-tight text-ink italic"
                        style={{ fontSize: 18 }}
                      >
                        <span className="mr-1.5 text-accent/85">§</span>
                        <span className="mr-1.5 font-mono text-xxs tracking-eyebrow text-ink-mute/80 uppercase not-italic">
                          II.
                        </span>
                        {t("evaluator.landing.charactersLabel")}
                      </h2>
                      <CharacterEditor
                        characters={charactersOverride}
                        onChange={onCharactersChange}
                      />
                    </section>
                  )}
                </>
              )}
            </>
          )}

          {/* CTA */}
          <div className="mt-2 flex flex-col items-stretch">
            <Button
              type="button"
              variant="letterpress"
              onClick={onStart}
              disabled={!selectedId}
              className="group relative h-auto w-full gap-3 px-5 py-3.5 text-xs whitespace-normal"
            >
              <span>{t("evaluator.landing.cta")}</span>
              <span
                aria-hidden
                className="font-display text-lg leading-none italic transition-transform group-hover:translate-x-0.5"
              >
                ›
              </span>
            </Button>
            <span className="mt-3 text-center font-mono text-xxs tracking-widest text-ink-faint uppercase">
              {t("evaluator.landing.ctaNote")}
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}

function PresetContextBar({ preset }: { preset: PublicPresetOut | null }) {
  const { t } = useTranslation();
  if (!preset) return null;
  const characters = preset.characters ?? [];
  return (
    <section
      className="relative overflow-hidden rounded-xs border border-line bg-card px-6 py-7 sm:px-9 sm:py-8"
      style={{
        backgroundImage:
          "radial-gradient(circle at 18% 0%, oklch(1 0 0 / 0.55) 0%, transparent 55%), radial-gradient(circle at 100% 100%, color-mix(in oklch, var(--accent) 5%, transparent) 0%, transparent 60%)",
        boxShadow:
          "0 1px 0 oklch(0 0 0 / 0.03), 0 14px 30px oklch(0 0 0 / 0.07), inset 0 0 0 1px oklch(0 0 0 / 0.015)",
      }}
    >
      {/* marginalia */}
      <span
        aria-hidden
        className="pointer-events-none absolute top-3 right-3 font-mono text-xxs tracking-eyebrow text-ink-mute/60 uppercase"
      >
        §
      </span>
      <span
        aria-hidden
        className="pointer-events-none absolute right-4 bottom-3 font-mono text-xxs tracking-eyebrow text-ink-mute/40 uppercase"
      >
        ⸻
      </span>

      {/* HEADER eyebrow + label del preset: solo en dev. En no-dev el
          evaluador no debe ver el id/label del preset (sesgo). Trama y
          personajes (secciones I y II) siguen visibles. */}
      {IS_DEV && (
        <header className="mb-5">
          <p className="m-0 inline-flex items-center gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
            <span aria-hidden className="inline-block h-px w-8 bg-line" />
            {t("evaluator.context.eyebrow")}
          </p>
          <h2
            className="m-0 mt-2 font-display leading-none font-normal tracking-tight text-ink italic"
            style={{ fontSize: "clamp(22px, 2.6vw, 30px)" }}
          >
            {preset.label}
          </h2>
          <div aria-hidden className="mt-2.5 flex items-center gap-2">
            <span className="block h-0.5 w-9 bg-accent/85" />
            <span className="block h-px flex-1 bg-line" />
          </div>
        </header>
      )}

      {/* SECCION I — TRAMA, papel reglado con margen rojo */}
      <div className="mb-5">
        <h3
          className="m-0 mb-2 flex items-baseline gap-1.5 font-display leading-none tracking-tight text-ink italic"
          style={{ fontSize: 17 }}
        >
          <span className="text-accent/85">§</span>
          <span className="font-mono text-xxs tracking-eyebrow text-ink-mute/80 uppercase not-italic">
            I.
          </span>
          <span>{t("evaluator.context.tramaUsed")}</span>
        </h3>
        <div
          className="relative overflow-hidden rounded-xs border border-line bg-bg"
          style={{
            backgroundImage:
              "repeating-linear-gradient(to bottom, transparent 0, transparent 27px, color-mix(in oklch, var(--ink) 6%, transparent) 27px, color-mix(in oklch, var(--ink) 6%, transparent) 28px)",
            backgroundPosition: "0 14px",
            boxShadow:
              "0 1px 0 oklch(0 0 0 / 0.03), 0 10px 22px oklch(0 0 0 / 0.06), inset 0 0 0 1px oklch(0 0 0 / 0.015)",
          }}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute top-0 bottom-0 left-3.5 w-px bg-accent/35"
          />
          <p
            className="m-0 px-6 py-3.5 font-serif text-ink"
            style={{ fontSize: 15.5, lineHeight: "28px" }}
          >
            {preset.plot}
          </p>
        </div>
      </div>

      {characters.length > 0 && (
        <div>
          <h3
            className="m-0 mb-3 flex items-baseline gap-1.5 font-display leading-none tracking-tight text-ink italic"
            style={{ fontSize: 17 }}
          >
            <span className="text-accent/85">§</span>
            <span className="font-mono text-xxs tracking-eyebrow text-ink-mute/80 uppercase not-italic">
              II.
            </span>
            <span>{t("evaluator.context.characters")}</span>
          </h3>
          <ul className="m-0 grid list-none grid-cols-1 gap-3.5 p-0 sm:grid-cols-2 lg:grid-cols-3">
            {characters.map((c, i) => {
              const monogram = (c.name.trim()[0] || "·").toUpperCase().slice(0, 1);
              const desc = "description" in c ? c.description : "";
              const tilt = i % 2 === 0 ? -0.22 : 0.18;
              return (
                <li
                  key={`${i}-${c.name}`}
                  className="relative overflow-hidden rounded-xs border border-line bg-bg px-4 pt-4 pb-3"
                  style={{
                    transform: `rotate(${tilt}deg)`,
                    boxShadow:
                      "0 1px 0 oklch(0 0 0 / 0.03), 0 10px 22px oklch(0 0 0 / 0.06), inset 0 0 0 1px oklch(0 0 0 / 0.015)",
                  }}
                >
                  <span
                    aria-hidden
                    className="pointer-events-none absolute top-0 bottom-0 left-0 w-0.5 bg-accent/65"
                  />
                  <span
                    aria-hidden
                    className="absolute top-2 left-2 inline-block h-1 w-1 rounded-full bg-accent/55"
                  />
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden
                      className="relative flex shrink-0 items-center justify-center"
                      style={{ width: 40, height: 40 }}
                    >
                      <span
                        className="absolute inset-0 rounded-full border border-accent/55"
                        style={{
                          boxShadow:
                            "inset 0 0 0 1px oklch(1 0 0 / 0.55), 0 1px 0 oklch(0 0 0 / 0.04)",
                        }}
                      />
                      <span
                        className="absolute inset-[2.5px] rounded-full"
                        style={{
                          background:
                            "radial-gradient(circle at 32% 28%, oklch(1 0 0 / 0.45) 0%, transparent 55%), color-mix(in oklch, var(--accent) 12%, var(--paper))",
                        }}
                      />
                      <span
                        className="relative font-display leading-none text-accent italic"
                        style={{
                          fontSize: 20,
                          letterSpacing: "-0.04em",
                          textShadow: "0 1px 0 oklch(1 0 0 / 0.65)",
                        }}
                      >
                        {monogram}
                      </span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className="font-display tracking-tight text-ink italic"
                        style={{ fontSize: 19, lineHeight: 1.05 }}
                      >
                        {c.name}
                      </div>
                      <span aria-hidden className="mt-1.5 mb-2 block h-px w-8 bg-line" />
                      {desc ? (
                        <div
                          className="font-serif text-ink-mute italic"
                          style={{ fontSize: 13, lineHeight: 1.5 }}
                        >
                          {desc}
                        </div>
                      ) : (
                        <div className="font-mono text-xxs tracking-eyebrow text-ink-mute/55 uppercase">
                          —
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

// Recordatorio plegable de la consigna en la pantalla de lectura (refcon del
// prototipo): trama + nombres de personajes, colapsado por defecto.
function ConsignaRefcon({ preset }: { preset: PublicPresetOut | null }) {
  const { t } = useTranslation();
  if (!preset) return null;
  const characters = preset.characters ?? [];
  return (
    <details className="group rounded-xs border border-dashed border-line-strong bg-bg-sunk">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 px-5 py-3 font-mono text-xxs tracking-caps text-ink-mute uppercase [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="inline-block transition-transform group-open:rotate-90">
          ›
        </span>
        {t("evaluator.refcon.summary")}
      </summary>
      <div className="grid gap-4 px-5 pt-1 pb-5">
        <div>
          <p className="m-0 mb-1.5 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
            {t("evaluator.context.tramaUsed")}
          </p>
          <p className="m-0 font-serif text-sm leading-relaxed text-ink-soft">{preset.plot}</p>
        </div>
        {characters.length > 0 && (
          <div>
            <p className="m-0 mb-2 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
              {t("evaluator.context.characters")}
            </p>
            <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2 lg:grid-cols-3">
              {characters.map((c, i) => {
                const desc = "description" in c ? c.description : "";
                return (
                  <li
                    key={`${i}-${c.name}`}
                    className="flex items-start gap-2.5 rounded-xs border border-line bg-surface px-3 py-2.5"
                  >
                    <span
                      aria-hidden
                      className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-accent-soft bg-accent-fog font-display text-xs text-accent-ink italic"
                    >
                      {(c.name.trim()[0] || "·").toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="font-display text-sm leading-tight tracking-normal text-ink italic">
                        {c.name}
                      </div>
                      {desc ? (
                        <div className="mt-0.5 font-serif text-xs leading-snug text-ink-mute italic">
                          {desc}
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}

function StoryCard({
  folio,
  title,
  text,
  read = false,
  onToggleRead,
}: {
  folio: string;
  title: string;
  text: string;
  read?: boolean;
  onToggleRead?: () => void;
}) {
  const { t } = useTranslation();
  const trimmed = text.trimStart();
  const dropCapChar = trimmed.charAt(0) || " ";
  const restOfText = trimmed.slice(1);
  return (
    <article
      className="relative flex flex-col overflow-hidden rounded-xs border border-line bg-bg"
      style={{
        boxShadow:
          "0 1px 0 oklch(0 0 0 / 0.04), 0 18px 38px oklch(0 0 0 / 0.08), inset 0 0 0 1px oklch(0 0 0 / 0.02)",
      }}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute top-0 bottom-0 left-0 w-[3px] bg-accent/85"
      />
      <header className="flex items-baseline justify-between gap-3 border-b border-line/70 px-6 pt-6 pb-3 sm:px-8">
        <div className="flex min-w-0 items-baseline gap-4">
          <span
            aria-hidden
            className="tnum font-display text-3xl leading-none text-accent italic"
          >
            {folio}
          </span>
          <h3 className="m-0 truncate font-display text-xl tracking-tight text-ink italic">
            {title}
          </h3>
        </div>
        {onToggleRead && (
          <Button
            type="button"
            variant="editorial-ghost"
            aria-pressed={read}
            onClick={onToggleRead}
            className={`h-auto shrink-0 gap-1.5 self-center rounded-full px-3 py-1.5 text-xs tracking-widest ${
              read ? "border-success text-success" : ""
            }`}
          >
            <span aria-hidden>✓</span>
            {read ? t("evaluator.story.readDone") : t("evaluator.story.readMark")}
          </Button>
        )}
      </header>
      <div
        className="max-h-[64vh] overflow-y-auto px-6 py-7 font-serif whitespace-pre-wrap text-ink sm:px-10"
        style={{ fontSize: "16.5px", lineHeight: 1.78 }}
      >
        <span
          aria-hidden
          className="float-left mt-1 mr-2 font-display leading-none text-accent italic select-none"
          style={{ fontSize: "62px", letterSpacing: "-0.04em" }}
        >
          {dropCapChar}
        </span>
        {restOfText}
      </div>
    </article>
  );
}

function FolioRail({
  activeFolio,
  doneA,
  doneB,
  total,
}: {
  activeFolio: "I" | "II" | null;
  doneA: number;
  doneB: number;
  total: number;
}) {
  const folios: { mark: "I" | "II"; done: number }[] = [
    { mark: "I", done: doneA },
    { mark: "II", done: doneB },
  ];
  return (
    <aside
      aria-hidden
      className="pointer-events-none fixed top-1/2 left-6 z-10 hidden -translate-y-1/2 flex-col items-center gap-6 xl:flex"
    >
      <span className="h-px w-6 bg-line" />
      {folios.map((f) => {
        const active = activeFolio === f.mark;
        const pct = Math.round((f.done / total) * 100);
        const hasProgress = f.done > 0;
        return (
          <div key={f.mark} className="relative flex flex-col items-center gap-2">
            {/* indicador del folio activo: dot a la izquierda del numeral */}
            {active && (
              <span
                aria-hidden
                className="absolute top-2 -left-3 inline-block h-1.5 w-1.5 rounded-full bg-accent"
                style={{
                  boxShadow: "0 0 0 2px color-mix(in oklch, var(--accent) 22%, transparent)",
                }}
              />
            )}
            <span
              className={`font-display leading-none italic transition-colors ${
                hasProgress ? "text-accent" : "text-ink-mute/55"
              }`}
              style={{ fontSize: 22 }}
            >
              {f.mark}
            </span>
            <span
              className="block w-0.5 rounded-full transition-colors"
              style={{
                height: 64,
                background: `linear-gradient(to bottom, var(--accent) ${pct}%, oklch(0 0 0 / 0.08) ${pct}%)`,
              }}
            />
            <span
              className={`font-mono text-xxs tracking-eyebrow uppercase tabular-nums transition-colors ${
                hasProgress ? "text-accent" : "text-ink-mute/55"
              }`}
            >
              {f.done}/{total}
            </span>
          </div>
        );
      })}
      <span className="h-px w-6 bg-line" />
    </aside>
  );
}

// SESSION_GOAL, EVAL_COUNT_STORAGE_KEY, readStoredCount, writeStoredCount
// extraídos a components/evaluator/{constants,helpers}.ts en PR FE-5.

function ThankYou({
  count,
  goal,
  onAgain,
  onFinish,
}: {
  count: number;
  goal: number;
  onAgain: () => void;
  onFinish: () => void;
}) {
  const { t } = useTranslation();
  const reached = count >= goal;
  const remaining = Math.max(0, goal - count);
  const progressKey = count >= goal ? "done" : count === goal - 1 ? "lastOne" : "encourage";

  const folios = useMemo(
    () =>
      Array.from({ length: goal }, (_, i) => ({
        mark: toRoman(i + 1),
        filled: i < count,
      })),
    [count, goal],
  );

  return (
    <main className="relative mx-auto max-w-230 px-4 py-10 sm:py-14 lg:px-10">
      <div
        className="relative overflow-hidden rounded-lg border border-line bg-card px-6 py-12 sm:px-12 sm:py-16"
        style={{
          boxShadow: "var(--shadow-lg)",
          backgroundImage:
            "radial-gradient(circle at 18% 0%, oklch(1 0 0 / 0.55) 0%, transparent 55%), radial-gradient(circle at 100% 110%, color-mix(in oklch, var(--accent) 8%, transparent) 0%, transparent 60%)",
        }}
      >
        {/* esquinas decorativas tipo manuscrito */}
        <span
          aria-hidden
          className="pointer-events-none absolute top-3 left-4 font-mono text-xxs tracking-eyebrow text-ink-mute/60 uppercase"
        >
          §
        </span>
        <span
          aria-hidden
          className="pointer-events-none absolute top-3 right-4 font-mono text-xxs tracking-eyebrow text-ink-mute/60 uppercase"
        >
          {t("evaluator.thanks.issueMark", { n: count })}
        </span>
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 font-mono text-xxs tracking-eyebrow text-ink-mute/40 uppercase"
        >
          ⸻ {t("evaluator.thanks.seal")} ⸻
        </span>

        <div className="flex flex-col items-center text-center">
          {/* sello circular tipo lacre */}
          <div
            aria-hidden
            className="relative mb-7 flex items-center justify-center"
            style={{ width: 84, height: 84 }}
          >
            <span
              className="absolute inset-0 rounded-full border border-accent/60"
              style={{
                boxShadow: "inset 0 0 0 1px oklch(1 0 0 / 0.5), 0 1px 0 oklch(0 0 0 / 0.04)",
              }}
            />
            <span
              className="absolute inset-[5px] rounded-full"
              style={{
                background:
                  "radial-gradient(circle at 32% 28%, oklch(1 0 0 / 0.5) 0%, transparent 55%), color-mix(in oklch, var(--accent) 14%, var(--paper))",
              }}
            />
            <span
              className="relative font-display leading-none text-accent italic"
              style={{
                fontSize: 40,
                letterSpacing: "-0.04em",
                textShadow: "0 1px 0 oklch(1 0 0 / 0.65)",
              }}
            >
              ✓
            </span>
          </div>

          <p className="m-0 inline-flex items-center gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
            <span aria-hidden className="inline-block h-px w-8 bg-line" />
            {t("evaluator.thanks.eyebrow")}
            <span aria-hidden className="inline-block h-px w-8 bg-line" />
          </p>

          <h1
            className="m-0 mt-4 max-w-[18ch] font-display leading-none font-normal tracking-tight text-ink italic"
            style={{ fontSize: "clamp(42px, 5.4vw, 64px)" }}
          >
            {reached ? t("evaluator.thanks.titleDone") : t("evaluator.thanks.title")}
          </h1>

          <span aria-hidden className="mt-5 block h-0.5 w-14 bg-accent/80" />

          <p className="m-0 mt-6 max-w-[52ch] font-serif text-base leading-relaxed text-ink">
            {t("evaluator.thanks.lead1")}
          </p>
          <p className="m-0 mt-3 max-w-[52ch] font-serif text-sm leading-relaxed text-ink-mute italic">
            {t("evaluator.thanks.lead2")}
          </p>

          {/* contador de pliegos: I · II · III */}
          <div className="mt-9 flex flex-col items-center gap-3">
            <p className="m-0 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
              {t("evaluator.thanks.goalLabel", { n: goal })}
            </p>
            <div className="flex items-center gap-4 sm:gap-6">
              {folios.map((f, i) => (
                <div key={i} className="flex items-center gap-4 sm:gap-6">
                  <div className="flex flex-col items-center gap-1.5">
                    <span
                      className={`font-display leading-none italic transition-colors ${
                        f.filled ? "text-accent" : "text-ink-mute/40"
                      }`}
                      style={{ fontSize: 30, letterSpacing: "-0.02em" }}
                    >
                      {f.mark}
                    </span>
                    <span
                      aria-hidden
                      className="block h-1 w-1 rounded-full transition-colors"
                      style={{
                        background: f.filled
                          ? "var(--accent)"
                          : "color-mix(in oklch, var(--ink) 18%, transparent)",
                        boxShadow: f.filled
                          ? "0 0 0 3px color-mix(in oklch, var(--accent) 18%, transparent)"
                          : "none",
                      }}
                    />
                  </div>
                  {i < folios.length - 1 && (
                    <span
                      aria-hidden
                      className="block h-px w-8 sm:w-12"
                      style={{
                        background:
                          folios[i + 1].filled || f.filled
                            ? "color-mix(in oklch, var(--accent) 55%, transparent)"
                            : "var(--line)",
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
            <p
              className={`m-0 mt-1 font-serif text-sm leading-normal ${
                reached ? "text-accent" : "text-ink-mute"
              }`}
            >
              {progressKey === "done"
                ? t("evaluator.thanks.progressDone")
                : progressKey === "lastOne"
                  ? t("evaluator.thanks.progressLastOne")
                  : t("evaluator.thanks.progressEncourage", { remaining })}
            </p>
          </div>

          {/* CTAs */}
          <div className="mt-10 flex w-full max-w-105 flex-col items-stretch gap-3">
            <Button
              type="button"
              variant="accent"
              onClick={onAgain}
              className="group relative h-auto w-full gap-3 px-5 py-3.5 text-xs whitespace-normal"
            >
              {reached ? t("evaluator.thanks.ctaAgainAfterGoal") : t("evaluator.thanks.ctaAgain")}
              <span aria-hidden>›</span>
            </Button>
            <Button
              type="button"
              variant="editorial-ghost"
              onClick={onFinish}
              className="h-auto w-full px-5 py-3 text-xs"
            >
              {t("evaluator.thanks.ctaFinish")}
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}

function Farewell({ onAgain }: { onAgain: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="relative mx-auto max-w-180 px-4 py-16 sm:py-24 lg:px-10">
      <div className="flex flex-col items-center text-center">
        <p className="m-0 inline-flex items-center gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          <span aria-hidden className="inline-block h-px w-8 bg-line" />
          {t("evaluator.thanks.farewellEyebrow")}
          <span aria-hidden className="inline-block h-px w-8 bg-line" />
        </p>
        <h1
          className="m-0 mt-4 max-w-[18ch] font-display leading-none font-normal tracking-tight text-ink italic"
          style={{ fontSize: "clamp(38px, 5vw, 56px)" }}
        >
          {t("evaluator.thanks.farewellTitle")}
        </h1>
        <span aria-hidden className="mt-5 block h-0.5 w-14 bg-accent/80" />
        <p className="m-0 mt-6 max-w-[44ch] font-serif text-base leading-relaxed text-ink-mute">
          {t("evaluator.thanks.farewellLead")}
        </p>
        <Button
          type="button"
          variant="editorial-ghost"
          onClick={onAgain}
          className="mt-9 h-auto px-5 py-2.5 text-xs"
        >
          {t("evaluator.thanks.farewellAgain")}
        </Button>
      </div>
    </main>
  );
}

// Encuesta post-evaluación: pantalla intermedia entre el envío de la rúbrica y
// el agradecimiento. Opcional, pero el diseño empuja a completarla
// (completion bias: marcas I–V + contador que se llenan; el "saltar" es un link
// discreto, no un botón primario). Render inline como ThankYou/Farewell (CO-17).
function SurveyForm({
  answers,
  onChange,
  onSubmit,
  onSkip,
  submitting,
}: {
  answers: SurveyAnswers;
  onChange: (key: SurveyKey, value: string) => void;
  onSubmit: () => void;
  onSkip: () => void;
  submitting: boolean;
}) {
  const { t } = useTranslation();
  const answered = SURVEY_KEYS.filter((k) => answers[k].trim().length > 0).length;
  const total = SURVEY_KEYS.length;

  return (
    <main className="relative mx-auto max-w-190 px-4 py-10 sm:py-14 lg:px-10">
      <div className="flex flex-col items-center text-center">
        <p className="m-0 inline-flex items-center gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          <span aria-hidden className="inline-block h-px w-8 bg-line" />
          {t("evaluator.survey.eyebrow")}
          <span aria-hidden className="inline-block h-px w-8 bg-line" />
        </p>
        <h1
          className="m-0 mt-4 max-w-[20ch] font-display leading-none font-normal tracking-tight text-ink italic"
          style={{ fontSize: "clamp(34px, 4.6vw, 50px)" }}
        >
          {t("evaluator.survey.title")}
        </h1>
        <span aria-hidden className="mt-5 block h-0.5 w-14 bg-accent/80" />
        <p className="m-0 mt-5 max-w-[48ch] font-serif text-base leading-relaxed text-ink-mute">
          {t("evaluator.survey.lead")}
        </p>

        {/* contador de completado: marcas I–V que se llenan + N de total */}
        <div className="mt-7 flex flex-col items-center gap-2">
          <div className="flex items-center gap-3">
            {SURVEY_KEYS.map((k, i) => {
              const filled = answers[k].trim().length > 0;
              return (
                <span
                  key={k}
                  className={`font-display text-xl leading-none italic transition-colors ${
                    filled ? "text-accent" : "text-ink-mute/35"
                  }`}
                >
                  {toRoman(i + 1)}
                </span>
              );
            })}
          </div>
          <p
            className={`m-0 font-mono text-xxs tracking-eyebrow uppercase transition-colors ${
              answered === total ? "text-accent" : "text-ink-mute"
            }`}
          >
            {t("evaluator.survey.progress", { n: answered, total })}
          </p>
        </div>
      </div>

      <div className="mt-10 flex flex-col gap-7">
        {SURVEY_KEYS.map((k, i) => (
          <div key={k} className="flex flex-col gap-2.5">
            <label
              htmlFor={`survey-${k}`}
              className="flex items-baseline gap-3 font-serif text-base leading-normal text-ink"
            >
              <span
                aria-hidden
                className="font-mono text-xxs tracking-caps text-accent tabular-nums"
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <span>{t(`evaluator.survey.${k}`)}</span>
            </label>
            <Textarea
              id={`survey-${k}`}
              autoFocus={i === 0}
              value={answers[k]}
              onChange={(e) => onChange(k, e.target.value)}
              placeholder={t("evaluator.survey.placeholder")}
              rows={3}
              maxLength={4000}
              disabled={submitting}
              className="resize-none font-serif text-ink"
            />
          </div>
        ))}
      </div>

      <div className="mt-10 flex flex-col items-center gap-3">
        <Button
          type="button"
          variant="accent"
          onClick={onSubmit}
          disabled={submitting}
          className="group h-auto w-full max-w-105 gap-3 px-5 py-3.5 text-xs whitespace-normal"
        >
          {t("evaluator.survey.cta")}
          <span aria-hidden>›</span>
        </Button>
        <Button
          type="button"
          variant="editorial-ghost"
          onClick={onSkip}
          disabled={submitting}
          className="h-auto w-full max-w-105 px-5 py-3 text-xs"
        >
          {t("evaluator.survey.skipFull")}
        </Button>
      </div>
    </main>
  );
}

function DevPairTypeBar({
  value,
  onChange,
}: {
  value: PairTypeChoice;
  onChange: (v: PairTypeChoice) => void;
}) {
  return (
    <div className="border-b border-line bg-[color-mix(in_oklch,var(--accent)_8%,var(--bg))]">
      <div className="mx-auto flex max-w-360 items-center gap-3 px-4 py-2 font-mono text-xxs sm:px-6 lg:px-10">
        <span className="tracking-eyebrow text-ink-mute uppercase">dev · pair_type</span>
        <label className="flex items-center gap-2 text-ink">
          <span className="sr-only">pair_type</span>
          <select
            value={value}
            onChange={(e) => onChange(e.target.value as PairTypeChoice)}
            className="rounded-xs border border-line bg-bg px-2 py-1 text-ink"
          >
            {PAIR_TYPE_CHOICES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <span className="text-ink-mute">
          {value === "auto"
            ? "el runtime sortea entre 0v3 / 0v4 / 3v4"
            : `forzando ${value} (la respuesta trae debug por lado)`}
        </span>
      </div>
    </div>
  );
}

function DevSidePanel({ side, data }: { side: "A" | "B"; data: PublicPairSideDebug }) {
  return (
    <div className="rounded-xs border border-line bg-bg p-3 font-mono text-xxs leading-relaxed">
      <div className="mb-2 flex items-baseline gap-2">
        <span className="font-display text-sm text-accent italic">{side}</span>
        <span className="tracking-eyebrow text-ink-mute uppercase">mode {data.mode}</span>
      </div>
      <dl className="grid grid-cols-[120px_1fr] gap-x-3 gap-y-1 text-ink">
        <dt className="text-ink-mute">aois</dt>
        <dd>{data.interleaving_aois.length ? data.interleaving_aois.join(" · ") : "—"}</dd>
        <dt className="text-ink-mute">interleaving</dt>
        <dd>{data.interleaving_strategy ?? "—"}</dd>
        <dt className="text-ink-mute">temperature</dt>
        <dd>{data.temperature ?? "—"}</dd>
        <dt className="text-ink-mute">género / arco</dt>
        <dd>
          {data.genre ?? "—"} / {data.arc ?? "—"}
        </dd>
      </dl>
      {data.character_attributes && data.character_attributes.length > 0 && (
        <details className="mt-2" open>
          <summary className="cursor-pointer text-ink-mute">
            character_attributes ({data.character_attributes.length})
          </summary>
          <ul className="m-0 mt-1 list-none space-y-1 p-0">
            {data.character_attributes.map((c) => (
              <li key={c.name} className="text-ink">
                <span className="font-semibold">{c.name}</span> · v{c.valentia} b{c.bondad} a
                {c.astucia} m{c.maldad} c{c.carisma}
              </li>
            ))}
          </ul>
        </details>
      )}
      {data.character_descriptions && data.character_descriptions.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-ink-mute">
            character_descriptions ({data.character_descriptions.length})
          </summary>
          <ul className="m-0 mt-1 list-none space-y-1 p-0">
            {data.character_descriptions.map((c) => (
              <li key={c.name} className="text-ink">
                <span className="font-semibold">{c.name}</span>
                {c.description ? `: ${c.description}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
      <details className="mt-2">
        <summary className="cursor-pointer text-ink-mute">
          plot_effective ({data.plot_effective.length} chars)
        </summary>
        <pre className="mt-1 text-xs break-words whitespace-pre-wrap text-ink">
          {data.plot_effective}
        </pre>
      </details>
    </div>
  );
}

function DevDebugPanel({ debug }: { debug: PublicPairDebug }) {
  return (
    <section
      aria-label="Debug info de la corrida actual"
      className="rounded-xs border border-dashed border-accent/40 bg-[color-mix(in_oklch,var(--accent)_4%,var(--bg))] p-4"
    >
      <header className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="m-0 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
          dev · corrida actual
        </h3>
        <span className="font-mono text-xxs text-ink">
          pair_type=<strong>{debug.pair_type}</strong>
          {debug.preset_id ? ` · preset=${debug.preset_id}` : ""}
        </span>
      </header>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <DevSidePanel side="A" data={debug.sides.a} />
        <DevSidePanel side="B" data={debug.sides.b} />
      </div>
    </section>
  );
}

export default function EvaluatorApp() {
  const { t } = useTranslation();
  const { state, actions, presetsQuery } = useEvaluatorFlow({ isDev: IS_DEV });
  const { markConfigShown } = actions;
  const {
    phase,
    pair,
    scoresA,
    scoresB,
    surveyAnswers,
    evaluatedCount,
    selectedPresetId,
    charactersOverride,
    plotOverride,
    evalPresetSnapshot,
    pairTypeChoice,
  } = state;
  const presets = presetsQuery.data?.presets ?? [];
  const loadingPresets = presetsQuery.isPending;

  // UI-only state que no aporta valor moverlo al hook (no se necesita fuera
  // de este shell): farewell sticker, onboarding modal, confirm dialog,
  // tracking del folio activo via IntersectionObserver.
  const [farewellOpen, setFarewellOpen] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [savingSurvey, setSavingSurvey] = useState(false);
  const [activeFolio, setActiveFolio] = useState<"I" | "II" | null>("I");
  const folioARef = useRef<HTMLDivElement | null>(null);
  const folioBRef = useRef<HTMLDivElement | null>(null);

  // Lectura: tab A/B activo en mobile + flags "Lo leí" por cuento (estado UI
  // local, sin backend). Se resetean cuando llega un par nuevo.
  const [activeTab, setActiveTab] = useState<"I" | "II">("I");
  const [readA, setReadA] = useState(false);
  const [readB, setReadB] = useState(false);
  useEffect(() => {
    setActiveTab("I");
    setReadA(false);
    setReadB(false);
  }, [pair]);

  // time_init_config: la pantalla de config es visible recién cuando estamos en
  // idle sin onboarding ni farewell encima. markConfigShown es idempotente por ciclo.
  useEffect(() => {
    if (phase === "idle" && !showOnboarding && !farewellOpen) {
      markConfigShown();
    }
  }, [phase, showOnboarding, farewellOpen, markConfigShown]);

  // savingSurvey vive en este shell (no se desmonta entre evaluaciones). Sin este
  // reset, tras enviar la 1ª encuesta queda en true para siempre y la 2ª evaluación
  // muestra los textareas deshabilitados (cursor "prohibido", no deja escribir).
  useEffect(() => {
    if (phase === "survey") setSavingSurvey(false);
  }, [phase]);

  useEffect(() => {
    if (phase !== "evaluating" && phase !== "submitting") return;
    const a = folioARef.current;
    const b = folioBRef.current;
    if (!a || !b) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((x, y) => y.intersectionRatio - x.intersectionRatio)[0];
        if (visible) {
          const folio = (visible.target as HTMLElement).dataset.folio;
          if (folio === "I" || folio === "II") setActiveFolio(folio);
        }
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    observer.observe(a);
    observer.observe(b);
    return () => observer.disconnect();
  }, [phase]);

  let doneA = 0;
  let doneB = 0;
  for (const k of RUBRIC_KEYS) {
    if (scoresA[k] !== null) doneA++;
    if (scoresB[k] !== null) doneB++;
  }
  const canSubmit = phase === "evaluating" && isComplete(scoresA) && isComplete(scoresB);

  const sides: [RubricSide, RubricSide] = [
    {
      id: "a",
      letter: t("evaluator.story.shortA"),
      label: t("evaluator.story.titleA"),
      scores: scoresA,
      onScore: actions.setScoreA,
    },
    {
      id: "b",
      letter: t("evaluator.story.shortB"),
      label: t("evaluator.story.titleB"),
      scores: scoresB,
      onScore: actions.setScoreB,
    },
  ];

  function openSubmitConfirm() {
    if (!canSubmit) return;
    setConfirmSubmitOpen(true);
  }

  async function handleConfirmSubmit() {
    setConfirmSubmitOpen(false);
    await actions.submit();
  }

  function resetForAgain() {
    actions.again();
  }

  async function handleSurveySubmit() {
    setSavingSurvey(true);
    // submitSurvey siempre cierra al agradecimiento (best-effort). El flag se
    // resetea al (re)entrar a la fase "survey" (ver effect arriba): este shell no
    // se desmonta entre evaluaciones, así que no alcanza con confiar en el unmount.
    await actions.submitSurvey();
  }

  // Paso del flujo derivado del phase (sin estado nuevo) para el topbar + thread.
  // 6 pasos, espejando el prototipo: Consigna · Generando · Leer+evaluar ·
  // Encuesta · Gracias · Despedida. La despedida es phase "idle" + farewellOpen.
  const isFarewell = farewellOpen && phase === "idle";
  const stepIndex = isFarewell
    ? 5
    : phase === "generating"
      ? 1
      : phase === "evaluating" || phase === "submitting"
        ? 2
        : phase === "survey"
          ? 3
          : phase === "submitted"
            ? 4
            : 0;
  const stepKeys = ["consigna", "generando", "leer", "encuesta", "gracias", "despedida"] as const;

  return (
    <div className="min-h-screen bg-bg text-ink">
      <EvaluatorTopbar
        stepIndex={stepIndex}
        totalSteps={stepKeys.length}
        whereLabel={t(`evaluator.steps.${stepKeys[stepIndex]}`)}
        showSkip={phase === "survey"}
        onSkip={actions.skipSurvey}
      />
      {IS_DEV && <DevPairTypeBar value={pairTypeChoice} onChange={actions.setPairTypeChoice} />}

      {phase === "idle" && !farewellOpen && (
        <Landing
          presets={presets}
          loadingPresets={loadingPresets}
          selectedId={selectedPresetId}
          onSelect={actions.selectPreset}
          plotOverride={plotOverride}
          onPlotChange={actions.setPlot}
          charactersOverride={charactersOverride}
          onCharactersChange={actions.setCharacters}
          onStart={() => void actions.requestPair()}
        />
      )}

      {phase === "generating" && <EvaluatorGenerating />}

      {phase === "survey" && pair && (
        <SurveyForm
          answers={surveyAnswers}
          onChange={actions.setSurveyAnswer}
          onSubmit={() => void handleSurveySubmit()}
          onSkip={actions.skipSurvey}
          submitting={savingSurvey}
        />
      )}

      {phase === "submitted" && (
        <ThankYou
          count={evaluatedCount}
          goal={SESSION_GOAL}
          onAgain={resetForAgain}
          onFinish={() => {
            resetForAgain();
            setFarewellOpen(true);
          }}
        />
      )}

      {farewellOpen && phase === "idle" && <Farewell onAgain={() => setFarewellOpen(false)} />}

      {(phase === "evaluating" || phase === "submitting") && pair && (
        <main className="mx-auto flex max-w-360 flex-col gap-8 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
          <FolioRail
            activeFolio={activeFolio}
            doneA={doneA}
            doneB={doneB}
            total={RUBRIC_KEYS.length}
          />
          <ConsignaRefcon preset={evalPresetSnapshot} />
          {IS_DEV && <PresetContextBar preset={evalPresetSnapshot} />}

          {IS_DEV && pair.debug && <DevDebugPanel debug={pair.debug} />}

          <section aria-labelledby="stories-heading" className="flex flex-col gap-4">
            <header>
              <p className="m-0 inline-flex items-center gap-3 font-mono text-xxs tracking-eyebrow text-ink-mute uppercase">
                <span aria-hidden className="inline-block h-px w-6 bg-accent" />
                {t("evaluator.story.eyebrow")}
              </p>
              <h2
                id="stories-heading"
                className="m-0 mt-2 font-display leading-none font-normal tracking-tight text-ink italic"
                style={{ fontSize: "clamp(22px, 3vw, 30px)" }}
              >
                {t("evaluator.story.sectionTitle")}
              </h2>
              <p className="m-0 mt-1 font-serif text-sm leading-normal text-ink-soft italic">
                {t("evaluator.story.sectionSub")}
              </p>
            </header>

            {/* tabs A/B: solo en mobile (en desktop se ven los dos lado a lado) */}
            <SegmentedToggle
              role="tablist"
              aria-label={t("evaluator.story.tabsLabel")}
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: "I", label: `I · ${t("evaluator.story.titleA")}` },
                { value: "II", label: `II · ${t("evaluator.story.titleB")}` },
              ]}
              className="self-center lg:hidden"
            />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div
                ref={folioARef}
                data-folio="I"
                className={activeTab === "I" ? "" : "hidden lg:block"}
              >
                <StoryCard
                  folio="I"
                  title={t("evaluator.story.titleA")}
                  text={pair.story_a.text}
                  read={readA}
                  onToggleRead={() => setReadA((v) => !v)}
                />
              </div>
              <div
                ref={folioBRef}
                data-folio="II"
                className={activeTab === "II" ? "" : "hidden lg:block"}
              >
                <StoryCard
                  folio="II"
                  title={t("evaluator.story.titleB")}
                  text={pair.story_b.text}
                  read={readB}
                  onToggleRead={() => setReadB((v) => !v)}
                />
              </div>
            </div>
          </section>

          <section aria-labelledby="rubric-heading" className="flex flex-col gap-4">
            <header>
              <h2
                id="rubric-heading"
                className="m-0 font-display leading-none font-normal tracking-tight text-ink italic"
                style={{ fontSize: "clamp(22px, 3vw, 30px)" }}
              >
                {t("evaluator.rubric.title")}
              </h2>
              <p className="m-0 mt-1 font-serif text-sm leading-normal text-ink-mute">
                {t("evaluator.rubric.subtitle")}
              </p>
            </header>

            <EvaluatorRubric sides={sides} disabled={phase === "submitting"} />

            <SendBar
              done={doneA + doneB}
              total={RUBRIC_KEYS.length * 2}
              canSubmit={canSubmit}
              submitting={phase === "submitting"}
              onSubmit={openSubmitConfirm}
            />
          </section>
        </main>
      )}

      <DialogPrimitive.Root open={confirmSubmitOpen} onOpenChange={setConfirmSubmitOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0, 0, 0, 0.6)",
              zIndex: 1000,
            }}
          />
          <DialogPrimitive.Content
            style={{
              position: "fixed",
              top: "50%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              zIndex: 1001,
              width: "calc(100vw - 2rem)",
              maxWidth: "28rem",
              maxHeight: "calc(100dvh - 2rem)",
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
            }}
            className="rounded-md border border-line bg-bg text-ink shadow-2xl"
          >
            <div className="space-y-2 border-b border-line/60 bg-bg-sunk/40 px-5 pt-6 pb-3 sm:px-6 sm:pt-7">
              <DialogPrimitive.Title className="pr-8 font-display text-xl font-normal tracking-tight text-ink italic sm:text-2xl">
                {t("evaluator.rubric.confirmTitle")}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="m-0 font-serif text-sm leading-relaxed text-ink-mute">
                {t("evaluator.rubric.confirmLead")}
              </DialogPrimitive.Description>
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-line/40 bg-bg px-5 py-4 sm:flex-row sm:justify-end sm:gap-3 sm:px-6">
              <Button
                type="button"
                variant="editorial-ghost"
                className="h-auto w-full rounded-sm px-5 py-2.5 text-xs tracking-eyebrow text-ink sm:w-auto"
                onClick={() => setConfirmSubmitOpen(false)}
              >
                {t("evaluator.rubric.confirmBack")}
              </Button>
              <Button
                type="button"
                variant="accent"
                disabled={phase !== "evaluating"}
                className="h-auto w-full rounded-sm px-6 py-2.5 text-xs tracking-eyebrow text-bg transition-colors disabled:opacity-40 sm:w-auto"
                onClick={() => void handleConfirmSubmit()}
              >
                {t("evaluator.rubric.confirmSend")}
              </Button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <HelpFab onOpen={() => setShowOnboarding(true)} />
      <OnboardingFlow open={showOnboarding} onClose={() => setShowOnboarding(false)} />
    </div>
  );
}
