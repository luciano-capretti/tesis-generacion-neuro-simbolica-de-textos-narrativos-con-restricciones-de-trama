"""SHIM — la implementación vive en `src.domains.admin.repositories.*`.

Este módulo re-exporta los nombres públicos del package para preservar los
imports históricos durante el chain del refactor:

    from src.domains.admin.admin_repository import AdminRepository
    from src.domains.admin.admin_repository import SetAdminResult

Cuando los call sites apunten directamente a
`src.domains.admin.repositories.*` (o, después de R4, a
`src.domains.admin.repositories.*`), este shim se elimina.

Spec: docs/specs/2026-05-16-backend-restructure/ (R2.2).
"""

from src.domains.admin.repositories import AdminRepository, SetAdminResult

__all__ = ["AdminRepository", "SetAdminResult"]
