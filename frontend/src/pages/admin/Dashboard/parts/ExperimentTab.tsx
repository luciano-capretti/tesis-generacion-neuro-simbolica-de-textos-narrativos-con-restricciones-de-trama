import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError } from "@/api/client";
import {
  useAdminExperimentDimensions,
  useAdminExperimentWinRate,
  type DimensionBy,
} from "@/api/queries/admin";

import { NAV_LIST, NAV_TRIGGER } from "../shared";
import { WinRateChart } from "./experiment/WinRateChart";
import { DimensionChart } from "./experiment/DimensionChart";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · ExperimentTab
// ─────────────────────────────────────────────────────────────────────────────

const BY_OPTIONS: DimensionBy[] = ["mode", "method", "strategy", "model"];

/**
 * Tab "Experimento" — resultados del piloto: win-rate head-to-head + promedios
 * por dimensión, con toggle del eje de agrupación (modo / método / estrategia /
 * modelo).
 */
export function ExperimentTab() {
  const { t } = useTranslation();
  const [by, setBy] = useState<DimensionBy>("mode");

  const winRateQ = useAdminExperimentWinRate();
  const dimsQ = useAdminExperimentDimensions(by);

  useEffect(() => {
    const err = winRateQ.error ?? dimsQ.error;
    if (err) toast.error(err instanceof ApiError ? err.detail : t("admin.loadError"));
  }, [winRateQ.error, dimsQ.error, t]);

  const groupByToggle = (
    <Tabs value={by} onValueChange={(v) => setBy(v as DimensionBy)}>
      <TabsList className={NAV_LIST}>
        {BY_OPTIONS.map((opt) => (
          <TabsTrigger key={opt} value={opt} className={NAV_TRIGGER}>
            {t(`admin.experiment.by.${opt}` as const)}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );

  return (
    <div className="space-y-6">
      <WinRateChart data={winRateQ.data ?? null} loading={winRateQ.isLoading} />
      <DimensionChart
        data={dimsQ.data ?? null}
        loading={dimsQ.isLoading}
        headerEnd={groupByToggle}
      />
    </div>
  );
}
