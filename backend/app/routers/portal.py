from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.project import PortalReviewRequest, PublicPortalApprovalOut, PublicPortalOut
from app.security.rate_limit import client_ip, portal_rate_limiter
from app.services import portal_service

router = APIRouter(prefix="/api/portal", tags=["Public Client Portal"])


@router.get("/{token}", response_model=PublicPortalOut)
def get_public_portal(token: str, db: Session = Depends(get_db)):
    return portal_service.get_public_portal_by_token(db, token)


@router.post("/{token}/approvals/{approval_id}/review", response_model=PublicPortalApprovalOut)
def review_portal_approval(
    token: str,
    approval_id: str,
    payload: PortalReviewRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    portal_rate_limiter.check(f"portal_review:{client_ip(request)}:{token[:12]}")
    return portal_service.submit_portal_review(db, token, approval_id, payload)
