// Carga resiliente de chunks de ruta (lazy import()).
//
// Un import() de chunk puede fallar por dos motivos:
//   1) el browser canceló el fetch (cambio de pestaña) → un reintento lo resuelve.
//   2) el chunk quedó stale tras un deploy: el index.html viejo referencia un
//      hash que ya no existe → 404. Recargar trae el index.html fresco (servido
//      `no-cache`) con los hashes nuevos.
//
// Estrategia: reintentar una vez; si sigue fallando, recargar la página una sola
// vez (guardado por timestamp en sessionStorage para no entrar en loop si el
// chunk realmente no existe).

// ─────────────────────────────────────────────────────────────────────────────
// LIB · carga resiliente de chunks
// ─────────────────────────────────────────────────────────────────────────────

const RELOAD_KEY = "tesis:chunkReloadAt";
const RELOAD_COOLDOWN_MS = 10_000;

export async function importRoute<T>(factory: () => Promise<T>): Promise<T> {
  try {
    return await factory();
  } catch {
    try {
      return await factory();
    } catch (err) {
      maybeReloadForStaleChunk();
      throw err;
    }
  }
}

function maybeReloadForStaleChunk(): void {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? "0");
    const now = Date.now();
    // Si ya recargamos hace poco y sigue fallando, el chunk no está stale sino
    // genuinamente ausente: no recargar (dejá que caiga al RouteErrorBoundary).
    if (now - last < RELOAD_COOLDOWN_MS) return;
    sessionStorage.setItem(RELOAD_KEY, String(now));
    window.location.reload();
  } catch {
    /* sessionStorage no disponible: no recargar para no arriesgar un loop */
  }
}
