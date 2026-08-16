/**
 * Tipos del API expuestos al resto de la app.
 *
 * Capa fina sobre `api.gen.ts` (generado por openapi-typescript desde el
 * /openapi.json del backend; correr `pnpm codegen` para regenerar). Este
 * archivo es el contrato editable; cuando el backend rompe un nombre, el
 * mismatch falla en compilacion y avisa que paginas tocar.
 *
 * Todos los endpoints exponen response_model en FastAPI, así que cada tipo de
 * respuesta se aliasa acá desde OpenAPI. Los pocos tipos FE-only (overlays del
 * editor, draft del form) viven en módulos dedicados (@/types/story-marks,
 * @/schemas/last-story-request), no acá.
 */

import type { components } from "./api.gen";

// ─────────────────────────────────────────────────────────────────────────────
// TYPES · API (contrato OpenAPI)
// ─────────────────────────────────────────────────────────────────────────────

export type Schemas = components["schemas"];

// ── Auth ─────────────────────────────────────────────────────────────────────
export type LoginRequest = Schemas["LoginRequest"];
export type RegisterRequest = Schemas["RegisterRequest"];
export type ChangePasswordRequest = Schemas["ChangePasswordRequest"];
export type UserMeResponse = Schemas["UserMeResponse"];
export type RegistrationStatusResponse = Schemas["RegistrationStatusResponse"];
export type OkResponse = Schemas["OkResponse"];
export type SetAdminRequest = Schemas["SetAdminRequest"];

// ── Stories (requerimiento) ──────────────────────────────────────────────────
export type StoryRequest = Schemas["StoryRequest"];
export type CharacterDescription = Schemas["CharacterDescriptionSchema"];
export type CharacterAttributes = Schemas["CharacterAttributesSchema"];
export type CharacterWithAttributes = Schemas["CharacterWithAttributesSchema"];
// Género gramatical del personaje. La UI solo ofrece m/f; el wire admite además
// "x" (masculino genérico cuando es null), que el front nunca produce.
export type CharacterGender = "m" | "f";
export type GenerationFavoriteBody = Schemas["GenerationFavoriteBody"];
export type StoryDocumentPatch = Schemas["StoryDocumentPatch"];
export type StoryGenerationResponse = Schemas["StoryGenerationResponse"];
export type StoryCandidateSummary = Schemas["StoryCandidateSummary"];
export type JudgeEvaluationOut = Schemas["JudgeEvaluationOut"];
export type StoryJobCreated = Schemas["StoryJobCreated"];
export type StoryJobStatus = Schemas["StoryJobStatus"];

// ── Mis generaciones ─────────────────────────────────────────────────────────
export type MyCountersResponse = Schemas["MyCountersResponse"];
export type MyStatsResponse = Schemas["MyStatsResponse"];
export type MyGenerationsModesResponse = Schemas["MyGenerationsModesResponse"];
export type MyGenerationItem = Schemas["MyGenerationItem"];
export type MyGenerationsPage = Schemas["MyGenerationsPage"];
export type MyGenerationDetail = Schemas["MyGenerationDetail"];
export type GenerationFavoriteResponse = Schemas["GenerationFavoriteResponse"];
export type MyEvaluationItem = Schemas["MyEvaluationItem"];
export type MyEvaluationsPage = Schemas["MyEvaluationsPage"];

// ── Documentos: revisiones + refinamiento LLM ────────────────────────────────
export type DocumentRevisionItem = Schemas["DocumentRevisionItem"];
export type DocumentRevisionsResponse = Schemas["DocumentRevisionsResponse"];
export type DocumentRevisionDetail = Schemas["DocumentRevisionDetail"];
export type DocumentRevisionPair = Schemas["DocumentRevisionPair"];
export type RevisionLinkedSuggestion = Schemas["RevisionLinkedSuggestion"];
export type DocumentPatchResponse = Schemas["DocumentPatchResponse"];
export type RefineSpanResponse = Schemas["RefineSpanResponse"];
export type SuggestionResolveResponse = Schemas["SuggestionResolveResponse"];

// ── Config / opciones públicas ───────────────────────────────────────────────
export type UiConfigResponse = Schemas["UiConfigResponse"];
export type OptionsResponse = Schemas["OptionsResponse"];
export type AoisResponse = Schemas["AoisResponse"];
export type AoiInfo = Schemas["AoiInfo"];
export type LabeledOption = Schemas["LabeledOption"];
export type ExperimentsResponse = Schemas["ExperimentsResponse"];
export type ExperimentItem = Schemas["ExperimentItem"];

// ── Refinements ──────────────────────────────────────────────────────────────
export type RefineSpanRequest = Schemas["RefineSpanRequest"];
export type LlmSuggestionResolveRequest = Schemas["LlmSuggestionResolveRequest"];

// ── Evaluator presets (seed de /requerimiento y /evaluadores) ────────────────
export type EvaluatorPreset = Schemas["EvaluatorPreset"];
export type EvaluatorPresetsResponse = Schemas["EvaluatorPresetsResponse"];

// ── Human evaluation (rúbrica autenticada) ───────────────────────────────────
export type HumanEvaluationSaveResponse = Schemas["HumanEvaluationSaveResponse"];

// ── Evaluation (rubrica + pairs publicos) ────────────────────────────────────
export type HumanRubricEvaluationRequest = Schemas["HumanRubricEvaluationRequest"];
export type RubricScores = Schemas["RubricScores"];
export type PublicCharacterIn = Schemas["PublicCharacterIn"];
export type PublicCharacterAttrs = Schemas["PublicCharacterAttrs"];
export type PairType = Schemas["PairType"];
export type PublicPairCreate = Schemas["PublicPairCreate"];
export type PublicPairOut = Schemas["PublicPairOut"];
export type PublicPairEvalIn = Schemas["PublicPairEvalIn"];
export type PublicPairSurveyIn = Schemas["PublicPairSurveyIn"];
export type PublicStoryOut = Schemas["PublicStoryOut"];
export type PublicPairDebug = Schemas["PublicPairDebug"];
export type PublicPairSideDebug = Schemas["PublicPairSideDebug"];
export type PublicPresetOut = Schemas["PublicPresetOut"];
export type PublicPresetsResponse = Schemas["PublicPresetsResponse"];
export type PublicNextPresetResponse = Schemas["PublicNextPresetResponse"];
export type EvaluatorTimingIn = Schemas["EvaluatorTimingIn"];

// ── Admin panel ──────────────────────────────────────────────────────────────
export type AdminOverview = Schemas["AdminOverview"];
export type AdminTimeseries = Schemas["AdminTimeseries"];
export type AdminBreakdown = Schemas["AdminBreakdown"];
export type AdminRecentActivity = Schemas["AdminRecentActivity"];
export type AdminActivityItem = Schemas["ActivityItem"];
export type AdminUsersPage = Schemas["AdminUsersPage"];
export type AdminUserRow = Schemas["AdminUserRow"];
export type AdminUserSummary = Schemas["AdminUserSummary"];
export type AdminGenerationsPage = Schemas["AdminGenerationsPage"];
export type AdminGenerationItem = Schemas["AdminGenerationItem"];
export type AdminGenerationDetail = Schemas["AdminGenerationDetail"];
export type AdminTopEndpoints = Schemas["AdminTopEndpoints"];
export type AdminTopEndpoint = Schemas["TopEndpoint"];
export type AdminSetRoleResponse = Schemas["AdminSetRoleResponse"];
export type AdminPairsPage = Schemas["AdminPairsPage"];
export type AdminPairItem = Schemas["AdminPairItem"];
export type AdminPairDetail = Schemas["AdminPairDetail"];
export type AdminPairJudgeEval = Schemas["AdminPairJudgeEval"];
export type AdminPairSurvey = Schemas["AdminPairSurvey"];
export type AdminPairStory = Schemas["AdminPairStory"];
export type AdminPairUserInput = Schemas["AdminPairUserInput"];
export type AdminPairCharacter = Schemas["AdminPairCharacter"];
export type AdminPairHumanEval = Schemas["AdminPairHumanEval"];
export type AdminJudgeEvaluation = Schemas["AdminJudgeEvaluation"];
export type AdminGenerationJudge = Schemas["AdminGenerationJudge"];
export type EvaluatorBalanceState = Schemas["EvaluatorBalanceState"];
export type EvaluatorBalanceUpdate = Schemas["EvaluatorBalanceUpdate"];
export type AdminSetRoleRequest = Schemas["SetAdminRequest"];
export type ExperimentWinRate = Schemas["ExperimentWinRate"];
export type ExperimentDimensions = Schemas["ExperimentDimensions"];
export type CollectionFunnel = Schemas["CollectionFunnel"];
export type CollectionEvaluators = Schemas["CollectionEvaluators"];
export type CollectionSurveys = Schemas["CollectionSurveys"];
export type AdminSurveyItem = Schemas["SurveyItem"];
export type EvaluatorTiming = Schemas["EvaluatorTiming"];
export type SystemTokens = Schemas["SystemTokens"];
export type SystemFailures = Schemas["SystemFailures"];
export type SystemLatency = Schemas["SystemLatency"];

// ── Errores estandar de FastAPI ──────────────────────────────────────────────
export type HTTPValidationError = Schemas["HTTPValidationError"];
export type ValidationError = Schemas["ValidationError"];
