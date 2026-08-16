import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · HelpFab
// ─────────────────────────────────────────────────────────────────────────────

interface HelpFabProps {
  onOpen: () => void;
}

export function HelpFab({ onOpen }: HelpFabProps) {
  const { t } = useTranslation();
  return (
    <Button
      type="button"
      variant="fab"
      size="icon"
      onClick={onOpen}
      aria-label={t("evaluator.help.fab")}
      className="fixed right-4 bottom-4 z-40 h-11 w-11 text-lg sm:right-6 sm:bottom-6"
    >
      ?
    </Button>
  );
}
