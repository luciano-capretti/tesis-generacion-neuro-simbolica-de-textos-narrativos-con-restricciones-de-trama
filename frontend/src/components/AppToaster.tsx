import { Toaster } from "sonner";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · AppToaster
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Toasts globales (Sonner, patrón shadcn). Éxito en verde; error con borde suave.
 */
export function AppToaster() {
  return (
    <Toaster
      position="top-center"
      offset={16}
      gap={10}
      richColors={false}
      closeButton
      toastOptions={{
        duration: 2800,
        classNames: {
          toast: "z-[300] rounded-md border shadow-md backdrop-blur-[2px]",
          success:
            "!bg-[oklch(0.96_0.04_150)] !border-[oklch(0.55_0.12_150/.35)] !text-[oklch(0.42_0.055_152)]",
          error: "!bg-[oklch(0.99_0.01_25)] !border-[oklch(0.55_0.12_25/.22)] !text-red-900",
        },
      }}
    />
  );
}
