// GENERATED — NO EDITAR.
// Regenerar con: pnpm codegen
// Source: http://127.0.0.1:8000/openapi.json

export interface paths {
    "/api/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Health
         * @description Healthcheck. DB check con `SELECT 1`.
         *
         *     Devuelve 200 si DB responde; 503 si falla. Railway/Docker leen el status
         *     code — no el body — así que la degradación se ve al instante.
         */
        get: operations["health_api_health_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/registration": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Registration Status */
        get: operations["registration_status_api_auth_registration_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/register": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Register */
        post: operations["register_api_auth_register_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Login */
        post: operations["login_api_auth_login_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/change-password": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Change Password */
        post: operations["change_password_api_auth_change_password_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Logout */
        post: operations["logout_api_auth_logout_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Api Me */
        get: operations["api_me_api_me_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/config": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Ui Config */
        get: operations["ui_config_api_config_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/options": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Options */
        get: operations["list_options_api_options_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/experiments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Experiment Payloads */
        get: operations["list_experiment_payloads_api_experiments_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/aois": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List Aois */
        get: operations["list_aois_api_aois_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/public/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Health */
        get: operations["health_api_public_health_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/public/presets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Presets
         * @description Lista de presets filtrada (sin AOIs, temperatura, interleaving, genre).
         *
         *     Endpoint cacheable: la lista cambia solo cuando se edita
         *     `interleaving_experiments.json`. El balanceo por uso vive en
         *     `/presets/next` para no invalidar este cache. Mantiene `next_preset_id`
         *     como `None` por compat con clientes antiguos que aun esperan el campo;
         *     el balanceo real se consulta en el endpoint dedicado.
         */
        get: operations["get_presets_api_public_presets_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/public/presets/next": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Next Preset
         * @description Reserva (balanceada) la terna del próximo evaluador y devuelve el preset.
         *
         *     Bajo un advisory lock elige preset/pair_type/modelo empujando la distribución
         *     hacia los targets de admin, inserta una reserva con TTL (para que requests
         *     concurrentes o usuarios ociosos no reciban lo mismo) y devuelve el
         *     `reservation_id` + el `preset_id` a precargar. Re-pedido en cada mount.
         *
         *     Devuelve `{reservation_id, preset_id, next_preset_id}` (`next_preset_id ==
         *     preset_id`, compat). Nulls si no hay presets/pool o si la DB no responde
         *     (el FE cae a random local).
         */
        get: operations["get_next_preset_api_public_presets_next_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/public/pairs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create Pair */
        post: operations["create_pair_api_public_pairs_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/public/pairs/{pair_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read Pair */
        get: operations["read_pair_api_public_pairs__pair_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/public/pairs/{pair_id}/evaluation": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Submit Evaluation */
        post: operations["submit_evaluation_api_public_pairs__pair_id__evaluation_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/public/pairs/{pair_id}/survey": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Submit Survey
         * @description Encuesta post-evaluación: 3 respuestas de texto, todas opcionales.
         *
         *     Guardado independiente del submit de scores; se cuelga de la
         *     `PairEvaluation` del par (404 si no fue evaluado antes).
         */
        post: operations["submit_survey_api_public_pairs__pair_id__survey_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/evaluator-presets": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Evaluator Presets
         * @description Presets para seedear el form de /evaluadores y /requerimiento.
         *
         *     Devuelve los 3 plots unicos del JSON de interleaving (dedup por plot)
         *     con plot + characters + interleaving_aois. Detras de auth porque
         *     expone los `interleaving_aois` del setup experimental — el flujo
         *     publico /api/public/presets blinda esos campos para no contaminar
         *     al evaluador anonimo.
         */
        get: operations["get_evaluator_presets_api_evaluator_presets_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/story": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Generate Story
         * @description Generacion sincrona (legacy). Bloquea al worker hasta que OpenAI
         *     responde. Preferir `POST /api/story/jobs` en clientes nuevos.
         */
        post: operations["generate_story_api_story_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/story/jobs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Create Story Job
         * @description Crea un job asincrono de generacion y devuelve `{job_id, status}`
         *     inmediatamente. El cliente polea `GET /api/story/jobs/{id}` hasta que
         *     `status=completed` (con `result`) o `failed` (con `error`).
         */
        post: operations["create_story_job_api_story_jobs_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/story/jobs/{job_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Get Story Job */
        get: operations["get_story_job_api_story_jobs__job_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/my/stats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My Stats
         * @description Resumen 'tu taller' para el Home: contadores + heatmap + modo top
         *     + racha. Computado entero del lado del back para que el cliente
         *     cachee un solo payload chico.
         */
        get: operations["my_stats_api_my_stats_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/my/counters": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My Counters
         * @description Contadores por usuario y totales globales, separados por origen del
         *     pedido (`requerimiento` / `evaluadores`). El front los muestra como
         *     `REQ-XXX` / `EV-XXX` (usuario) y `REQTOT-XXXX` / `EVTOT-XXXX` (global).
         */
        get: operations["my_counters_api_my_counters_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/my/generations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** My Generations */
        get: operations["my_generations_api_my_generations_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/my/generations/{generation_id}/favorite": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Patch Generation Favorite */
        patch: operations["patch_generation_favorite_api_my_generations__generation_id__favorite_patch"];
        trace?: never;
    };
    "/api/my/evaluations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My Evaluations
         * @description Grilla de cuentos evaluados por el usuario (una entrada por run_id,
         *     con la última evaluación humana y un promedio simple de criterios).
         *     Usado por `/evaluacion` cuando se abre sin state.
         */
        get: operations["my_evaluations_api_my_evaluations_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/my/generations/modes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * My Generations Modes
         * @description Modos distintos que el usuario ha usado — para poblar el filtro del listado.
         */
        get: operations["my_generations_modes_api_my_generations_modes_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/my/generations/{generation_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** My Generation Detail */
        get: operations["my_generation_detail_api_my_generations__generation_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/my/generations/{generation_id}/export.pdf": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Export Generation Pdf
         * @description Descarga un PDF con el cuento (con subrayados), notas y evaluación.
         *
         *     Armado server-side con WeasyPrint → el cliente recibe bytes listos para
         *     guardar en el filesystem sin pasar por el diálogo de impresión.
         */
        get: operations["export_generation_pdf_api_my_generations__generation_id__export_pdf_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/my/documents/{document_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Patch My Document */
        patch: operations["patch_my_document_api_my_documents__document_id__patch"];
        trace?: never;
    };
    "/api/my/documents/{document_id}/revisions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List Document Revisions
         * @description Lista metadata de revisiones del documento (sin bodies). Si la
         *     revisión vino de aceptar una sugerencia LLM, viene con el detalle
         *     de esa sugerencia anidado.
         */
        get: operations["list_document_revisions_api_my_documents__document_id__revisions_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/my/documents/{document_id}/revisions/{revision_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get Document Revision
         * @description Snapshot completo de una revisión + la inmediatamente anterior
         *     (o None si es la rev 0). El cliente arma el diff con jsdiff.
         */
        get: operations["get_document_revision_api_my_documents__document_id__revisions__revision_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/my/generations/{generation_id}/refine": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Refine Generation Span */
        post: operations["refine_generation_span_api_my_generations__generation_id__refine_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/my/suggestions/{suggestion_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Patch Llm Suggestion Status */
        patch: operations["patch_llm_suggestion_status_api_my_suggestions__suggestion_id__patch"];
        trace?: never;
    };
    "/api/human-evaluation": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Save Human Rubric Evaluation */
        post: operations["save_human_rubric_evaluation_api_human_evaluation_post"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/overview": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Admin Overview */
        get: operations["admin_overview_api_admin_overview_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/timeseries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Admin Timeseries */
        get: operations["admin_timeseries_api_admin_timeseries_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/breakdown": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Admin Breakdown */
        get: operations["admin_breakdown_api_admin_breakdown_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/experiment/win-rate": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin Experiment Win Rate
         * @description Win-rate head-to-head por `pair_type`: wins por modo + empates + total
         *     (ganador por promedio humano, empate con margen `WIN_MARGIN`).
         */
        get: operations["admin_experiment_win_rate_api_admin_experiment_win_rate_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/experiment/dimensions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin Experiment Dimensions
         * @description Promedio de las 5 dimensiones agrupado por modo / método de generación /
         *     estrategia de interleaving / modelo generador, con `n` (muestra) por grupo.
         */
        get: operations["admin_experiment_dimensions_api_admin_experiment_dimensions_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/collection/funnel": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin Collection Funnel
         * @description Embudo: pares creados vs evaluados (conversión) + desglose por pair_type.
         */
        get: operations["admin_collection_funnel_api_admin_collection_funnel_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/collection/evaluators": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin Collection Evaluators
         * @description Evaluadores únicos (por fingerprint), evals por evaluador y tiempo
         *     dedicado por segmento (config / read+evaluate) + flag de evals < 60s.
         */
        get: operations["admin_collection_evaluators_api_admin_collection_evaluators_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/collection/surveys": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin Collection Surveys
         * @description Pares puntuados (con o sin comentarios de encuesta), paginados. Los que no
         *     dejaron comentarios vienen con liked/disliked/comments en NULL.
         */
        get: operations["admin_collection_surveys_api_admin_collection_surveys_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/system/tokens": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin System Tokens
         * @description Uso de tokens (prompt/completion/total) por día y por modelo. Sin costo.
         */
        get: operations["admin_system_tokens_api_admin_system_tokens_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/system/failures": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin System Failures
         * @description Tasa de generaciones con `finish_reason != stop` (global + por modelo).
         */
        get: operations["admin_system_failures_api_admin_system_failures_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/system/latency": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin System Latency
         * @description Latencia de generación p50/p95 por modelo (leída del JSONB), con `n`.
         */
        get: operations["admin_system_latency_api_admin_system_latency_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/recent-activity": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Admin Recent Activity */
        get: operations["admin_recent_activity_api_admin_recent_activity_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/users": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Admin List Users */
        get: operations["admin_list_users_api_admin_users_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/users/{user_id}/summary": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Admin User Summary */
        get: operations["admin_user_summary_api_admin_users__user_id__summary_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/users/{user_id}/generations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin User Generations
         * @description Listado completo de generaciones de un usuario (para la pagina
         *     /admin/users/:userId — la estanteria muestra todos sus cuentos).
         *
         *     Comparte el contrato `MyGenerationsPage` con `GET /api/my/generations`:
         *     misma estanteria (`Shelf`/`BookSpine`) en el front.
         */
        get: operations["admin_user_generations_api_admin_users__user_id__generations_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/generations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin List Generations
         * @description Listado global de cuentos con métricas: modelo generador, modelo
         *     juez, scores del juez (3 dimensiones + promedio) y scores humanos
         *     (rúbrica + promedio + cantidad de evaluaciones).
         *
         *     Soporta filtros por modelo, por modo y búsqueda de texto (`q` sobre
         *     run_id / cuerpo del cuento), y sort por fecha o por promedio del juez
         *     (útil para comparar modelos).
         */
        get: operations["admin_list_generations_api_admin_generations_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/generations/{generation_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin Generation Detail
         * @description Detalle completo: texto del cuento, request original, evaluación full
         *     del juez (con rationales por dimensión), y todas las evaluaciones
         *     humanas asociadas al run_id.
         */
        get: operations["admin_generation_detail_api_admin_generations__generation_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/top-endpoints": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Admin Top Endpoints */
        get: operations["admin_top_endpoints_api_admin_top_endpoints_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/pairs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Admin List Pairs */
        get: operations["admin_list_pairs_api_admin_pairs_get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/pairs/{pair_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Admin Get Pair */
        get: operations["admin_get_pair_api_admin_pairs__pair_id__get"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/admin/users/{user_id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /** Admin Set User Role */
        patch: operations["admin_set_user_role_api_admin_users__user_id__patch"];
        trace?: never;
    };
    "/api/admin/evaluator/balance": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Admin Get Evaluator Balance
         * @description Distribución objetivo configurada + distribución real (objetivo vs actual).
         */
        get: operations["admin_get_evaluator_balance_api_admin_evaluator_balance_get"];
        /**
         * Admin Update Evaluator Balance
         * @description Actualiza los targets del balanceador (upsert singleton) + audita.
         */
        put: operations["admin_update_evaluator_balance_api_admin_evaluator_balance_put"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        /** ActivityHeatmapPoint */
        ActivityHeatmapPoint: {
            /** Date */
            date: string;
            /** Count */
            count: number;
        };
        /** ActivityItem */
        ActivityItem: {
            /** Id */
            id: string;
            /** Ts */
            ts: string | null;
            /** Method */
            method: string;
            /** Path */
            path: string;
            /** Status */
            status: number;
            /** Duration Ms */
            duration_ms: number | null;
            /** Email */
            email: string;
        };
        /** AdminBreakdown */
        AdminBreakdown: {
            /** By Source */
            by_source: components["schemas"]["BreakdownBySource"][];
            /** By Model */
            by_model: components["schemas"]["BreakdownByModel"][];
            /** By Mode */
            by_mode: components["schemas"]["BreakdownByMode"][];
            /** Job Status */
            job_status: components["schemas"]["BreakdownJobStatus"][];
        };
        /** AdminGenerationDetail */
        AdminGenerationDetail: {
            /** Id */
            id: string;
            /** Run Id */
            run_id: string;
            /** Created At */
            created_at: string | null;
            /** Mode Id */
            mode_id: string | null;
            /** Generation Model */
            generation_model: string | null;
            /** User Email */
            user_email: string | null;
            /** Story Text */
            story_text: string;
            /** Request Json */
            request_json: {
                [key: string]: unknown;
            } | null;
            /** Response Json */
            response_json: {
                [key: string]: unknown;
            } | null;
            /** Comparison Payload */
            comparison_payload: {
                [key: string]: unknown;
            } | null;
            judge: components["schemas"]["AdminGenerationJudge"] | null;
            /** Human Evaluations */
            human_evaluations: components["schemas"]["AdminGenerationHumanEval"][];
            pair_evaluation: components["schemas"]["AdminGenerationPairEval"] | null;
        };
        /** AdminGenerationHumanEval */
        AdminGenerationHumanEval: {
            /** Id */
            id: string;
            /** User Email */
            user_email: string;
            /** Created At */
            created_at: string | null;
            /** Payload */
            payload: {
                [key: string]: unknown;
            } | null;
        };
        /** AdminGenerationItem */
        AdminGenerationItem: {
            /** Id */
            id: string;
            /** Run Id */
            run_id: string;
            /** Created At */
            created_at: string | null;
            /** Mode Id */
            mode_id: string | null;
            /** Generation Model */
            generation_model: string | null;
            /** Judge Model */
            judge_model: string | null;
            judge: components["schemas"]["GenerationJudgeMetrics"] | null;
            human: components["schemas"]["GenerationHumanMetrics"] | null;
            /** Human Evaluated At */
            human_evaluated_at: string | null;
            /** Human Eval Count */
            human_eval_count: number;
            /** User Email */
            user_email: string | null;
            /** Preview */
            preview: string;
        };
        /** AdminGenerationJudge */
        AdminGenerationJudge: {
            /** Judge Model */
            judge_model: string | null;
            evaluation: components["schemas"]["AdminJudgeEvaluation"];
            /** Created At */
            created_at: string | null;
        };
        /**
         * AdminGenerationPairEval
         * @description Evaluación humana del evaluador público para este cuento (su lado del
         *     par) + encuesta post-evaluación. Distinta de `human_evaluations`, que es
         *     el flujo autenticado legacy keyed por run_id.
         */
        AdminGenerationPairEval: {
            /** Pair Id */
            pair_id: string;
            /** Pair Type */
            pair_type: string;
            /** Side */
            side: string;
            /** Submitted At */
            submitted_at: string | null;
            /** Scores */
            scores: {
                [key: string]: number;
            };
            /** Average */
            average: number | null;
            survey: components["schemas"]["AdminPairSurvey"] | null;
        };
        /** AdminGenerationsPage */
        AdminGenerationsPage: {
            /** Items */
            items: components["schemas"]["AdminGenerationItem"][];
            /** Total */
            total: number;
            /** Limit */
            limit: number;
            /** Offset */
            offset: number;
        };
        /** AdminJudgeEvaluation */
        AdminJudgeEvaluation: {
            /** Dimensions */
            dimensions: {
                [key: string]: number;
            };
            /** Rationales */
            rationales: {
                [key: string]: components["schemas"]["JudgeRationalePair"];
            };
            /** Average Score */
            average_score: number | null;
        };
        /** AdminOverview */
        AdminOverview: {
            users: components["schemas"]["OverviewUsers"];
            generations: components["schemas"]["OverviewGenerations"];
            jobs: components["schemas"]["OverviewJobs"];
            evaluations: components["schemas"]["OverviewEvaluations"];
        };
        /** AdminPairCharacter */
        AdminPairCharacter: {
            /** Name */
            name: string;
            /** Description */
            description?: string | null;
        };
        /** AdminPairDetail */
        AdminPairDetail: {
            /** Id */
            id: string;
            /** Pair Type */
            pair_type: string;
            /** Preset Id */
            preset_id: string;
            /** A Mode */
            a_mode: string;
            /** B Mode */
            b_mode: string;
            /** Payload Overrides */
            payload_overrides: {
                [key: string]: unknown;
            } | null;
            user_input: components["schemas"]["AdminPairUserInput"] | null;
            judge_eval_a: components["schemas"]["AdminPairJudgeEval"] | null;
            judge_eval_b: components["schemas"]["AdminPairJudgeEval"] | null;
            /** Client Fingerprint */
            client_fingerprint: string | null;
            /** Is Evaluated */
            is_evaluated: boolean;
            story_a: components["schemas"]["AdminPairStory"];
            story_b: components["schemas"]["AdminPairStory"];
            human_eval: components["schemas"]["AdminPairHumanEval"] | null;
            /** Created At */
            created_at: string | null;
        };
        /** AdminPairHumanEval */
        AdminPairHumanEval: {
            /** Scores A */
            scores_a: {
                [key: string]: number;
            };
            /** Scores B */
            scores_b: {
                [key: string]: number;
            };
            /** Submitted At */
            submitted_at: string | null;
            survey: components["schemas"]["AdminPairSurvey"] | null;
        };
        /** AdminPairItem */
        AdminPairItem: {
            /** Id */
            id: string;
            /** Pair Type */
            pair_type: string;
            /** Preset Id */
            preset_id: string;
            /** A Mode */
            a_mode: string;
            /** B Mode */
            b_mode: string;
            /** Avg Judge A */
            avg_judge_a: number | null;
            /** Avg Judge B */
            avg_judge_b: number | null;
            /** Avg Human A */
            avg_human_a: number | null;
            /** Avg Human B */
            avg_human_b: number | null;
            /** Evaluated */
            evaluated: boolean;
            /** Is Evaluated */
            is_evaluated: boolean;
            /** Client Fingerprint */
            client_fingerprint: string | null;
            /** Created At */
            created_at: string | null;
            /** Submitted At */
            submitted_at: string | null;
        };
        /** AdminPairJudgeEval */
        AdminPairJudgeEval: {
            /** Judge Model */
            judge_model: string | null;
            /** Dimensions */
            dimensions: {
                [key: string]: number;
            };
            /** Rationales */
            rationales: {
                [key: string]: components["schemas"]["JudgeRationalePair"];
            };
            /** Average Score */
            average_score: number | null;
        };
        /** AdminPairStory */
        AdminPairStory: {
            /** Id */
            id: string | null;
            /** Text */
            text: string | null;
            /** Mode Id */
            mode_id: string | null;
            /** Generation Model */
            generation_model: string | null;
            /** Temperature */
            temperature?: number | null;
            /** Interleaving Strategy */
            interleaving_strategy?: string | null;
        };
        /** AdminPairSurvey */
        AdminPairSurvey: {
            /** Liked */
            liked: string | null;
            /** Disliked */
            disliked: string | null;
            /** Comments */
            comments: string | null;
        };
        /**
         * AdminPairUserInput
         * @description Input del par tal como se mandó a generar: trama + personajes.
         *
         *     Es el input compartido por ambos cuentos (mismo preset). Se resuelve desde
         *     los overrides del par si existen, si no del preset base. No afirmamos si el
         *     evaluador lo editó: hoy no es distinguible de forma confiable (los personajes
         *     se persisten siempre, edite o no), así que solo exponemos el contenido.
         */
        AdminPairUserInput: {
            /** Plot */
            plot: string | null;
            /** Characters */
            characters: components["schemas"]["AdminPairCharacter"][];
        };
        /** AdminPairsPage */
        AdminPairsPage: {
            /** Items */
            items: components["schemas"]["AdminPairItem"][];
            /** Total */
            total: number;
        };
        /** AdminRecentActivity */
        AdminRecentActivity: {
            /** Items */
            items: components["schemas"]["ActivityItem"][];
            /** Total */
            total: number;
        };
        /** AdminSetRoleResponse */
        AdminSetRoleResponse: {
            /** Id */
            id: string;
            /** Email */
            email: string;
            /** Is Admin */
            is_admin: boolean;
        };
        /** AdminTimeseries */
        AdminTimeseries: {
            /** Generations */
            generations: components["schemas"]["TimeseriesPoint"][];
            /** Human Evaluations */
            human_evaluations: components["schemas"]["TimeseriesPoint"][];
            /** Judge Evaluations */
            judge_evaluations: components["schemas"]["TimeseriesPoint"][];
            /** New Users */
            new_users: components["schemas"]["TimeseriesPoint"][];
        };
        /** AdminTopEndpoints */
        AdminTopEndpoints: {
            /** Items */
            items: components["schemas"]["TopEndpoint"][];
        };
        /** AdminUserRow */
        AdminUserRow: {
            /** Id */
            id: string;
            /** Email */
            email: string;
            /** Display Name */
            display_name: string | null;
            /** Is Admin */
            is_admin: boolean;
            /** Joined At */
            joined_at: string | null;
            /** Gens */
            gens: number;
            /** Evals */
            evals: number;
        };
        /** AdminUserSummary */
        AdminUserSummary: {
            user: components["schemas"]["UserSummaryUser"];
            counts: components["schemas"]["UserSummaryCounts"];
            /** Generations */
            generations: components["schemas"]["UserSummaryGeneration"][];
            /** Evaluations */
            evaluations: components["schemas"]["UserSummaryEvaluation"][];
            /** Recent Activity */
            recent_activity: components["schemas"]["UserSummaryActivity"][];
            /** Activity Heatmap */
            activity_heatmap: components["schemas"]["ActivityHeatmapPoint"][];
        };
        /** AdminUsersPage */
        AdminUsersPage: {
            /** Items */
            items: components["schemas"]["AdminUserRow"][];
            /** Total */
            total: number;
        };
        /** AoiInfo */
        AoiInfo: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Description */
            description?: string | null;
            /** Roles */
            roles: string[];
        };
        /** AoisResponse */
        AoisResponse: {
            /** Aois */
            aois: components["schemas"]["AoiInfo"][];
            /** Strategies */
            strategies: components["schemas"]["LabeledOption"][];
        };
        /** BalanceCurrent */
        BalanceCurrent: {
            /** Preset */
            preset: {
                [key: string]: number;
            };
            /** Pair Type */
            pair_type: {
                [key: string]: number;
            };
            /** Model */
            model: {
                [key: string]: number;
            };
        };
        /** BalanceOptions */
        BalanceOptions: {
            /** Presets */
            presets: string[];
            /** Pair Types */
            pair_types: string[];
            /** Models */
            models: string[];
        };
        /** BalanceTargets */
        BalanceTargets: {
            /** Presets */
            presets: {
                [key: string]: number;
            } | null;
            /** Pair Types */
            pair_types: {
                [key: string]: number;
            } | null;
            /** Models */
            models: {
                [key: string]: number;
            } | null;
        };
        /** BreakdownByMode */
        BreakdownByMode: {
            /** Mode Id */
            mode_id: string;
            /** Count */
            count: number;
        };
        /** BreakdownByModel */
        BreakdownByModel: {
            /** Model */
            model: string;
            /** Count */
            count: number;
        };
        /** BreakdownBySource */
        BreakdownBySource: {
            /** Source */
            source: string;
            /** Count */
            count: number;
        };
        /** BreakdownJobStatus */
        BreakdownJobStatus: {
            /** Status */
            status: string;
            /** Count */
            count: number;
        };
        /** ChangePasswordRequest */
        ChangePasswordRequest: {
            /** Current Password */
            current_password: string;
            /** New Password */
            new_password: string;
        };
        /** ChangeSummary */
        ChangeSummary: {
            /** Updated Fields */
            updated_fields?: string[] | null;
        } & {
            [key: string]: unknown;
        };
        /**
         * CharacterAttributesSchema
         * @description Atributos de personalidad de un personaje (1-5).
         */
        CharacterAttributesSchema: {
            /** Valentia */
            valentia: number;
            /** Bondad */
            bondad: number;
            /** Astucia */
            astucia: number;
            /** Maldad */
            maldad: number;
            /** Carisma */
            carisma: number;
        };
        /**
         * CharacterDescriptionSchema
         * @description Personaje con nombre y descripcion (sin atributos).
         */
        CharacterDescriptionSchema: {
            /** Name */
            name: string;
            /** Description */
            description: string;
            /**
             * Gender
             * @description Género gramatical (m/f/x). Opcional, default None → masculino genérico.
             */
            gender?: ("m" | "f" | "x") | null;
        };
        /**
         * CharacterWithAttributesSchema
         * @description Personaje con nombre y atributos.
         */
        CharacterWithAttributesSchema: {
            /** Name */
            name: string;
            attributes: components["schemas"]["CharacterAttributesSchema"];
            /** Description */
            description?: string | null;
            /**
             * Gender
             * @description Género gramatical (m/f/x). Opcional, default None → masculino genérico.
             */
            gender?: ("m" | "f" | "x") | null;
        };
        /** CollectionEvaluators */
        CollectionEvaluators: {
            /** Total Evaluations */
            total_evaluations: number;
            /** Unique Evaluators */
            unique_evaluators: number;
            /** Repeat Evaluators */
            repeat_evaluators: number;
            /** Anonymous Evaluations */
            anonymous_evaluations: number;
            /** Evals Per Evaluator */
            evals_per_evaluator: components["schemas"]["EvalsPerEvaluator"][];
            timing: components["schemas"]["EvaluatorTiming"];
        };
        /** CollectionFunnel */
        CollectionFunnel: {
            /** Created */
            created: number;
            /** Evaluated */
            evaluated: number;
            /** Pending */
            pending: number;
            /** Conversion */
            conversion: number;
            /** By Pair Type */
            by_pair_type: components["schemas"]["FunnelByPairType"][];
        };
        /** CollectionSurveys */
        CollectionSurveys: {
            /** Items */
            items: components["schemas"]["SurveyItem"][];
            /** Total */
            total: number;
            /** Limit */
            limit: number;
            /** Offset */
            offset: number;
        };
        /** CountsBySource */
        CountsBySource: {
            /** Requerimiento */
            requerimiento: number;
            /** Evaluadores */
            evaluadores: number;
        };
        /** DimensionAverageRow */
        DimensionAverageRow: {
            /** Key */
            key: string;
            /** Dimensions */
            dimensions: {
                [key: string]: number | null;
            };
            /** N */
            n: number;
        };
        /** DocumentPatchResponse */
        DocumentPatchResponse: {
            /** Ok */
            ok: boolean;
            /** Revision */
            revision: number | null;
            /** Revision Id */
            revision_id: string | null;
        };
        /** DocumentRevisionDetail */
        DocumentRevisionDetail: {
            /** Id */
            id: string;
            /** Revision */
            revision: number;
            /**
             * Author Kind
             * @enum {string}
             */
            author_kind: "user" | "llm" | "system";
            /** Title */
            title: string | null;
            /** Body Plain */
            body_plain: string;
            /** Aux Json */
            aux_json: {
                [key: string]: unknown;
            } | null;
            change_summary: components["schemas"]["ChangeSummary"] | null;
            /** Created At */
            created_at: string | null;
        };
        /** DocumentRevisionItem */
        DocumentRevisionItem: {
            /** Id */
            id: string;
            /** Revision */
            revision: number;
            /**
             * Author Kind
             * @enum {string}
             */
            author_kind: "user" | "llm" | "system";
            /** Title */
            title: string | null;
            /** Created At */
            created_at: string | null;
            change_summary: components["schemas"]["ChangeSummary"] | null;
            linked_suggestion: components["schemas"]["RevisionLinkedSuggestion"] | null;
            /** Words Added */
            words_added: number;
            /** Words Removed */
            words_removed: number;
        };
        /** DocumentRevisionPair */
        DocumentRevisionPair: {
            current: components["schemas"]["DocumentRevisionDetail"];
            previous: components["schemas"]["DocumentRevisionDetail"] | null;
        };
        /** DocumentRevisionsResponse */
        DocumentRevisionsResponse: {
            /** Items */
            items: components["schemas"]["DocumentRevisionItem"][];
        };
        /** EvalsPerEvaluator */
        EvalsPerEvaluator: {
            /** Evaluations */
            evaluations: number;
            /** Evaluators */
            evaluators: number;
        };
        /** EvaluatorBalanceState */
        EvaluatorBalanceState: {
            targets: components["schemas"]["BalanceTargets"];
            current: components["schemas"]["BalanceCurrent"];
            options: components["schemas"]["BalanceOptions"];
        };
        /**
         * EvaluatorBalanceUpdate
         * @description Distribución objetivo (%) por dimensión. `null` = uniforme.
         *
         *     Cada dimensión, si viene, debe sumar ~100 (±tolerancia) y no tener pesos
         *     negativos. La normalización fina la hace el balanceador al leer.
         */
        EvaluatorBalanceUpdate: {
            /** Presets */
            presets?: {
                [key: string]: number;
            } | null;
            /** Pair Types */
            pair_types?: {
                [key: string]: number;
            } | null;
            /** Models */
            models?: {
                [key: string]: number;
            } | null;
        };
        /** EvaluatorPreset */
        EvaluatorPreset: {
            /** Id */
            id: string;
            /** Label */
            label: string;
            /** Plot */
            plot: string;
            /** Genre */
            genre?: string | null;
            /** Arc */
            arc?: string | null;
            /** Interleaving Aois */
            interleaving_aois: string[];
            /** Characters */
            characters: components["schemas"]["EvaluatorPresetCharacter"][];
        };
        /** EvaluatorPresetCharAttrs */
        EvaluatorPresetCharAttrs: {
            /** Valentia */
            valentia: number;
            /** Bondad */
            bondad: number;
            /** Astucia */
            astucia: number;
            /** Maldad */
            maldad: number;
            /** Carisma */
            carisma: number;
        };
        /** EvaluatorPresetCharacter */
        EvaluatorPresetCharacter: {
            /** Name */
            name: string;
            /** Description */
            description?: string | null;
            attrs: components["schemas"]["EvaluatorPresetCharAttrs"];
        };
        /** EvaluatorPresetsResponse */
        EvaluatorPresetsResponse: {
            /** Presets */
            presets: components["schemas"]["EvaluatorPreset"][];
        };
        /** EvaluatorTiming */
        EvaluatorTiming: {
            /** Config Seconds */
            config_seconds: number[];
            /** Readeval Seconds */
            readeval_seconds: number[];
            /** Timed Evaluations */
            timed_evaluations: number;
            /** Suspicious Count */
            suspicious_count: number;
            /** Threshold Seconds */
            threshold_seconds: number;
        };
        /**
         * EvaluatorTimingIn
         * @description Timestamps client-reported de las dos pantallas del flujo del evaluador.
         *
         *     Todos opcionales (best-effort): el browser los captura con un mismo reloj y los
         *     manda en el submit. El backend los guarda crudos; el análisis hace las cuentas.
         */
        EvaluatorTimingIn: {
            /** Time Init Config */
            time_init_config?: string | null;
            /** Time Finish Config */
            time_finish_config?: string | null;
            /** Time Init Readevaluate */
            time_init_readevaluate?: string | null;
            /** Time Finish Readevaluate */
            time_finish_readevaluate?: string | null;
        };
        /** ExperimentDimensions */
        ExperimentDimensions: {
            /** By */
            by: string;
            /** Dimensions */
            dimensions: string[];
            /** Rows */
            rows: components["schemas"]["DimensionAverageRow"][];
        };
        /** ExperimentItem */
        ExperimentItem: {
            /** Id */
            id: string;
            /** Title */
            title?: string | null;
            /** Plot */
            plot: string;
            /** Genre */
            genre?: string | null;
            /** Arc */
            arc?: string | null;
            /** Characters */
            characters?: string[] | null;
            /** Plot Schema Aois */
            plot_schema_aois?: string[] | null;
            /** Plot Schema Strategy */
            plot_schema_strategy?: string | null;
            /** Generation Method */
            generation_method?: string | null;
        };
        /** ExperimentWinRate */
        ExperimentWinRate: {
            /** By Pair Type */
            by_pair_type: components["schemas"]["ExperimentWinRateRow"][];
            /** Win Margin */
            win_margin: number;
        };
        /** ExperimentWinRateRow */
        ExperimentWinRateRow: {
            /** Pair Type */
            pair_type: string;
            /** Modes */
            modes: string[];
            /** Wins */
            wins: {
                [key: string]: number;
            };
            /** Ties */
            ties: number;
            /** Total */
            total: number;
        };
        /** ExperimentsResponse */
        ExperimentsResponse: {
            /** Experiments */
            experiments: components["schemas"]["ExperimentItem"][];
        };
        /** FunnelByPairType */
        FunnelByPairType: {
            /** Pair Type */
            pair_type: string;
            /** Created */
            created: number;
            /** Evaluated */
            evaluated: number;
        };
        /**
         * GenerationFavoriteBody
         * @description Toggle de favorito para una generación del usuario.
         */
        GenerationFavoriteBody: {
            /** Is Favorite */
            is_favorite: boolean;
        };
        /** GenerationFavoriteResponse */
        GenerationFavoriteResponse: {
            /** Ok */
            ok: boolean;
            /** Is Favorite */
            is_favorite: boolean;
        };
        /** GenerationHumanMetrics */
        GenerationHumanMetrics: {
            /** Scores */
            scores: {
                [key: string]: number;
            };
            /** Average */
            average: number | null;
        };
        /** GenerationJudgeMetrics */
        GenerationJudgeMetrics: {
            /** Novelty */
            novelty: number | null;
            /** Sensicality */
            sensicality: number | null;
            /** Pragmaticality */
            pragmaticality: number | null;
            /** Desarrollo Personajes */
            desarrollo_personajes: number | null;
            /** Cierre Resolucion */
            cierre_resolucion: number | null;
            /** Average */
            average: number | null;
        };
        /** HTTPValidationError */
        HTTPValidationError: {
            /** Detail */
            detail?: components["schemas"]["ValidationError"][];
        };
        /**
         * HumanEvaluationSaveResponse
         * @description Respuesta de POST /api/human-evaluation.
         */
        HumanEvaluationSaveResponse: {
            /** Saved */
            saved: boolean;
        };
        /**
         * HumanRubricEvaluationRequest
         * @description Rúbrica humana (5 criterios) guardada desde la pantalla /evaluacion.
         */
        HumanRubricEvaluationRequest: {
            /** Run Id */
            run_id?: string | null;
            /** Mode */
            mode?: string | null;
            /** Model */
            model?: string | null;
            /**
             * Evaluator Flow
             * @default false
             */
            evaluator_flow: boolean;
            /**
             * Story Source
             * @description requerimiento | evaluadores
             */
            story_source?: string | null;
            /** Scores */
            scores: {
                [key: string]: number;
            };
        };
        /** JudgeDimensionsOut */
        JudgeDimensionsOut: {
            /** Novelty */
            novelty?: number | null;
            /** Sensicality */
            sensicality?: number | null;
            /** Pragmaticality */
            pragmaticality?: number | null;
            /** Desarrollo Personajes */
            desarrollo_personajes?: number | null;
            /** Cierre Resolucion */
            cierre_resolucion?: number | null;
        };
        /** JudgeEvaluationOut */
        JudgeEvaluationOut: {
            dimensions?: components["schemas"]["JudgeDimensionsOut"] | null;
            rationales?: components["schemas"]["JudgeRationalesOut"] | null;
            /** Average Score */
            average_score?: number | null;
            /** Justification */
            justification?: string | null;
        };
        /** JudgeRationaleOut */
        JudgeRationaleOut: {
            /** Explanation */
            explanation: string;
            /** Missing For Excellence */
            missing_for_excellence: string;
        };
        /** JudgeRationalePair */
        JudgeRationalePair: {
            /** Explanation */
            explanation: string | null;
            /** Missing For Excellence */
            missing_for_excellence: string | null;
        };
        /** JudgeRationalesOut */
        JudgeRationalesOut: {
            novelty?: components["schemas"]["JudgeRationaleOut"] | null;
            sensicality?: components["schemas"]["JudgeRationaleOut"] | null;
            pragmaticality?: components["schemas"]["JudgeRationaleOut"] | null;
            desarrollo_personajes?: components["schemas"]["JudgeRationaleOut"] | null;
            cierre_resolucion?: components["schemas"]["JudgeRationaleOut"] | null;
        };
        /**
         * LabeledOption
         * @description Item `{id, name, description}` de modes / strategies / generationMethods.
         */
        LabeledOption: {
            /** Id */
            id: string;
            /** Name */
            name: string;
            /** Description */
            description?: string | null;
        };
        /** LastHumanEvaluation */
        LastHumanEvaluation: {
            /** Scores */
            scores: {
                [key: string]: number;
            };
            /** Saved At */
            saved_at: string | null;
        };
        /**
         * LlmSuggestionResolveRequest
         * @description Resolución de una sugerencia de refinamiento (vista previa aplicada o descartada).
         */
        LlmSuggestionResolveRequest: {
            /**
             * Status
             * @enum {string}
             */
            status: "accepted" | "rejected";
            /**
             * Resolved Revision Id
             * @description UUID de story_revisions tras guardar el borrador, si status=accepted
             */
            resolved_revision_id?: string | null;
        };
        /** LoginRequest */
        LoginRequest: {
            /**
             * Email
             * Format: email
             */
            email: string;
            /** Password */
            password: string;
        };
        /** MyCountersResponse */
        MyCountersResponse: {
            user: components["schemas"]["CountsBySource"];
            total: components["schemas"]["CountsBySource"];
        };
        /** MyEvaluationItem */
        MyEvaluationItem: {
            /** Id */
            id: string;
            /** Run Id */
            run_id: string;
            /** Created At */
            created_at: string | null;
            /** Mode Id */
            mode_id: string | null;
            /** Model */
            model: string | null;
            /** Preview */
            preview: string;
            /** Scores */
            scores: {
                [key: string]: number;
            };
            /** Avg */
            avg: number | null;
            /** Max */
            max: number;
            /** Evaluated At */
            evaluated_at: string | null;
            /** Notes */
            notes: string;
            /** Mark Notes */
            mark_notes: string[];
        };
        /** MyEvaluationsPage */
        MyEvaluationsPage: {
            /** Items */
            items: components["schemas"]["MyEvaluationItem"][];
            /** Total */
            total: number;
            /** Limit */
            limit: number;
            /** Offset */
            offset: number;
        };
        /** MyGenerationDetail */
        MyGenerationDetail: {
            /** Id */
            id: string;
            /** Run Id */
            run_id: string;
            /** Created At */
            created_at: string | null;
            /** Mode Id */
            mode_id: string | null;
            /** Model */
            model: string | null;
            /** Story Text */
            story_text: string;
            /** Plot Schema */
            plot_schema: unknown | null;
            /** Request Json */
            request_json: {
                [key: string]: unknown;
            } | null;
            /** Response Json */
            response_json: {
                [key: string]: unknown;
            } | null;
            /** Document Id */
            document_id: string | null;
            /** Document Title */
            document_title: string | null;
            /** Body Plain */
            body_plain: string | null;
            /** Body Editor Json */
            body_editor_json: unknown | null;
            /** Body Aux Json */
            body_aux_json: {
                [key: string]: unknown;
            } | null;
            last_human_evaluation: components["schemas"]["LastHumanEvaluation"] | null;
            /** Is Favorite */
            is_favorite: boolean;
        };
        /** MyGenerationItem */
        MyGenerationItem: {
            /** Id */
            id: string;
            /** Run Id */
            run_id: string;
            /** Created At */
            created_at: string | null;
            /** Mode Id */
            mode_id: string | null;
            /** Model */
            model: string | null;
            /** Preview */
            preview: string;
            /** Is Favorite */
            is_favorite: boolean;
        };
        /** MyGenerationsModesResponse */
        MyGenerationsModesResponse: {
            /** Items */
            items: string[];
        };
        /** MyGenerationsPage */
        MyGenerationsPage: {
            /** Items */
            items: components["schemas"]["MyGenerationItem"][];
            /** Total */
            total: number;
            /** Limit */
            limit: number;
            /** Offset */
            offset: number;
        };
        /** MyStatsResponse */
        MyStatsResponse: {
            totals: components["schemas"]["StatsTotals"];
            /** Top Mode */
            top_mode: string | null;
            /** Top Mode Count */
            top_mode_count: number;
            /** Mode Breakdown */
            mode_breakdown: components["schemas"]["StatsModeCount"][];
            /** Current Streak */
            current_streak: number;
            /** Weekly Count */
            weekly_count: number;
            /** Sparkline */
            sparkline: components["schemas"]["StatsSparkPoint"][];
            /** Human Eval Avg */
            human_eval_avg: number | null;
            /** Human Eval Count */
            human_eval_count: number;
        };
        /**
         * OkResponse
         * @description Respuesta estándar de endpoints que solo confirman éxito (`{"ok": true}`).
         *
         *     Cross-cutting: la usan auth (login/register/logout/change-password) y el
         *     flujo del evaluador público, por eso vive acá y no en un dominio.
         */
        OkResponse: {
            /** Ok */
            ok: boolean;
        };
        /** OptionsResponse */
        OptionsResponse: {
            /** Models */
            models: string[];
            /** Default Model */
            default_model: string;
            /** Default Judge Model */
            default_judge_model: string;
            /** Default Mode */
            default_mode: string;
            /** Modes */
            modes: components["schemas"]["LabeledOption"][];
            /** Aoi Names */
            aoi_names: string[];
            /** Strategies */
            strategies: components["schemas"]["LabeledOption"][];
            /** Generation Methods */
            generation_methods: components["schemas"]["LabeledOption"][];
        };
        /** OverviewEvaluations */
        OverviewEvaluations: {
            /** Human Total */
            human_total: number;
            /** Human 7D */
            human_7d: number;
            /** Judge Total */
            judge_total: number;
            /** Judge 7D */
            judge_7d: number;
        };
        /** OverviewGenerations */
        OverviewGenerations: {
            /** Total */
            total: number;
            /** Last 30D */
            last_30d: number;
            /** Last 7D */
            last_7d: number;
        };
        /** OverviewJobs */
        OverviewJobs: {
            /** Queued */
            queued: number;
            /** Running */
            running: number;
            /** Completed 24H */
            completed_24h: number;
            /** Failed 24H */
            failed_24h: number;
        };
        /** OverviewUsers */
        OverviewUsers: {
            /** Total */
            total: number;
            /** New 7D */
            new_7d: number;
            /** Active 30D */
            active_30d: number;
        };
        /**
         * PairType
         * @description Tipo de par cross-modo en evaluator-public.
         *
         *     Set definido por la tesis (3 pares con sentido analitico: modo base 0
         *     vs modos 3/4 con interleaving, y 3 vs 4 entre interleavers).
         * @enum {string}
         */
        PairType: "0v3" | "0v4" | "3v4";
        /**
         * PublicCharacterAttrs
         * @description Atributos de personalidad para modo 4. Valores enteros 1..5.
         */
        PublicCharacterAttrs: {
            /** Valentia */
            valentia: number;
            /** Bondad */
            bondad: number;
            /** Astucia */
            astucia: number;
            /** Maldad */
            maldad: number;
            /** Carisma */
            carisma: number;
        };
        /** PublicCharacterIn */
        PublicCharacterIn: {
            /** Name */
            name: string;
            /** Description */
            description?: string | null;
            attrs?: components["schemas"]["PublicCharacterAttrs"] | null;
            /** Gender */
            gender?: ("m" | "f" | "x") | null;
        };
        /** PublicNextPresetResponse */
        PublicNextPresetResponse: {
            /** Reservation Id */
            reservation_id?: string | null;
            /** Preset Id */
            preset_id?: string | null;
            /** Next Preset Id */
            next_preset_id?: string | null;
        };
        /** PublicPairCharacterAttrsDebug */
        PublicPairCharacterAttrsDebug: {
            /** Name */
            name: string;
            /** Description */
            description: string | null;
            /** Valentia */
            valentia: number;
            /** Bondad */
            bondad: number;
            /** Astucia */
            astucia: number;
            /** Maldad */
            maldad: number;
            /** Carisma */
            carisma: number;
        };
        /** PublicPairCharacterDescDebug */
        PublicPairCharacterDescDebug: {
            /** Name */
            name: string;
            /** Description */
            description: string | null;
        };
        /**
         * PublicPairCreate
         * @description POST /api/public/pairs — request body.
         */
        PublicPairCreate: {
            /** Preset Id */
            preset_id?: string | null;
            /** Reservation Id */
            reservation_id?: string | null;
            /** Plot Override */
            plot_override?: string | null;
            /** Characters Override */
            characters_override?: components["schemas"]["PublicCharacterIn"][] | null;
            pair_type?: components["schemas"]["PairType"] | null;
        };
        /** PublicPairDebug */
        PublicPairDebug: {
            pair_type: components["schemas"]["PairType"];
            /** Preset Id */
            preset_id: string | null;
            sides: components["schemas"]["PublicPairSides"];
        };
        /**
         * PublicPairEvalIn
         * @description POST /api/public/pairs/{id}/evaluation — body con scores A y B + timing.
         */
        PublicPairEvalIn: {
            scores_a: components["schemas"]["RubricScores"];
            scores_b: components["schemas"]["RubricScores"];
            timing?: components["schemas"]["EvaluatorTimingIn"] | null;
        };
        /**
         * PublicPairOut
         * @description Response blindada al evaluador: NO leak de mode/preset/judge eval.
         */
        PublicPairOut: {
            /**
             * Pair Id
             * Format: uuid
             */
            pair_id: string;
            story_a: components["schemas"]["PublicStoryOut"];
            story_b: components["schemas"]["PublicStoryOut"];
            debug?: components["schemas"]["PublicPairDebug"] | null;
        };
        /** PublicPairSideDebug */
        PublicPairSideDebug: {
            /**
             * Mode
             * @enum {string}
             */
            mode: "0" | "3" | "4";
            /** Plot Effective */
            plot_effective: string;
            /** Genre */
            genre: string | null;
            /** Arc */
            arc: string | null;
            /** Interleaving Aois */
            interleaving_aois: string[];
            /** Interleaving Strategy */
            interleaving_strategy: string | null;
            /** Temperature */
            temperature: number | null;
            /** Character Descriptions */
            character_descriptions: components["schemas"]["PublicPairCharacterDescDebug"][] | null;
            /** Character Attributes */
            character_attributes: components["schemas"]["PublicPairCharacterAttrsDebug"][] | null;
        };
        /** PublicPairSides */
        PublicPairSides: {
            a: components["schemas"]["PublicPairSideDebug"];
            b: components["schemas"]["PublicPairSideDebug"];
        };
        /**
         * PublicPairSurveyIn
         * @description POST /api/public/pairs/{id}/survey — 3 respuestas de texto, opcionales.
         *
         *     Las `question_key` (`liked`/`disliked`/`comments`) son estables y semánticas;
         *     el texto de cada pregunta vive en i18n del FE. El servicio descarta las
         *     vacías/`None`.
         */
        PublicPairSurveyIn: {
            /** Liked */
            liked?: string | null;
            /** Disliked */
            disliked?: string | null;
            /** Comments */
            comments?: string | null;
        };
        /** PublicPresetCharacter */
        PublicPresetCharacter: {
            /** Name */
            name: string;
            /** Description */
            description?: string | null;
            attrs: components["schemas"]["PublicPresetCharacterAttrs"];
            /** Gender */
            gender?: ("m" | "f") | null;
        };
        /** PublicPresetCharacterAttrs */
        PublicPresetCharacterAttrs: {
            /** Valentia */
            valentia: number;
            /** Bondad */
            bondad: number;
            /** Astucia */
            astucia: number;
            /** Maldad */
            maldad: number;
            /** Carisma */
            carisma: number;
        };
        /** PublicPresetOut */
        PublicPresetOut: {
            /** Id */
            id: string;
            /** Label */
            label: string;
            /** Plot */
            plot: string;
            /** Characters */
            characters: components["schemas"]["PublicPresetCharacter"][];
        };
        /** PublicPresetsResponse */
        PublicPresetsResponse: {
            /** Presets */
            presets: components["schemas"]["PublicPresetOut"][];
            /** Next Preset Id */
            next_preset_id?: string | null;
        };
        /** PublicStoryOut */
        PublicStoryOut: {
            /** Text */
            text: string;
        };
        /**
         * RefineSpanRequest
         * @description Pedido de reescritura de un fragmento del cuento con contexto completo.
         */
        RefineSpanRequest: {
            /** Full Text */
            full_text: string;
            /** Start */
            start: number;
            /** End */
            end: number;
            /** Instructions */
            instructions: string;
        };
        /** RefineSpanResponse */
        RefineSpanResponse: {
            /** Replacement */
            replacement: string;
            /** Suggestion Id */
            suggestion_id: string;
        };
        /** RegisterRequest */
        RegisterRequest: {
            /**
             * Email
             * Format: email
             */
            email: string;
            /** Password */
            password: string;
            /** Display Name */
            display_name?: string | null;
        };
        /** RegistrationStatusResponse */
        RegistrationStatusResponse: {
            /** Open */
            open: boolean;
        };
        /** RevisionLinkedSuggestion */
        RevisionLinkedSuggestion: {
            /** Id */
            id: string;
            /** Original Text */
            original_text: string | null;
            /** Proposed Text */
            proposed_text: string | null;
            /** Rationale */
            rationale: string | null;
            /** Model */
            model: string | null;
            /**
             * Status
             * @enum {string}
             */
            status: "pending" | "accepted" | "rejected" | "superseded";
            anchor: components["schemas"]["SuggestionAnchor"];
        };
        /**
         * RubricScores
         * @description Rubrica humana, mismo shape que el LaaJ pero entera y obligatoria.
         */
        RubricScores: {
            /** Sensicality */
            sensicality: number;
            /** Novelty */
            novelty: number;
            /** Pragmaticality */
            pragmaticality: number;
            /** Desarrollo Personajes */
            desarrollo_personajes: number;
            /** Cierre Resolucion */
            cierre_resolucion: number;
        };
        /** SetAdminRequest */
        SetAdminRequest: {
            /**
             * Is Admin
             * @description Nuevo valor del flag
             */
            is_admin: boolean;
        };
        /**
         * StatsModeCount
         * @description Generaciones por modo (para las mini-barras de la bitácora).
         */
        StatsModeCount: {
            /** Mode Id */
            mode_id: string;
            /** Count */
            count: number;
        };
        /**
         * StatsSparkPoint
         * @description Un día de la serie del sparkline de la bitácora del Home.
         */
        StatsSparkPoint: {
            /**
             * Day
             * Format: date
             */
            day: string;
            /** Count */
            count: number;
        };
        /** StatsTotals */
        StatsTotals: {
            /** Generations */
            generations: number;
            /** Words */
            words: number;
        };
        /** StoryCandidateSummary */
        StoryCandidateSummary: {
            /** Candidate Id */
            candidate_id: number | string;
            /** Story */
            story: string;
            /** Plot Schema */
            plot_schema?: unknown | null;
            /** Dimensions */
            dimensions?: unknown | null;
            /** Average Score */
            average_score?: number | null;
            /** Justification */
            justification?: string | null;
        } & {
            [key: string]: unknown;
        };
        /**
         * StoryDocumentPatch
         * @description Actualización parcial del documento editable ligado a una generación.
         */
        StoryDocumentPatch: {
            /** Body Plain */
            body_plain?: string | null;
            /** Body Editor Json */
            body_editor_json?: {
                [key: string]: unknown;
            } | null;
            /** Body Aux Json */
            body_aux_json?: {
                [key: string]: unknown;
            } | null;
            /** Title */
            title?: string | null;
        };
        /**
         * StoryGenerationResponse
         * @description Response de `POST /api/story` y del `result` de un job completado.
         *
         *     `extra="allow"` se mantiene a propósito: el service agrega keys condicionales
         *     por mode/num_candidates (plot_schema, llm_completion, comparison_payload…).
         *     Verificado que FastAPI con response_model + extra="allow" (pydantic v2)
         *     **preserva** esas keys, así que se usa como response_model sin perder data;
         *     los campos modelados acá son los que el FE consume tipados.
         *
         *     `story` es el único campo obligatorio: run_id/mode/model y el resto son
         *     opcionales para matchear el wire real (no siempre presentes en data vieja)
         *     y evitar 500s del response_model al serializar generaciones persistidas.
         */
        StoryGenerationResponse: {
            /**
             * Story
             * @description Texto del cuento generado (ganador si multi-candidate)
             */
            story: string;
            /**
             * Run Id
             * @description Identificador único de la corrida
             */
            run_id?: string | null;
            /**
             * Mode
             * @description Mode usado (0..4)
             */
            mode?: string | null;
            /**
             * Model
             * @description Modelo LLM usado para generar
             */
            model?: string | null;
            /**
             * Judge Model
             * @description Modelo del juez LaaJ
             */
            judge_model?: string | null;
            /** Num Candidates */
            num_candidates?: number | null;
            /** Plot Schema */
            plot_schema?: unknown | null;
            /** Selection Policies */
            selection_policies?: string[] | null;
            /** Candidates */
            candidates?: components["schemas"]["StoryCandidateSummary"][] | null;
            /** Rankings */
            rankings?: unknown | null;
            /** Selected Stories By Policy */
            selected_stories_by_policy?: {
                [key: string]: string;
            } | null;
            /** Winner Metadata By Policy */
            winner_metadata_by_policy?: unknown | null;
            judge_evaluation?: components["schemas"]["JudgeEvaluationOut"] | null;
        } & {
            [key: string]: unknown;
        };
        /** StoryJobCreated */
        StoryJobCreated: {
            /** Job Id */
            job_id: string;
            /** Status */
            status: string;
        };
        /** StoryJobStatus */
        StoryJobStatus: {
            /** Job Id */
            job_id: string;
            /**
             * Status
             * @enum {string}
             */
            status: "queued" | "running" | "completed" | "failed";
            /** Created At */
            created_at?: string | null;
            /** Started At */
            started_at?: string | null;
            /** Completed At */
            completed_at?: string | null;
            result?: components["schemas"]["StoryGenerationResponse"] | null;
            /** Generation Id */
            generation_id?: string | null;
            /** Error Status */
            error_status?: number | null;
            /** Error Message */
            error_message?: string | null;
        };
        /**
         * StoryRequest
         * @description Body de POST /api/story.
         *
         *     Aplica a los 5 modos de generacion. Cada mode usa un subset de los
         *     fields; los `Optional` son contrato real, no ruido. Validacion
         *     cross-field (ej. mode 4 requiere character_attributes) vive en el
         *     model_validator de abajo.
         */
        StoryRequest: {
            /** Plot */
            plot: string;
            /**
             * Story Title
             * @description Título o etiqueta corta para nombrar la corrida (timestamp + slug en disco)
             */
            story_title?: string | null;
            /** Genre */
            genre?: string | null;
            /** Arc */
            arc?: string | null;
            /** Characters */
            characters?: string[];
            /** Temperature */
            temperature?: number | null;
            /** Max Tokens */
            max_tokens?: number | null;
            /**
             * Model
             * @description Modelo LLM a usar
             */
            model?: string | null;
            /**
             * Judge Model
             * @description Modelo LLM evaluador (juez). Si es None se usa el default del servidor.
             */
            judge_model?: string | null;
            /**
             * Mode
             * @description Modo de creación backend (0..4)
             */
            mode?: ("0" | "1" | "2" | "3" | "4") | null;
            /**
             * Experiment Id
             * @description Identificador de experimento opcional
             */
            experiment_id?: string | null;
            /**
             * Num Candidates
             * @description Cantidad de candidatos a generar antes de seleccionar el mejor
             * @default 1
             */
            num_candidates: number;
            /**
             * Selection Policies
             * @description Políticas de selección habilitadas: 'mean' (promedio) o 'weighted' (con pesos)
             */
            selection_policies?: ("mean" | "weighted")[] | null;
            /**
             * Weighted Policy Weights
             * @description Pesos para policy weighted: novelty, sensicality, pragmaticality, desarrollo_personajes, cierre_resolucion (las 5 dimensiones del judge)
             */
            weighted_policy_weights?: {
                [key: string]: number;
            } | null;
            /**
             * Source
             * @description Origen del pedido. Usado para contar por flujo (REQ-XXX / EV-XXX).
             */
            source?: ("requerimiento" | "evaluadores" | "evaluator_public") | null;
            /**
             * Plot Schema Aois
             * @description AOIs para mode 1/2 (plot schema generation). Para mode 3/4 usar `interleaving_aois`.
             */
            plot_schema_aois?: string[] | null;
            /**
             * Plot Schema Strategy
             * @description Estrategia del plot schema build del mode 1. En mode 2 sólo dirige el fallback determinístico (la planificación la hace el LLM). Para mode 3/4 usar `interleaving_strategy`.
             */
            plot_schema_strategy?: ("sequential" | "round_robin" | "weighted_round_robin" | "random" | "llm") | null;
            /**
             * Generation Method
             * @description Método interno de mode 3/4: 'aoi_directo' (default) o 'gramatica'. Sin uso en mode 2.
             */
            generation_method?: ("gramatica" | "aoi_directo") | null;
            /**
             * Interleaving Aois
             * @description Lista de Axis of Interest para mode 3/4 (interleaving comparison). Para mode 1/2 usar `plot_schema_aois`.
             */
            interleaving_aois?: string[] | null;
            /**
             * Interleaving Strategy
             * @description Estrategia de interleaving para mode 3/4. Para mode 1/2 usar `plot_schema_strategy`.
             */
            interleaving_strategy?: ("sequential" | "round_robin" | "weighted_round_robin" | "random" | "llm") | null;
            /**
             * Character Descriptions
             * @description Lista de personajes con descripción (opcional, especialmente útil en Modo 3)
             */
            character_descriptions?: components["schemas"]["CharacterDescriptionSchema"][] | null;
            /**
             * Character Attributes
             * @description Lista de personajes con atributos (para Modo 4)
             */
            character_attributes?: components["schemas"]["CharacterWithAttributesSchema"][] | null;
        };
        /** SuggestionAnchor */
        SuggestionAnchor: {
            /** Start */
            start: number | null;
            /** End */
            end: number | null;
        };
        /** SuggestionResolveResponse */
        SuggestionResolveResponse: {
            /** Ok */
            ok: boolean;
            /** Status */
            status: string;
        };
        /** SurveyItem */
        SurveyItem: {
            /** Pair Id */
            pair_id: string;
            /** Pair Type */
            pair_type: string;
            /** Liked */
            liked: string | null;
            /** Disliked */
            disliked: string | null;
            /** Comments */
            comments: string | null;
            /** Created At */
            created_at: string | null;
            /** Submitted At */
            submitted_at: string | null;
        };
        /** SystemFailures */
        SystemFailures: {
            /** Total */
            total: number;
            /** Stop */
            stop: number;
            /** Failed */
            failed: number;
            /** Unknown */
            unknown: number;
            /** Rate */
            rate: number;
            /** By Model */
            by_model: components["schemas"]["SystemFailuresRow"][];
        };
        /** SystemFailuresRow */
        SystemFailuresRow: {
            /** Model */
            model: string;
            /** Total */
            total: number;
            /** Stop */
            stop: number;
            /** Failed */
            failed: number;
            /** Unknown */
            unknown: number;
            /** Rate */
            rate: number;
        };
        /** SystemLatency */
        SystemLatency: {
            /** By Model */
            by_model: components["schemas"]["SystemLatencyRow"][];
            overall: components["schemas"]["SystemLatencyOverall"] | null;
        };
        /** SystemLatencyOverall */
        SystemLatencyOverall: {
            /** P50 Ms */
            p50_ms: number | null;
            /** P95 Ms */
            p95_ms: number | null;
            /** N */
            n: number;
        };
        /** SystemLatencyRow */
        SystemLatencyRow: {
            /** Model */
            model: string;
            /** P50 Ms */
            p50_ms: number | null;
            /** P95 Ms */
            p95_ms: number | null;
            /** N */
            n: number;
        };
        /** SystemTokens */
        SystemTokens: {
            /** Days */
            days: number;
            /** Daily */
            daily: components["schemas"]["TokensDaily"][];
            /** By Model */
            by_model: components["schemas"]["TokensByModel"][];
            totals: components["schemas"]["TokensTotals"];
        };
        /** TimeseriesPoint */
        TimeseriesPoint: {
            /** Date */
            date: string;
            /** Count */
            count: number;
        };
        /** TokensByModel */
        TokensByModel: {
            /** Model */
            model: string;
            /** Prompt */
            prompt: number;
            /** Completion */
            completion: number;
            /** Total */
            total: number;
            /** Generations */
            generations: number;
        };
        /** TokensDaily */
        TokensDaily: {
            /** Date */
            date: string;
            /** Prompt */
            prompt: number;
            /** Completion */
            completion: number;
            /** Total */
            total: number;
        };
        /** TokensTotals */
        TokensTotals: {
            /** Prompt */
            prompt: number;
            /** Completion */
            completion: number;
            /** Total */
            total: number;
        };
        /** TopEndpoint */
        TopEndpoint: {
            /** Path */
            path: string;
            /** Count */
            count: number;
            /** Avg Duration Ms */
            avg_duration_ms: number;
            /** Errors */
            errors: number;
        };
        /**
         * UiConfigResponse
         * @description Flags de UI que el SPA consulta al arrancar (GET /api/config).
         */
        UiConfigResponse: {
            /** Dark Mode Enabled */
            dark_mode_enabled: boolean;
        };
        /** UserMeResponse */
        UserMeResponse: {
            /** Id */
            id: string;
            /** Email */
            email: string;
            /** Display Name */
            display_name: string | null;
            /**
             * Is Admin
             * @default false
             */
            is_admin: boolean;
        };
        /** UserSummaryActivity */
        UserSummaryActivity: {
            /** Id */
            id: string;
            /** Ts */
            ts: string | null;
            /** Method */
            method: string;
            /** Path */
            path: string;
            /** Status */
            status: number;
            /** Duration Ms */
            duration_ms: number | null;
        };
        /** UserSummaryCounts */
        UserSummaryCounts: {
            /** Generations */
            generations: number;
            /** Human Evaluations */
            human_evaluations: number;
            /** Judge Evaluations */
            judge_evaluations: number;
        };
        /** UserSummaryEvaluation */
        UserSummaryEvaluation: {
            /** Id */
            id: string;
            /** Run Id */
            run_id: string | null;
            /** Created At */
            created_at: string | null;
        };
        /** UserSummaryGeneration */
        UserSummaryGeneration: {
            /** Id */
            id: string;
            /** Run Id */
            run_id: string;
            /** Mode Id */
            mode_id: string | null;
            /** Model */
            model: string | null;
            /** Source */
            source: string | null;
            /** Created At */
            created_at: string | null;
        };
        /** UserSummaryUser */
        UserSummaryUser: {
            /** Id */
            id: string;
            /** Email */
            email: string;
            /** Display Name */
            display_name: string | null;
            /** Is Admin */
            is_admin: boolean;
            /** Joined At */
            joined_at: string | null;
        };
        /** ValidationError */
        ValidationError: {
            /** Location */
            loc: (string | number)[];
            /** Message */
            msg: string;
            /** Error Type */
            type: string;
            /** Input */
            input?: unknown;
            /** Context */
            ctx?: Record<string, never>;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    health_api_health_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": {
                        [key: string]: unknown;
                    };
                };
            };
        };
    };
    registration_status_api_auth_registration_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RegistrationStatusResponse"];
                };
            };
        };
    };
    register_api_auth_register_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RegisterRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OkResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    login_api_auth_login_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LoginRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OkResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    change_password_api_auth_change_password_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ChangePasswordRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OkResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    logout_api_auth_logout_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OkResponse"];
                };
            };
        };
    };
    api_me_api_me_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UserMeResponse"];
                };
            };
        };
    };
    ui_config_api_config_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UiConfigResponse"];
                };
            };
        };
    };
    list_options_api_options_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OptionsResponse"];
                };
            };
        };
    };
    list_experiment_payloads_api_experiments_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ExperimentsResponse"];
                };
            };
        };
    };
    list_aois_api_aois_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AoisResponse"];
                };
            };
        };
    };
    health_api_public_health_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OkResponse"];
                };
            };
        };
    };
    get_presets_api_public_presets_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicPresetsResponse"];
                };
            };
        };
    };
    get_next_preset_api_public_presets_next_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicNextPresetResponse"];
                };
            };
        };
    };
    create_pair_api_public_pairs_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PublicPairCreate"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicPairOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    read_pair_api_public_pairs__pair_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                pair_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PublicPairOut"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    submit_evaluation_api_public_pairs__pair_id__evaluation_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                pair_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PublicPairEvalIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OkResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    submit_survey_api_public_pairs__pair_id__survey_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                pair_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PublicPairSurveyIn"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["OkResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_evaluator_presets_api_evaluator_presets_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EvaluatorPresetsResponse"];
                };
            };
        };
    };
    generate_story_api_story_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StoryRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StoryGenerationResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    create_story_job_api_story_jobs_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StoryRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StoryJobCreated"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_story_job_api_story_jobs__job_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                job_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["StoryJobStatus"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    my_stats_api_my_stats_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyStatsResponse"];
                };
            };
        };
    };
    my_counters_api_my_counters_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyCountersResponse"];
                };
            };
        };
    };
    my_generations_api_my_generations_get: {
        parameters: {
            query?: {
                limit?: number;
                offset?: number;
                q?: string | null;
                mode_id?: string | null;
                created_after?: string | null;
                order?: string;
                favorites?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyGenerationsPage"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    patch_generation_favorite_api_my_generations__generation_id__favorite_patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                generation_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["GenerationFavoriteBody"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GenerationFavoriteResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    my_evaluations_api_my_evaluations_get: {
        parameters: {
            query?: {
                limit?: number;
                offset?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyEvaluationsPage"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    my_generations_modes_api_my_generations_modes_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyGenerationsModesResponse"];
                };
            };
        };
    };
    my_generation_detail_api_my_generations__generation_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                generation_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyGenerationDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    export_generation_pdf_api_my_generations__generation_id__export_pdf_get: {
        parameters: {
            query?: {
                locale?: string;
            };
            header?: never;
            path: {
                generation_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    patch_my_document_api_my_documents__document_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                document_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StoryDocumentPatch"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DocumentPatchResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    list_document_revisions_api_my_documents__document_id__revisions_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                document_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DocumentRevisionsResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    get_document_revision_api_my_documents__document_id__revisions__revision_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                document_id: string;
                revision_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["DocumentRevisionPair"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    refine_generation_span_api_my_generations__generation_id__refine_post: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                generation_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["RefineSpanRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RefineSpanResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    patch_llm_suggestion_status_api_my_suggestions__suggestion_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                suggestion_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LlmSuggestionResolveRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SuggestionResolveResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    save_human_rubric_evaluation_api_human_evaluation_post: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["HumanRubricEvaluationRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HumanEvaluationSaveResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_overview_api_admin_overview_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminOverview"];
                };
            };
        };
    };
    admin_timeseries_api_admin_timeseries_get: {
        parameters: {
            query?: {
                days?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminTimeseries"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_breakdown_api_admin_breakdown_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminBreakdown"];
                };
            };
        };
    };
    admin_experiment_win_rate_api_admin_experiment_win_rate_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ExperimentWinRate"];
                };
            };
        };
    };
    admin_experiment_dimensions_api_admin_experiment_dimensions_get: {
        parameters: {
            query?: {
                /** @description mode|method|strategy|model */
                by?: "mode" | "method" | "strategy" | "model";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ExperimentDimensions"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_collection_funnel_api_admin_collection_funnel_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CollectionFunnel"];
                };
            };
        };
    };
    admin_collection_evaluators_api_admin_collection_evaluators_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CollectionEvaluators"];
                };
            };
        };
    };
    admin_collection_surveys_api_admin_collection_surveys_get: {
        parameters: {
            query?: {
                limit?: number;
                offset?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CollectionSurveys"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_system_tokens_api_admin_system_tokens_get: {
        parameters: {
            query?: {
                days?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SystemTokens"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_system_failures_api_admin_system_failures_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SystemFailures"];
                };
            };
        };
    };
    admin_system_latency_api_admin_system_latency_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["SystemLatency"];
                };
            };
        };
    };
    admin_recent_activity_api_admin_recent_activity_get: {
        parameters: {
            query?: {
                limit?: number;
                offset?: number;
                /** @description HTTP method filter (GET/POST/PATCH/…) */
                method?: string | null;
                /** @description '2xx'|'3xx'|'4xx'|'5xx'|'error' */
                status_class?: string | null;
                /** @description Substring sobre path o email */
                q?: string | null;
                /** @description ts|method|path|status|duration|email */
                sort_by?: "ts" | "method" | "path" | "status" | "duration" | "email";
                /** @description asc|desc */
                sort_dir?: "asc" | "desc";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminRecentActivity"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_list_users_api_admin_users_get: {
        parameters: {
            query?: {
                limit?: number;
                offset?: number;
                /** @description Substring sobre email o display_name */
                q?: string | null;
                /** @description 'admin' | 'user' */
                role?: string | null;
                /** @description email|display_name|joined_at|gens|evals|is_admin */
                sort_by?: "email" | "display_name" | "joined_at" | "gens" | "evals" | "is_admin";
                /** @description asc|desc */
                sort_dir?: "asc" | "desc";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminUsersPage"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_user_summary_api_admin_users__user_id__summary_get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                user_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminUserSummary"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_user_generations_api_admin_users__user_id__generations_get: {
        parameters: {
            query?: {
                limit?: number;
                offset?: number;
            };
            header?: never;
            path: {
                user_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MyGenerationsPage"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_list_generations_api_admin_generations_get: {
        parameters: {
            query?: {
                limit?: number;
                offset?: number;
                /** @description Filtrar por modelo creador */
                generation_model?: string | null;
                /** @description Filtrar por modelo juez */
                judge_model?: string | null;
                /** @description Filtrar por modo (0..4) */
                mode_id?: string | null;
                /** @description Búsqueda por run_id o texto del cuento */
                q?: string | null;
                sort_by?: "created_at" | "judge_avg" | "generation_model";
                sort_dir?: "asc" | "desc";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminGenerationsPage"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_generation_detail_api_admin_generations__generation_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                generation_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminGenerationDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_top_endpoints_api_admin_top_endpoints_get: {
        parameters: {
            query?: {
                hours?: number;
                limit?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminTopEndpoints"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_list_pairs_api_admin_pairs_get: {
        parameters: {
            query?: {
                limit?: number;
                offset?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminPairsPage"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_get_pair_api_admin_pairs__pair_id__get: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                pair_id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminPairDetail"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_set_user_role_api_admin_users__user_id__patch: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                user_id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetAdminRequest"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["AdminSetRoleResponse"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
    admin_get_evaluator_balance_api_admin_evaluator_balance_get: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EvaluatorBalanceState"];
                };
            };
        };
    };
    admin_update_evaluator_balance_api_admin_evaluator_balance_put: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["EvaluatorBalanceUpdate"];
            };
        };
        responses: {
            /** @description Successful Response */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["EvaluatorBalanceState"];
                };
            };
            /** @description Validation Error */
            422: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["HTTPValidationError"];
                };
            };
        };
    };
}
