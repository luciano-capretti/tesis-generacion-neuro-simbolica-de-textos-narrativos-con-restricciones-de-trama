/**
 * Paths del router de la app, tipadas. Evita strings sueltos en `<Link>`,
 * `<Navigate>` y `useNavigate(...)` repartidos por el código.
 *
 * Uso:
 *   <Link to={ROUTES.dashboard}>...</Link>
 *   navigate(ROUTES.admin.userDetail(userId))
 *
 * Las rutas con parámetros son funciones que retornan el path final.
 * Los PRs 4-8 migran usos progresivamente; no se fuerza la migración en PR 1.
 */

// ─────────────────────────────────────────────────────────────────────────────
// CONSTANTS · rutas del router
// ─────────────────────────────────────────────────────────────────────────────

export const ROUTES = {
  evaluator: "/",
  login: "/login",
  registro: "/registro",
  dashboard: "/dashboard",
  requerimiento: "/requerimiento",
  cambiarContrasena: "/cuenta/contrasena",
  misGeneraciones: "/mis-generaciones",
  misGeneracionesDetail: (generationId: string) => `/mis-generaciones/${generationId}`,
  evaluacion: "/evaluacion",
  evaluadores: "/evaluadores",
  documentacion: "/documentacion",
  admin: {
    root: "/admin",
    userDetail: (userId: string) => `/admin/users/${userId}`,
    storyDetail: (generationId: string) => `/admin/stories/${generationId}`,
    pairs: "/admin/pairs",
    pairDetail: (pairId: string) => `/admin/pairs/${pairId}`,
    evaluatorBalance: "/admin/evaluator-balance",
  },
} as const;
