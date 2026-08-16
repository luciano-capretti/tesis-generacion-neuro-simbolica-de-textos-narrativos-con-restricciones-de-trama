import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";

import { ApiError } from "@/api/client";
import {
  useAdminSystemFailures,
  useAdminSystemLatency,
  useAdminSystemTokens,
} from "@/api/queries/admin";

import { ActivityTab } from "./ActivityTab";
import { EndpointsTab } from "./EndpointsTab";
import { TokensChart } from "./system/TokensChart";
import { FailureRate } from "./system/FailureRate";
import { LatencyTable } from "./system/LatencyTable";

// ─────────────────────────────────────────────────────────────────────────────
// DASHBOARD · SystemTab
// ─────────────────────────────────────────────────────────────────────────────

interface SystemTabProps {
  /** `true` cuando este tab está visible — habilita el polling de Actividad. */
  activityActive: boolean;
  activityPulse: string | null;
  onActivityPulseConsumed: () => void;
}

/**
 * Tab "Sistema" — salud técnica (tokens, fallos/refusals, latencia) + la
 * auditoría operativa que antes eran tabs sueltos (Endpoints + Actividad).
 */
export function SystemTab({
  activityActive,
  activityPulse,
  onActivityPulseConsumed,
}: SystemTabProps) {
  const { t } = useTranslation();
  const tokensQ = useAdminSystemTokens(30);
  const failuresQ = useAdminSystemFailures();
  const latencyQ = useAdminSystemLatency();

  useEffect(() => {
    const err = tokensQ.error ?? failuresQ.error ?? latencyQ.error;
    if (err) toast.error(err instanceof ApiError ? err.detail : t("admin.loadError"));
  }, [tokensQ.error, failuresQ.error, latencyQ.error, t]);

  return (
    <div className="space-y-6">
      <TokensChart data={tokensQ.data ?? null} loading={tokensQ.isLoading} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FailureRate data={failuresQ.data ?? null} loading={failuresQ.isLoading} />
        <LatencyTable data={latencyQ.data ?? null} loading={latencyQ.isLoading} />
      </div>
      <EndpointsTab />
      <ActivityTab
        active={activityActive}
        pulseQuery={activityPulse}
        onPulseConsumed={onActivityPulseConsumed}
      />
    </div>
  );
}
