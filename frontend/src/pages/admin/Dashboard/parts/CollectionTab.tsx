import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import { useAdminCollectionEvaluators, useAdminCollectionFunnel } from "@/api/queries/admin";

import { FunnelByPairType, FunnelLedger } from "./collection/FunnelCards";
import { EvaluatorStats, EvaluatorTimes } from "./collection/EvaluatorTimes";
import { SurveyList } from "./collection/SurveyList";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · CollectionTab
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tab "Recolección" — salud de la captura de datos: embudo creados/evaluados,
 * evaluadores + tiempo dedicado, encuesta. Pares y Balanceo viven como tabs
 * hermanas del shell (ya no se enlazan desde acá).
 */
export function CollectionTab() {
  const { t } = useTranslation();
  const funnelQ = useAdminCollectionFunnel();
  const evaluatorsQ = useAdminCollectionEvaluators();

  useEffect(() => {
    const err = funnelQ.error ?? evaluatorsQ.error;
    if (err) toast.error(err instanceof ApiError ? err.detail : t("admin.loadError"));
  }, [funnelQ.error, evaluatorsQ.error, t]);

  const funnel = funnelQ.data ?? null;
  const evaluators = evaluatorsQ.data ?? null;

  return (
    <div className="space-y-6">
      <FunnelLedger data={funnel} loading={funnelQ.isLoading} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FunnelByPairType data={funnel} loading={funnelQ.isLoading} />
        <EvaluatorTimes data={evaluators} loading={evaluatorsQ.isLoading} />
      </div>
      <EvaluatorStats data={evaluators} loading={evaluatorsQ.isLoading} />
      <SurveyList />
    </div>
  );
}
