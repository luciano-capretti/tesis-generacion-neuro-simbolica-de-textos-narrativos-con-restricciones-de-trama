import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AlertTriangle, Cpu, GitCompareArrows, Library } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "@/api/client";
import type { EvaluatorBalanceState } from "@/types/api";
import { useEvaluatorBalance } from "@/api/queries/admin";
import {
  useUpdateEvaluatorBalance,
  type EvaluatorBalanceUpdatePayload,
} from "@/api/mutations/admin";

import { Panel } from "../_components/Panel";
import { DimensionCard } from "./parts/DimensionCard";

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN · EvaluatorBalance
// ─────────────────────────────────────────────────────────────────────────────

type DimKey = "presets" | "pair_types" | "models";
const DIMS: readonly DimKey[] = ["presets", "pair_types", "models"] as const;
// `current` usa keys singulares; `targets`/`options`, plurales.
const CURRENT_KEY: Record<DimKey, keyof EvaluatorBalanceState["current"]> = {
  presets: "preset",
  pair_types: "pair_type",
  models: "model",
};
const SUM_TOLERANCE = 1;

// Config de cada sub-tab/dimensión (ícono + label i18n + si lleva barra apilada).
const DIM_TABS: {
  dim: DimKey;
  labelKey: "presets" | "pairTypes" | "models";
  icon: ReactNode;
  showStackedBar: boolean;
}[] = [
  {
    dim: "presets",
    labelKey: "presets",
    icon: <Library className="size-3.5" />,
    showStackedBar: true,
  },
  {
    dim: "pair_types",
    labelKey: "pairTypes",
    icon: <GitCompareArrows className="size-3.5" />,
    showStackedBar: true,
  },
  { dim: "models", labelKey: "models", icon: <Cpu className="size-3.5" />, showStackedBar: true },
];

interface DimState {
  enabled: boolean;
  values: Record<string, number>;
}
type FormState = Record<DimKey, DimState>;

function uniformValues(options: string[]): Record<string, number> {
  const n = options.length;
  if (n === 0) return {};
  const base = Math.round(100 / n);
  const out: Record<string, number> = {};
  // El último absorbe el resto del redondeo para que sume 100.
  options.forEach((o, i) => {
    out[o] = i === n - 1 ? 100 - base * (n - 1) : base;
  });
  return out;
}

function normalizeValues(
  values: Record<string, number>,
  options: string[],
): Record<string, number> {
  const sum = options.reduce((acc, o) => acc + (values[o] ?? 0), 0);
  if (sum <= 0) return uniformValues(options);
  const out: Record<string, number> = {};
  let acc = 0;
  options.forEach((o, i) => {
    if (i === options.length - 1) {
      out[o] = Math.max(0, 100 - acc);
    } else {
      const v = Math.round(((values[o] ?? 0) / sum) * 100);
      out[o] = v;
      acc += v;
    }
  });
  return out;
}

function buildDim(targets: Record<string, number> | null, options: string[]): DimState {
  if (targets && Object.keys(targets).length > 0) {
    const values: Record<string, number> = {};
    options.forEach((o) => {
      values[o] = Math.round(targets[o] ?? 0);
    });
    return { enabled: true, values };
  }
  return { enabled: false, values: uniformValues(options) };
}

function buildForm(data: EvaluatorBalanceState): FormState {
  return {
    presets: buildDim(data.targets.presets, data.options.presets),
    pair_types: buildDim(data.targets.pair_types, data.options.pair_types),
    models: buildDim(data.targets.models, data.options.models),
  };
}

function dimSumValid(dim: DimState, options: string[]): boolean {
  if (!dim.enabled) return true;
  const sum = options.reduce((acc, o) => acc + Math.round(dim.values[o] ?? 0), 0);
  return Math.abs(sum - 100) <= SUM_TOLERANCE;
}

export default function EvaluatorBalance() {
  const { t } = useTranslation();
  const query = useEvaluatorBalance();
  const mutation = useUpdateEvaluatorBalance();
  const [form, setForm] = useState<FormState | null>(null);

  const data = query.data;

  useEffect(() => {
    if (data && !form) setForm(buildForm(data));
  }, [data, form]);

  useEffect(() => {
    if (query.error) {
      toast.error(
        query.error instanceof ApiError ? query.error.detail : t("admin.balance.loadError"),
      );
    }
  }, [query.error, t]);

  const allValid = useMemo(() => {
    if (!form || !data) return false;
    return DIMS.every((dim) => dimSumValid(form[dim], data.options[dim]));
  }, [form, data]);

  const customCount = useMemo(
    () => (form ? DIMS.filter((dim) => form[dim].enabled).length : 0),
    [form],
  );

  const [activeTab, setActiveTab] = useState<DimKey>("presets");

  const dimInvalid = (dim: DimKey) =>
    Boolean(form && data && !dimSumValid(form[dim], data.options[dim]));

  const updateDim = (dim: DimKey, next: Partial<DimState>) => {
    setForm((prev) => (prev ? { ...prev, [dim]: { ...prev[dim], ...next } } : prev));
  };

  const handleChange = (dim: DimKey, option: string, value: number) => {
    setForm((prev) =>
      prev
        ? { ...prev, [dim]: { ...prev[dim], values: { ...prev[dim].values, [option]: value } } }
        : prev,
    );
  };

  const handleNormalize = (dim: DimKey) => {
    if (!data) return;
    updateDim(dim, { values: normalizeValues(form?.[dim].values ?? {}, data.options[dim]) });
  };

  const handleEqualize = (dim: DimKey) => {
    if (!data) return;
    updateDim(dim, { values: uniformValues(data.options[dim]) });
  };

  const handleSave = () => {
    if (!form) return;
    const payload: EvaluatorBalanceUpdatePayload = {
      presets: form.presets.enabled ? form.presets.values : null,
      pair_types: form.pair_types.enabled ? form.pair_types.values : null,
      models: form.models.enabled ? form.models.values : null,
    };
    mutation.mutate(payload, {
      onSuccess: (fresh) => {
        setForm(buildForm(fresh));
        toast.success(t("admin.balance.saved"));
      },
      onError: (err) => {
        toast.error(err instanceof ApiError ? err.detail : t("admin.balance.saveError"));
      },
    });
  };

  const renderCard = (
    dim: DimKey,
    labelKey: "presets" | "pairTypes" | "models",
    icon: ReactNode,
    showStackedBar: boolean,
  ) => {
    if (!data || !form) return null;
    return (
      <DimensionCard
        title={t(`admin.balance.dim.${labelKey}` as const)}
        description={t(`admin.balance.desc.${labelKey}` as const)}
        icon={icon}
        showStackedBar={showStackedBar}
        options={data.options[dim]}
        values={form[dim].values}
        currentCounts={data.current[CURRENT_KEY[dim]]}
        enabled={form[dim].enabled}
        onToggleEnabled={(enabled) => updateDim(dim, { enabled })}
        onChange={(option, value) => handleChange(dim, option, value)}
        onNormalize={() => handleNormalize(dim)}
        onEqualize={() => handleEqualize(dim)}
      />
    );
  };

  return (
    <div className="mx-auto max-w-4xl">
      <Panel
        eyebrow={t("admin.balance.eyebrow")}
        title={
          <>
            {t("admin.balance.titlePart1")} <em>{t("admin.balance.titlePart2")}</em>
          </>
        }
        meta={t("admin.balance.mustSum")}
      >
        {query.isLoading || !form || !data ? (
          <p className="text-sm text-ink-mute">{t("admin.balance.loading")}</p>
        ) : (
          <div className="space-y-6">
            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as DimKey)}>
              <TabsList className="bg-surface">
                {DIM_TABS.map(({ dim, labelKey, icon }) => (
                  <TabsTrigger
                    key={dim}
                    value={dim}
                    className="gap-2 data-[state=active]:bg-ink data-[state=active]:text-bg data-[state=active]:shadow-none"
                  >
                    {icon}
                    {t(`admin.balance.tab.${labelKey}` as const)}
                    {form[dim].enabled &&
                      (dimInvalid(dim) ? (
                        <AlertTriangle
                          className="size-3 text-danger"
                          aria-label={t("admin.balance.tabInvalid")}
                        />
                      ) : (
                        <span
                          aria-hidden
                          className="size-1.5 rounded-full bg-accent"
                          title={t("admin.balance.tabCustom")}
                        />
                      ))}
                  </TabsTrigger>
                ))}
              </TabsList>

              {DIM_TABS.map(({ dim, labelKey, icon, showStackedBar }) => (
                <TabsContent key={dim} value={dim} className="mt-5">
                  {renderCard(dim, labelKey, icon, showStackedBar)}
                </TabsContent>
              ))}
            </Tabs>

            <div className="flex items-center gap-3 border-t border-line pt-4">
              <span className="font-mono text-xs tracking-wider text-ink-mute uppercase">
                {t("admin.balance.summary", { n: customCount, total: DIMS.length })}
              </span>
              {!allValid && (
                <span className="text-xs text-danger">{t("admin.balance.invalidSums")}</span>
              )}
              <Button
                onClick={handleSave}
                disabled={!allValid || mutation.isPending}
                className="ml-auto"
              >
                {mutation.isPending ? t("admin.balance.saving") : t("admin.balance.save")}
              </Button>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
