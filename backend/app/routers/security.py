import math
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.database.session import get_db
from app.routers.deps import get_current_admin, require_superadmin
from app.models.admin_user import AdminUser
from app.models.system_models import AuditLog
from app.core.security import hash_password
from app.services.auth_service import AuthService
from app.schemas.admin import (
    AuditLogResponse,
    AuditLogPaginatedResponse,
    SecuritySummaryResponse,
    AdminUserResponse,
    AdminCreateRequest,
    AdminUpdateRequest,
    AdminStatusUpdateRequest,
    AdminResetPasswordRequest,
    MessageResponse,
)

router = APIRouter(prefix="/security", tags=["Audit Logs & Security Center"])


def _to_admin_response(admin: AdminUser) -> AdminUserResponse:
    return AdminUserResponse(
        id=admin.id,
        username=admin.username,
        email=admin.email,
        name=admin.full_name,
        role=admin.role,
        is_active=admin.is_active,
        last_login_at=admin.last_login_at,
        created_at=admin.created_at,
    )


@router.get("/summary", response_model=SecuritySummaryResponse)
def get_security_summary(
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Return Security & Audit overview KPIs."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)

    total_events = db.query(AuditLog).count()
    events_today = db.query(AuditLog).filter(AuditLog.created_at >= today_start).count()
    login_today = (
        db.query(AuditLog)
        .filter(
            AuditLog.created_at >= today_start,
            AuditLog.action.ilike("%LOGIN%"),
        )
        .count()
    )

    admins = db.query(AdminUser).all()
    total_admins = len(admins)
    active_admins = sum(1 for a in admins if a.is_active)
    superadmin_count = sum(1 for a in admins if a.role == "superadmin" and a.is_active)

    return SecuritySummaryResponse(
        total_audit_events=total_events,
        events_today=events_today,
        login_events_today=login_today,
        total_admins=total_admins,
        active_admins=active_admins,
        superadmin_count=superadmin_count,
    )


@router.get("/audit-logs", response_model=AuditLogPaginatedResponse)
def list_audit_logs(
    action: Optional[str] = Query(None),
    admin_id: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """List and filter system audit logs with pagination and distinct action metadata."""
    query = db.query(AuditLog)

    if action and action != "all":
        query = query.filter(AuditLog.action == action)
    if admin_id and admin_id != "all":
        query = query.filter(AuditLog.admin_id == admin_id)

    if start_date:
        try:
            start_dt = datetime.strptime(start_date.strip(), "%Y-%m-%d")
            query = query.filter(AuditLog.created_at >= start_dt)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD.")

    if end_date:
        try:
            end_dt = datetime.strptime(end_date.strip(), "%Y-%m-%d") + timedelta(days=1)
            query = query.filter(AuditLog.created_at < end_dt)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD.")

    admins = db.query(AdminUser).all()
    admin_map = {a.id: a for a in admins}

    if search:
        term = f"%{search.strip()}%"
        matching_admin_ids = [
            a.id
            for a in admins
            if search.strip().lower() in a.username.lower()
            or search.strip().lower() in a.full_name.lower()
        ]
        conds = [
            AuditLog.action.ilike(term),
            AuditLog.details.ilike(term),
            AuditLog.ip_address.ilike(term),
        ]
        if matching_admin_ids:
            conds.append(AuditLog.admin_id.in_(matching_admin_ids))
        query = query.filter(or_(*conds))

    total = query.count()
    total_pages = max(1, math.ceil(total / size))
    rows = (
        query.order_by(AuditLog.created_at.desc())
        .offset((page - 1) * size)
        .limit(size)
        .all()
    )

    distinct_actions = sorted(
        {r[0] for r in db.query(AuditLog.action).distinct().all() if r[0]}
    )

    items = []
    for r in rows:
        adm = admin_map.get(r.admin_id) if r.admin_id else None
        items.append(
            AuditLogResponse(
                id=r.id,
                admin_id=r.admin_id,
                admin_username=adm.username if adm else "System",
                admin_name=adm.full_name if adm else "System",
                action=r.action,
                ip_address=r.ip_address,
                details=r.details,
                created_at=r.created_at,
            )
        )

    return AuditLogPaginatedResponse(
        items=items,
        total=total,
        page=page,
        size=size,
        total_pages=total_pages,
        available_actions=distinct_actions,
    )


# -------------------------------------------------------------
# Admin User Management (Superadmin Restricted)
# -------------------------------------------------------------
@router.get("/admins", response_model=List[AdminUserResponse])
def list_admin_accounts(
    search: Optional[str] = Query(None),
    current_admin: AdminUser = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    """List all admin & superadmin accounts."""
    query = db.query(AdminUser)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                AdminUser.username.ilike(term),
                AdminUser.full_name.ilike(term),
                AdminUser.email.ilike(term),
            )
        )
    admins = query.order_by(AdminUser.created_at.desc()).all()
    return [_to_admin_response(a) for a in admins]


@router.post("/admins", response_model=AdminUserResponse, status_code=status.HTTP_201_CREATED)
def create_admin_account(
    req: AdminCreateRequest,
    request: Request,
    current_admin: AdminUser = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    """Create a new Admin or Superadmin user."""
    try:
        new_admin = AuthService.create_admin_user(db=db, request=req, creator_id=current_admin.id)
        return _to_admin_response(new_admin)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.put("/admins/{admin_id}", response_model=AdminUserResponse)
def update_admin_account(
    admin_id: str,
    req: AdminUpdateRequest,
    request: Request,
    current_admin: AdminUser = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    """Update admin user profile, role, or status."""
    admin = db.query(AdminUser).filter(AdminUser.id == admin_id).first()
    if not admin:
        raise HTTPException(status_code=404, detail="Admin account not found.")

    if admin.id == current_admin.id:
        if req.is_active is False:
            raise HTTPException(status_code=400, detail="You cannot deactivate your own active session account.")
        if req.role is not None and req.role != "superadmin":
            raise HTTPException(status_code=400, detail="You cannot demote your own superadmin role.")

    if req.email is not None:
        dup = (
            db.query(AdminUser)
            .filter(AdminUser.email.ilike(req.email.strip()), AdminUser.id != admin.id)
            .first()
        )
        if dup:
            raise HTTPException(status_code=400, detail="Email is already used by another admin.")
        admin.email = req.email.strip().lower()

    if req.full_name is not None:
        admin.full_name = req.full_name.strip()
    if req.role is not None:
        if req.role not in ("admin", "superadmin"):
            raise HTTPException(status_code=400, detail="Role must be 'admin' or 'superadmin'.")
        admin.role = req.role
    if req.is_active is not None:
        admin.is_active = req.is_active
    if req.password:
        admin.hashed_password = hash_password(req.password)

    admin.updated_at = datetime.now(timezone.utc)
    audit = AuditLog(
        admin_id=current_admin.id,
        action="UPDATE_ADMIN",
        ip_address=request.client.host if request.client else None,
        details=f"Updated admin '{admin.username}' (Role: {admin.role}, Active: {admin.is_active}).",
    )
    db.add(audit)
    db.commit()
    db.refresh(admin)
    return _to_admin_response(admin)


@router.patch("/admins/{admin_id}/status", response_model=AdminUserResponse)
def toggle_admin_status(
    admin_id: str,
    req: AdminStatusUpdateRequest,
    request: Request,
    current_admin: AdminUser = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    """Activate or deactivate an admin account."""
    admin = db.query(AdminUser).filter(AdminUser.id == admin_id).first()
    if not admin:
        raise HTTPException(status_code=404, detail="Admin account not found.")

    if admin.id == current_admin.id and not req.is_active:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own account.")

    if not req.is_active and admin.role == "superadmin":
        other_supers = (
            db.query(AdminUser)
            .filter(AdminUser.role == "superadmin", AdminUser.is_active == True, AdminUser.id != admin.id)
            .count()
        )
        if other_supers == 0:
            raise HTTPException(status_code=400, detail="Cannot deactivate the last active Superadmin.")

    admin.is_active = req.is_active
    admin.updated_at = datetime.now(timezone.utc)
    audit = AuditLog(
        admin_id=current_admin.id,
        action="TOGGLE_ADMIN_STATUS",
        ip_address=request.client.host if request.client else None,
        details=f"{'Activated' if req.is_active else 'Deactivated'} admin account '{admin.username}'.",
    )
    db.add(audit)
    db.commit()
    db.refresh(admin)
    return _to_admin_response(admin)


@router.patch("/admins/{admin_id}/reset-password", response_model=MessageResponse)
def reset_admin_password(
    admin_id: str,
    req: AdminResetPasswordRequest,
    request: Request,
    current_admin: AdminUser = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    """Reset password for an administrator account."""
    admin = db.query(AdminUser).filter(AdminUser.id == admin_id).first()
    if not admin:
        raise HTTPException(status_code=404, detail="Admin account not found.")

    admin.hashed_password = hash_password(req.new_password)
    admin.updated_at = datetime.now(timezone.utc)

    audit = AuditLog(
        admin_id=current_admin.id,
        action="RESET_ADMIN_PASSWORD",
        ip_address=request.client.host if request.client else None,
        details=f"Reset password for admin account '{admin.username}'.",
    )
    db.add(audit)
    db.commit()
    return MessageResponse(success=True, message=f"Password updated for {admin.username}.")


@router.delete("/admins/{admin_id}", response_model=MessageResponse)
def delete_admin_account(
    admin_id: str,
    request: Request,
    current_admin: AdminUser = Depends(require_superadmin),
    db: Session = Depends(get_db),
):
    """Delete an admin account (prevents self-deletion and deleting the last superadmin)."""
    admin = db.query(AdminUser).filter(AdminUser.id == admin_id).first()
    if not admin:
        raise HTTPException(status_code=404, detail="Admin account not found.")

    if admin.id == current_admin.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own account.")

    if admin.role == "superadmin":
        other_supers = (
            db.query(AdminUser)
            .filter(AdminUser.role == "superadmin", AdminUser.is_active == True, AdminUser.id != admin.id)
            .count()
        )
        if other_supers == 0:
            raise HTTPException(status_code=400, detail="Cannot delete the last remaining active Superadmin.")

    username = admin.username
    db.delete(admin)
    audit = AuditLog(
        admin_id=current_admin.id,
        action="DELETE_ADMIN",
        ip_address=request.client.host if request.client else None,
        details=f"Deleted admin account '{username}'.",
    )
    db.add(audit)
    db.commit()
    return MessageResponse(success=True, message=f"Admin account '{username}' deleted.")
