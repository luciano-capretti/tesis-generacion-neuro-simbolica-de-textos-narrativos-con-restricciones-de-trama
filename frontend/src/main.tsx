import React, { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import ReactDOM from "react-dom";
import "./i18n";
import "./index.css";
import App from "./App.tsx";

// ─────────────────────────────────────────────────────────────────────────────
// MAIN · bootstrap del SPA
// ─────────────────────────────────────────────────────────────────────────────

// Vite emite `vite:preloadError` cuando falla un import dinámico — pasa
// típicamente al cambiar de pestaña (el browser pausa fetches) o tras un
// deploy con hashes nuevos. En vez de mostrar el ErrorBoundary
// "se interrumpió la carga", mandamos al usuario a Home, que está en el
// chunk inicial y nunca falla. preventDefault evita el unhandled rejection.
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  if (window.location.pathname !== "/") {
    window.location.replace("/");
  }
});

if (import.meta.env.DEV) {
  console.info(
    "[frontend] UI “Taller de cuentos” · rutas: /, /requerimiento, /evaluacion, /documentacion. Si ves Chat/Playground, cerrá otras pestañas o otra carpeta del proyecto.",
  );

  // Carga axe solo en desarrollo y con VITE_AXE=true para no correrlo en cada dev session.
  if (import.meta.env.VITE_AXE === "true") {
    void import("@axe-core/react").then((axe) => {
      axe.default(React, ReactDOM, 1000, {});
      console.info("[a11y] axe-core iniciado — los issues aparecen en la consola.");
    });
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
