import html
import smtplib
from email.message import EmailMessage
from urllib.parse import quote

import httpx

from app.core.config import get_settings

RESEND_EMAILS_URL = "https://api.resend.com/emails"


def _build_invite_url(invitation_token: str) -> str | None:
    base = get_settings().app_public_url.strip().rstrip("/")
    if not base:
        return None
    return f"{base}/?invite={quote(invitation_token)}"


def _build_invitation_copy(
    organization_name: str,
    invitation_token: str,
    *,
    is_local_mailpit: bool,
) -> tuple[str, str, str]:
    subject = f"Invitation to join {organization_name} on TenantFlow"
    invite_url = _build_invite_url(invitation_token)

    lines = [
        f"You have been invited to join {organization_name} on TenantFlow.",
        "",
    ]
    if invite_url:
        lines.append(f"Accept your invitation: {invite_url}")
    lines.append(f"Invitation token: {invitation_token}")
    if is_local_mailpit:
        lines.append("This local-development message is captured by Mailpit.")
    plain_body = "\n".join(lines)

    safe_org = html.escape(organization_name)
    safe_token = html.escape(invitation_token)
    cta_html = ""
    if invite_url:
        safe_url = html.escape(invite_url, quote=True)
        cta_html = (
            f'<p style="margin:24px 0">'
            f'<a href="{safe_url}" style="display:inline-block;padding:12px 22px;'
            f"background:#060608;color:#ffffff;text-decoration:none;border-radius:999px;"
            f'font-weight:600">Accept Invitation</a></p>'
        )
    html_body = (
        '<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;'
        'padding:28px;color:#070709">'
        f'<h2 style="margin:0 0 12px">You&#39;re invited to {safe_org}</h2>'
        '<p style="color:#46495c;line-height:1.55">Click the button below to accept your '
        "workspace invitation. Sign in or create an account with this email address.</p>"
        f"{cta_html}"
        '<p style="font-size:13px;color:#676b80;margin:16px 0 6px">Or paste this invitation token:</p>'
        f'<code style="display:block;padding:10px 12px;background:#f2f4fb;border-radius:8px;'
        f'word-break:break-all;font-size:12.5px">{safe_token}</code>'
        "</div>"
    )
    return subject, plain_body, html_body


def _send_via_resend(
    *,
    api_key: str,
    from_email: str,
    to_email: str,
    subject: str,
    plain_body: str,
    html_body: str,
) -> None:
    response = httpx.post(
        RESEND_EMAILS_URL,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json={
            "from": from_email,
            "to": [to_email],
            "subject": subject,
            "text": plain_body,
            "html": html_body,
        },
        timeout=10.0,
    )
    if response.status_code >= 400:
        raise RuntimeError(f"Resend API rejected email ({response.status_code}): {response.text}")


def _send_via_smtp(
    *,
    to_email: str,
    subject: str,
    plain_body: str,
    html_body: str,
) -> None:
    settings = get_settings()
    message = EmailMessage()
    message["Subject"] = subject
    message["From"] = settings.mail_from
    message["To"] = to_email
    message.set_content(plain_body)
    message.add_alternative(html_body, subtype="html")

    smtp_cls = smtplib.SMTP_SSL if settings.mail_use_ssl else smtplib.SMTP
    with smtp_cls(settings.mail_host, settings.mail_port, timeout=10) as smtp:
        if not settings.mail_use_ssl and settings.mail_use_tls:
            smtp.starttls()
        if settings.mail_username:
            smtp.login(settings.mail_username, settings.mail_password)
        smtp.send_message(message)


def send_invitation_email(to_email: str, organization_name: str, invitation_token: str) -> None:
    settings = get_settings()
    is_local_mailpit = settings.mail_host in {"localhost", "127.0.0.1"} and not settings.resend_api_key
    subject, plain_body, html_body = _build_invitation_copy(
        organization_name,
        invitation_token,
        is_local_mailpit=is_local_mailpit,
    )
    if settings.resend_api_key:
        _send_via_resend(
            api_key=settings.resend_api_key,
            from_email=settings.mail_from,
            to_email=to_email,
            subject=subject,
            plain_body=plain_body,
            html_body=html_body,
        )
        return
    _send_via_smtp(
        to_email=to_email,
        subject=subject,
        plain_body=plain_body,
        html_body=html_body,
    )
