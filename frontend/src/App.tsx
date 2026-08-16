import { createBrowserRouter, Navigate, RouterProvider } from "react-router-dom";
import { RequireAdmin, RequireAuth, RootLayout, RouteErrorBoundary } from "./components";
import { AppLayout } from "./components/layout";
import { AppProviders } from "./providers/AppProviders";
import { importRoute } from "./lib/lazyRoute";
import Home from "./pages/Home";
import Acceso from "./pages/Acceso";
import EvaluatorApp from "./pages/EvaluatorApp";
import "./index.css";

// ─────────────────────────────────────────────────────────────────────────────
// APP · router + rutas
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Data router (RouterProvider) es necesario para useBlocker en MisGeneraciones / Evaluacion.
 * BrowserRouter no provee DataRouterContext → invariante en runtime y pantalla en blanco.
 *
 * `lazy` carga el chunk al navegar a la ruta por primera vez. `Home` y `Acceso` quedan
 * eager porque son landings frecuentes (y Home es la ruta raíz tras login).
 */
const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      { path: "/", element: <EvaluatorApp /> },
      { path: "/login", element: <Acceso /> },
      { path: "/registro", element: <Acceso /> },
      {
        element: <RequireAuth />,
        children: [
          {
            // Layout route: monta el shell (PageShell + Header + Footer) una sola
            // vez para todas las rutas autenticadas; cada página renderiza solo su
            // contenido en el <Outlet/>.
            element: <AppLayout />,
            children: [
              { path: "/dashboard", element: <Home /> },
              {
                path: "/mis-generaciones/:generationId",
                lazy: async () => ({
                  Component: (await importRoute(() => import("./pages/MisGeneraciones/Detail"))).default,
                }),
              },
              {
                path: "/mis-generaciones",
                lazy: async () => ({
                  Component: (await importRoute(() => import("./pages/MisGeneraciones"))).default,
                }),
              },
              {
                path: "/requerimiento",
                lazy: async () => ({ Component: (await importRoute(() => import("./pages/Requerimiento"))).default }),
              },
              {
                path: "/cuenta/contrasena",
                lazy: async () => ({
                  Component: (await importRoute(() => import("./pages/CambiarContrasena"))).default,
                }),
              },
              {
                path: "/evaluadores",
                lazy: async () => ({ Component: (await importRoute(() => import("./pages/Evaluadores"))).default }),
              },
              {
                path: "/evaluacion",
                lazy: async () => ({ Component: (await importRoute(() => import("./pages/Evaluacion"))).default }),
              },
              {
                path: "/documentacion",
                lazy: async () => ({ Component: (await importRoute(() => import("./pages/Documentacion"))).default }),
              },
              {
                element: <RequireAdmin />,
                children: [
                  {
                    path: "/admin",
                    lazy: async () => ({
                      Component: (await importRoute(() => import("./pages/admin/Dashboard"))).default,
                    }),
                  },
                  {
                    path: "/admin/users/:userId",
                    lazy: async () => ({
                      Component: (await importRoute(() => import("./pages/admin/UserDetail"))).default,
                    }),
                  },
                  {
                    path: "/admin/stories/:generationId",
                    lazy: async () => ({
                      Component: (await importRoute(() => import("./pages/admin/StoryDetail"))).default,
                    }),
                  },
                  // Pares y Balanceo viven ahora como tabs del shell (/admin).
                  // Las rutas viejas redirigen para no romper deep-links.
                  { path: "/admin/pairs", element: <Navigate to="/admin?tab=pairs" replace /> },
                  {
                    path: "/admin/evaluator-balance",
                    element: <Navigate to="/admin?tab=balance" replace />,
                  },
                  {
                    path: "/admin/pairs/:pairId",
                    lazy: async () => ({
                      Component: (await importRoute(() => import("./pages/admin/PairDetail"))).default,
                    }),
                  },
                ],
              },
            ],
          },
        ],
      },
      // 404 → mandar al evaluador público (raíz). `replace` evita que la URL
      // mala quede en el history. `RouteErrorBoundary` sigue cubriendo errores
      // reales de render via `errorElement` arriba.
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

export default function App() {
  return (
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  );
}
