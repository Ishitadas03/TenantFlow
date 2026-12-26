from fastapi import APIRouter, Body, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.dependencies import get_current_user
from app.core.exceptions import AuthenticationError, ForbiddenError
from app.core.security import constant_time_equals, new_csrf_token
from app.db.models import User
from app.db.session import get_session
from app.infra.rate_limit import check_rate_limit
from app.infra.redis import get_redis
from app.modules.auth.schemas import (
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    TokenPair,
    UserResponse,
)
from app.modules.auth.service import (
    authenticate,
    issue_token_pair,
    register_user,
    revoke_refresh_token,
    rotate_refresh_token,
)
from app.observability.metrics import RATE_LIMIT_REJECTIONS

router = APIRouter(prefix="/auth", tags=["Authentication"])

REFRESH_COOKIE_NAME = "tf_refresh_token"
CSRF_COOKIE_NAME = "tf_csrf_token"
CSRF_HEADER_NAME = "X-CSRF-Token"
REFRESH_COOKIE_PATH = "/api/v1/auth"


def extract_client_ip(request: Request) -> str:
    """Return the client IP, honoring proxy headers only when explicitly trusted."""
    settings = get_settings()
    if settings.should_trust_proxy_headers:
        forwarded_for = request.headers.get("X-Forwarded-For", "")
        hops = [part.strip() for part in forwarded_for.split(",") if part.strip()]
        if hops:
            # Rightmost entry is appended by the trusted edge proxy (e.g. Vercel),
            # preventing client-prepended spoofed values from bypassing rate limits.
            return hops[-1]
        real_ip = request.headers.get("X-Real-IP", "").strip()
        if real_ip:
            return real_ip
    return request.client.host if request.client else "unknown"


async def _enforce_rate_limit(
    request: Request,
    *,
    scope: str,
    limit: int,
    window_seconds: int,
    detail: str,
) -> None:
    redis = await get_redis()
    try:
        client_ip = extract_client_ip(request)
        result = await check_rate_limit(
            redis,
            f"ratelimit:{scope}:{client_ip}",
            limit=limit,
            window_seconds=window_seconds,
        )
    finally:
        await redis.aclose()
    if not result.allowed:
        RATE_LIMIT_REJECTIONS.labels(scope=scope).inc()
        raise HTTPException(
            status_code=429,
            detail=detail,
            headers={"Retry-After": str(result.retry_after)},
        )


def _set_auth_cookies(response: Response, refresh_token: str) -> None:
    settings = get_settings()
    max_age = settings.refresh_token_days * 24 * 60 * 60
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=max_age,
        httponly=True,
        secure=settings.use_secure_cookies,
        samesite=settings.cookie_samesite,
        path=REFRESH_COOKIE_PATH,
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=new_csrf_token(),
        max_age=max_age,
        httponly=False,
        secure=settings.use_secure_cookies,
        samesite=settings.cookie_samesite,
        path="/",
    )


def _clear_auth_cookies(response: Response) -> None:
    settings = get_settings()
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=REFRESH_COOKIE_PATH,
        httponly=True,
        secure=settings.use_secure_cookies,
        samesite=settings.cookie_samesite,
    )
    response.delete_cookie(
        key=CSRF_COOKIE_NAME,
        path="/",
        httponly=False,
        secure=settings.use_secure_cookies,
        samesite=settings.cookie_samesite,
    )


def _resolve_refresh_token(request: Request, payload: RefreshRequest | None) -> str | None:
    """Accept either an explicit JSON body token (API clients) or HttpOnly cookie + CSRF."""
    if payload is not None and payload.refresh_token:
        return payload.refresh_token

    cookie_token = request.cookies.get(REFRESH_COOKIE_NAME)
    if not cookie_token:
        return None

    csrf_cookie = request.cookies.get(CSRF_COOKIE_NAME)
    csrf_header = request.headers.get(CSRF_HEADER_NAME)
    if not csrf_cookie or not csrf_header or not constant_time_equals(csrf_cookie, csrf_header):
        raise ForbiddenError("CSRF_VALIDATION_FAILED", "Missing or invalid CSRF token")
    return cookie_token


async def _issue_login_tokens(
    request: Request,
    response: Response,
    session: AsyncSession,
    *,
    email: str,
    password: str,
) -> TokenPair:
    await _enforce_rate_limit(
        request,
        scope="login_ip",
        limit=10,
        window_seconds=60,
        detail="Too many login attempts",
    )
    user = await authenticate(session, email, password)
    pair = await issue_token_pair(session, user)
    _set_auth_cookies(response, pair.refresh_token)
    return pair


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(
    request: Request,
    payload: RegisterRequest,
    session: AsyncSession = Depends(get_session),
) -> UserResponse:
    await _enforce_rate_limit(
        request,
        scope="register_ip",
        limit=5,
        window_seconds=60,
        detail="Too many registration attempts",
    )
    user = await register_user(session, payload)
    return UserResponse(id=str(user.id), email=user.email, full_name=user.full_name)


@router.post("/login", response_model=TokenPair)
async def login(
    request: Request,
    response: Response,
    payload: LoginRequest,
    session: AsyncSession = Depends(get_session),
) -> TokenPair:
    return await _issue_login_tokens(
        request,
        response,
        session,
        email=str(payload.email),
        password=payload.password,
    )


@router.post(
    "/token",
    response_model=TokenPair,
    summary="OAuth2 password-flow token endpoint",
)
async def oauth2_token(
    request: Request,
    response: Response,
    form: OAuth2PasswordRequestForm = Depends(),
    session: AsyncSession = Depends(get_session),
) -> TokenPair:
    return await _issue_login_tokens(
        request,
        response,
        session,
        email=form.username,
        password=form.password,
    )


@router.post("/refresh", response_model=TokenPair)
async def refresh(
    request: Request,
    response: Response,
    payload: RefreshRequest | None = Body(default=None),
    session: AsyncSession = Depends(get_session),
) -> TokenPair:
    await _enforce_rate_limit(
        request,
        scope="refresh_ip",
        limit=30,
        window_seconds=60,
        detail="Too many token refresh attempts",
    )
    raw_token = _resolve_refresh_token(request, payload)
    if not raw_token:
        raise AuthenticationError("Refresh token is required")
    pair = await rotate_refresh_token(session, raw_token)
    _set_auth_cookies(response, pair.refresh_token)
    return pair


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    request: Request,
    response: Response,
    payload: RefreshRequest | None = Body(default=None),
    session: AsyncSession = Depends(get_session),
) -> None:
    raw_token = _resolve_refresh_token(request, payload)
    if raw_token:
        await revoke_refresh_token(session, raw_token)
    _clear_auth_cookies(response)


@router.get("/me", response_model=UserResponse)
async def me(user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse(id=str(user.id), email=user.email, full_name=user.full_name)
