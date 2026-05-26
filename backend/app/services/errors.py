"""Domain-level exceptions. The API layer maps these to HTTP responses."""
from __future__ import annotations


class DomainError(Exception):
    """Base for expected business-rule failures (mapped to 4xx)."""

    code = "domain_error"
    http_status = 400

    def __init__(self, message: str, *, code: str | None = None):
        super().__init__(message)
        self.message = message
        if code:
            self.code = code


class NotFoundError(DomainError):
    code = "not_found"
    http_status = 404


class PermissionDeniedError(DomainError):
    code = "permission_denied"
    http_status = 403


class ValidationError(DomainError):
    code = "validation_error"
    http_status = 422


class ConflictError(DomainError):
    code = "conflict"
    http_status = 409


class TenantInactiveError(DomainError):
    code = "tenant_inactive"
    http_status = 402  # Payment Required — fits suspended/insufficient balance


class InsufficientBalanceError(DomainError):
    code = "insufficient_balance"
    http_status = 402


class AuthError(DomainError):
    code = "auth_error"
    http_status = 401
