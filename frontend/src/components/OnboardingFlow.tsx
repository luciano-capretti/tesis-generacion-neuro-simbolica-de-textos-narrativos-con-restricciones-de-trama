import { useEffect, useState } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · OnboardingFlow
// ─────────────────────────────────────────────────────────────────────────────

const FLOW_VERSION = "v1";
// `?v=${FLOW_VERSION}` rompe el cache del browser cuando publicamos una versión
// nueva del onboarding: basta con bumpear FLOW_VERSION (v2 → v3) para que los
// evaluadores reciban el HTML/CSS/JS actualizado en vez del cacheado.
const VIDEO_SRC_DESKTOP = `/onboarding/bienvenida.html?v=${FLOW_VERSION}`;
const VIDEO_SRC_MOBILE = `/onboarding/bienvenida-mobile.html?v=${FLOW_VERSION}`;
const MOBILE_QUERY = "(max-width: 768px), (orientation: portrait) and (max-width: 1024px)";

function pickSrc(): string {
  if (typeof window === "undefined") return VIDEO_SRC_DESKTOP;
  try {
    return window.matchMedia(MOBILE_QUERY).matches ? VIDEO_SRC_MOBILE : VIDEO_SRC_DESKTOP;
  } catch {
    return VIDEO_SRC_DESKTOP;
  }
}

interface OnboardingFlowProps {
  open: boolean;
  onClose: () => void;
}

export function OnboardingFlow({ open, onClose }: OnboardingFlowProps) {
  // Recalculamos la URL cada vez que se abre el onboarding por si el viewport
  // cambió (rotación de dispositivo, resize del browser, etc.).
  const [src, setSrc] = useState<string>(() => pickSrc());

  useEffect(() => {
    if (!open) return;
    setSrc(pickSrc());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handler(e: MessageEvent) {
      const data = e.data;
      if (data && typeof data === "object" && data.type === "onboarding:close") {
        onClose();
      }
    }
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-bg"
      role="dialog"
      aria-modal="true"
      aria-label="Onboarding del evaluador"
    >
      <iframe
        src={src}
        title="Bienvenida"
        className="block h-full w-full border-0"
        allow="autoplay"
      />
    </div>
  );
}
