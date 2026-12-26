from unittest.mock import MagicMock, patch

import pytest

from app.core.config import get_settings
from app.integrations.email import _build_invitation_copy, send_invitation_email


def test_build_invitation_copy_includes_url_and_escapes_html(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_PUBLIC_URL", "https://tenantflow.example.com/")
    get_settings.cache_clear()
    try:
        subject, plain, html_body = _build_invitation_copy(
            "Acme <Studio>",
            "tok_12345",
            is_local_mailpit=False,
        )
    finally:
        get_settings.cache_clear()

    assert "Acme <Studio>" in subject
    assert "https://tenantflow.example.com/?invite=tok_12345" in plain
    assert "Mailpit" not in plain
    assert "Acme &lt;Studio&gt;" in html_body
    assert "Accept Invitation" in html_body


def test_send_invitation_email_uses_resend_when_key_configured(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("RESEND_API_KEY", "re_test_key")
    monkeypatch.setenv("MAIL_FROM", "TenantFlow <noreply@example.com>")
    monkeypatch.setenv("APP_PUBLIC_URL", "https://tenantflow.example.com")
    get_settings.cache_clear()

    mock_response = MagicMock(status_code=200, text="{}")
    try:
        with patch("app.integrations.email.httpx.post", return_value=mock_response) as post_mock:
            send_invitation_email("user@example.com", "Acme", "tok_abc")
    finally:
        get_settings.cache_clear()

    post_mock.assert_called_once()
    call_kwargs = post_mock.call_args.kwargs
    assert call_kwargs["headers"]["Authorization"] == "Bearer re_test_key"
    assert call_kwargs["json"]["to"] == ["user@example.com"]
    assert call_kwargs["json"]["from"] == "TenantFlow <noreply@example.com>"


def test_send_invitation_email_uses_smtp_tls_and_auth(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("RESEND_API_KEY", raising=False)
    monkeypatch.setenv("MAIL_HOST", "smtp.example.com")
    monkeypatch.setenv("MAIL_PORT", "587")
    monkeypatch.setenv("MAIL_USERNAME", "smtp-user")
    monkeypatch.setenv("MAIL_PASSWORD", "smtp-pass")
    monkeypatch.setenv("MAIL_USE_TLS", "true")
    monkeypatch.setenv("MAIL_USE_SSL", "false")
    get_settings.cache_clear()

    mock_smtp = MagicMock()
    mock_smtp.__enter__.return_value = mock_smtp
    try:
        with patch("app.integrations.email.smtplib.SMTP", return_value=mock_smtp) as smtp_cls:
            send_invitation_email("user@example.com", "Acme", "tok_xyz")
    finally:
        get_settings.cache_clear()

    smtp_cls.assert_called_once_with("smtp.example.com", 587, timeout=10)
    mock_smtp.starttls.assert_called_once()
    mock_smtp.login.assert_called_once_with("smtp-user", "smtp-pass")
    mock_smtp.send_message.assert_called_once()
