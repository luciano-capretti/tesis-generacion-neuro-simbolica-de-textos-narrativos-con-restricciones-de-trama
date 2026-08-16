import { Outlet } from "react-router-dom";
import { TopProgressBar } from "./TopProgressBar";
import { ViewTransitionsLinks } from "./ViewTransitionsLinks";
import { CommandPalette } from "./CommandPalette";

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT · RootLayout
// ─────────────────────────────────────────────────────────────────────────────

export function RootLayout() {
  return (
    <>
      <TopProgressBar />
      <ViewTransitionsLinks />
      <CommandPalette />
      <Outlet />
    </>
  );
}
