from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
from uuid import uuid4

import pytest

from app.core.exceptions import ConflictError
from app.modules.organizations.schemas import InviteMemberRequest
from app.modules.organizations.service import invite_member, revoke_invitation


def _fake_session(scalar_side_effect: list[object]) -> AsyncMock:
    session = AsyncMock()
    session.scalar = AsyncMock(side_effect=scalar_side_effect)
    session.add = MagicMock()
    session.flush = AsyncMock()
    return session


async def test_invite_member_on_vercel_without_smtp_returns_direct_link(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("VERCEL", "1")
    org_id = uuid4()
    actor = SimpleNamespace(id=uuid4(), email="owner@example.com")
    session = _fake_session([None, None])
    payload = InviteMemberRequest(email="teammate@example.com", role="member")

    with (
        patch("app.modules.organizations.service.record_audit", new_callable=AsyncMock),
        patch("app.workers.tasks.send_invitation_task.delay") as celery_delay,
    ):
        invitation, raw_token, delivery_mode = await invite_member(session, org_id, actor, payload)  # type: ignore[arg-type]

    assert invitation.email == "teammate@example.com"
    assert invitation.role == "member"
    assert len(raw_token) >= 32
    assert delivery_mode == "direct_link"
    celery_delay.assert_not_called()


async def test_invite_member_falls_back_when_broker_unavailable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("VERCEL", raising=False)
    org_id = uuid4()
    actor = SimpleNamespace(id=uuid4(), email="owner@example.com")
    session = _fake_session([None, None])
    payload = InviteMemberRequest(email="teammate@example.com", role="admin")

    with (
        patch("app.modules.organizations.service.record_audit", new_callable=AsyncMock),
        patch(
            "app.workers.tasks.send_invitation_task.delay",
            side_effect=ConnectionError("broker down"),
        ),
    ):
        invitation, raw_token, delivery_mode = await invite_member(session, org_id, actor, payload)  # type: ignore[arg-type]

    assert invitation.email == "teammate@example.com"
    assert len(raw_token) >= 32
    assert delivery_mode == "direct_link"


async def test_revoke_invitation_marks_pending_as_revoked() -> None:
    inv = SimpleNamespace(
        id=uuid4(),
        organization_id=uuid4(),
        email="pending@example.com",
        status="pending",
        expires_at=datetime.now(UTC) + timedelta(days=5),
    )
    actor = SimpleNamespace(id=uuid4())
    session = _fake_session([inv])

    with patch("app.modules.organizations.service.record_audit", new_callable=AsyncMock):
        await revoke_invitation(
            session,
            organization_id=inv.organization_id,
            invitation_id=inv.id,
            actor=actor,  # type: ignore[arg-type]
        )

    assert inv.status == "revoked"


async def test_revoke_invitation_rejects_already_accepted() -> None:
    inv = SimpleNamespace(
        id=uuid4(),
        organization_id=uuid4(),
        email="accepted@example.com",
        status="accepted",
    )
    actor = SimpleNamespace(id=uuid4())
    session = _fake_session([inv])

    with pytest.raises(ConflictError):
        await revoke_invitation(
            session,
            organization_id=inv.organization_id,
            invitation_id=inv.id,
            actor=actor,  # type: ignore[arg-type]
        )
