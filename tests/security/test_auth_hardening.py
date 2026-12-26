from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest
from fastapi import Response
from starlette.requests import Request

from app.core.config import get_settings
from app.core.exceptions import AuthenticationError, ForbiddenError
from app.core.security import hash_password, token_fingerprint
from app.modules.auth.router import (
    CSRF_COOKIE_NAME,
    CSRF_HEADER_NAME,
    REFRESH_COOKIE_NAME,
    _resolve_refresh_token,
    _set_auth_cookies,
    extract_client_ip,
)
from app.modules.auth.schemas import RefreshRequest
from app.modules.auth.service import authenticate, revoke_refresh_token, rotate_refresh_token


def _make_request(
    *,
    headers: dict[str, str] | None = None,
    cookies: dict[str, str] | None = None,
    client_host: str = "10.0.0.5",
) -> Request:
    raw_headers: list[tuple[bytes, bytes]] = []
    for k, v in (headers or {}).items():
        raw_headers.append((k.lower().encode("latin-1"), v.encode("latin-1")))
    if cookies:
        cookie_str = "; ".join(f"{k}={v}" for k, v in cookies.items())
        raw_headers.append((b"cookie", cookie_str.encode("latin-1")))
    scope: dict[str, Any] = {
        "type": "http",
        "method": "POST",
        "path": "/api/v1/auth/refresh",
        "headers": raw_headers,
        "client": (client_host, 12345),
    }
    return Request(scope)


@pytest.mark.security
async def test_refresh_token_reuse_triggers_persisted_family_revocation() -> None:
    family_id = uuid4()
    user_id = uuid4()
    revoked_token = SimpleNamespace(
        user_id=user_id,
        family_id=family_id,
        token_hash=token_fingerprint("reused-token"),
        revoked_at=datetime.now(UTC) - timedelta(minutes=2),
        expires_at=datetime.now(UTC) + timedelta(days=10),
    )
    session = AsyncMock()
    session.scalar = AsyncMock(return_value=revoked_token)

    with patch(
        "app.modules.auth.service._revoke_token_family_persisted", new_callable=AsyncMock
    ) as revoke_persisted:
        with pytest.raises(AuthenticationError, match="reuse detected"):
            await rotate_refresh_token(session, "reused-token")

    revoke_persisted.assert_awaited_once()
    assert revoke_persisted.await_args is not None
    called_family_id, _ = revoke_persisted.await_args.args
    assert called_family_id == family_id


@pytest.mark.security
async def test_logout_revokes_entire_token_family() -> None:
    family_id = uuid4()
    active_token = SimpleNamespace(
        family_id=family_id,
        token_hash=token_fingerprint("active-token"),
        revoked_at=None,
    )
    session = AsyncMock()
    session.scalar = AsyncMock(return_value=active_token)

    with patch("app.modules.auth.service.revoke_token_family", new_callable=AsyncMock) as revoke_fam:
        await revoke_refresh_token(session, "active-token")

    revoke_fam.assert_awaited_once()
    assert revoke_fam.await_args is not None
    called_session, called_family_id, _ = revoke_fam.await_args.args
    assert called_session is session
    assert called_family_id == family_id


@pytest.mark.security
async def test_authenticate_unknown_user_runs_dummy_argon2_verify() -> None:
    session = AsyncMock()
    session.scalar = AsyncMock(return_value=None)

    with patch("app.modules.auth.service.verify_dummy_password") as dummy_verify:
        with pytest.raises(AuthenticationError, match="Invalid email or password"):
            await authenticate(session, "nobody@example.com", "StrongPassword123!")

    dummy_verify.assert_called_once_with("StrongPassword123!")


@pytest.mark.security
async def test_authenticate_rehashes_password_when_needed() -> None:
    old_hash = hash_password("StrongPassword123!")
    user = SimpleNamespace(email="a@example.com", password_hash=old_hash, is_active=True)
    session = AsyncMock()
    session.scalar = AsyncMock(return_value=user)

    with patch("app.modules.auth.service.needs_password_rehash", return_value=True):
        authenticated = await authenticate(session, "a@example.com", "StrongPassword123!")

    assert authenticated is user
    assert user.password_hash != old_hash


@pytest.mark.security
def test_extract_client_ip_ignores_spoofed_headers_when_untrusted(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.setenv("TRUST_PROXY_HEADERS", "false")
    get_settings.cache_clear()
    try:
        req = _make_request(
            headers={"X-Forwarded-For": "1.2.3.4, 5.6.7.8"},
            client_host="10.0.0.9",
        )
        assert extract_client_ip(req) == "10.0.0.9"
    finally:
        get_settings.cache_clear()


@pytest.mark.security
def test_extract_client_ip_uses_rightmost_hop_when_trusted(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TRUST_PROXY_HEADERS", "true")
    get_settings.cache_clear()
    try:
        req = _make_request(
            headers={"X-Forwarded-For": "spoofed-client, 203.0.113.42"},
            client_host="10.0.0.9",
        )
        assert extract_client_ip(req) == "203.0.113.42"
    finally:
        get_settings.cache_clear()


@pytest.mark.security
def test_cookie_refresh_requires_matching_csrf_token() -> None:
    # Missing CSRF header -> 403
    req_missing = _make_request(
        cookies={REFRESH_COOKIE_NAME: "raw-refresh", CSRF_COOKIE_NAME: "csrf-123"},
    )
    with pytest.raises(ForbiddenError):
        _resolve_refresh_token(req_missing, None)

    # Mismatched CSRF header -> 403
    req_mismatch = _make_request(
        cookies={REFRESH_COOKIE_NAME: "raw-refresh", CSRF_COOKIE_NAME: "csrf-123"},
        headers={CSRF_HEADER_NAME: "wrong-csrf"},
    )
    with pytest.raises(ForbiddenError):
        _resolve_refresh_token(req_mismatch, None)

    # Matching CSRF header -> returns cookie token
    req_valid = _make_request(
        cookies={REFRESH_COOKIE_NAME: "raw-refresh", CSRF_COOKIE_NAME: "csrf-123"},
        headers={CSRF_HEADER_NAME: "csrf-123"},
    )
    assert _resolve_refresh_token(req_valid, None) == "raw-refresh"

    # Explicit JSON body bypasses cookie/CSRF (non-browser API client)
    req_api = _make_request()
    assert _resolve_refresh_token(req_api, RefreshRequest(refresh_token="body-token")) == "body-token"


@pytest.mark.security
def test_auth_cookies_set_httponly_and_csrf_flags() -> None:
    response = Response()
    _set_auth_cookies(response, "secret-refresh-value")
    set_cookies = response.headers.getlist("set-cookie")
    assert len(set_cookies) == 2

    refresh_header = next(c for c in set_cookies if c.startswith(f"{REFRESH_COOKIE_NAME}="))
    csrf_header = next(c for c in set_cookies if c.startswith(f"{CSRF_COOKIE_NAME}="))

    assert "HttpOnly" in refresh_header
    assert "Path=/api/v1/auth" in refresh_header
    assert "SameSite=lax" in refresh_header.lower().replace("samesite=lax", "SameSite=lax")
    assert "HttpOnly" not in csrf_header
    assert "Path=/" in csrf_header
    _ = MagicMock()
