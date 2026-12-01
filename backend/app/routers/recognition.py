import json
import math
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Dict
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.database.session import get_db
from app.routers.deps import get_current_admin
from app.models.admin_user import AdminUser
from app.models.system_models import (
    Employee,
    Factory,
    Department,
    FaceTemplate,
    EmotionLog,
    AuditLog,
)
from app.schemas.admin import (
    RecognitionLogResponse,
    EmotionCaptureRequest,
    CameraAnalyzeRequest,
    CameraAnalyzeResponse,
    EmotionSummaryResponse,
    EmotionPaginatedResponse,
    MessageResponse,
)
from app.services.emotion_engine import analyze_smile_from_image
from app.services.face_engine import (
    decode_base64_image,
    detect_and_crop_face,
    extract_face_embedding,
    decompress_embedding,
    compute_cosine_similarity,
)

router = APIRouter(prefix="/recognition", tags=["Emotion Monitoring & Recognition"])


def _parse_date_range(
    start_date: Optional[str],
    end_date: Optional[str],
):
    start_dt = None
    end_dt = None
    if start_date:
        try:
            start_dt = datetime.strptime(start_date.strip(), "%Y-%m-%d").replace(tzinfo=timezone.utc)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD.")
    if end_date:
        try:
            # Include entire end_date day up to 23:59:59
            end_dt = datetime.strptime(end_date.strip(), "%Y-%m-%d").replace(
                tzinfo=timezone.utc
            ) + timedelta(days=1)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD.")
    return start_dt, end_dt


def _apply_emotion_filters(
    query,
    factory_id: Optional[str] = None,
    department_id: Optional[str] = None,
    employee_id: Optional[str] = None,
    emotion: Optional[str] = None,
    status_filter: Optional[str] = None,
    search: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    if factory_id:
        query = query.filter(EmotionLog.factory_id == factory_id)
    if department_id:
        query = query.filter(EmotionLog.department_id == department_id)
    if employee_id:
        query = query.filter(
            or_(
                EmotionLog.employee_id == employee_id,
                EmotionLog.employee_uuid == employee_id,
            )
        )
    if emotion and emotion != "all":
        query = query.filter(EmotionLog.dominant_emotion == emotion.lower())
    if status_filter and status_filter != "all":
        query = query.filter(EmotionLog.status == status_filter.lower())
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                EmotionLog.employee_name.ilike(term),
                EmotionLog.employee_id.ilike(term),
                EmotionLog.device_id.ilike(term),
                EmotionLog.factory_name.ilike(term),
                EmotionLog.department_name.ilike(term),
            )
        )

    start_dt, end_dt = _parse_date_range(start_date, end_date)
    if start_dt:
        query = query.filter(EmotionLog.timestamp >= start_dt.replace(tzinfo=None))
    if end_dt:
        query = query.filter(EmotionLog.timestamp < end_dt.replace(tzinfo=None))

    return query


def _resolve_employee_context(db: Session, identifier: str):
    emp = (
        db.query(Employee)
        .filter(
            or_(Employee.id == identifier, Employee.employee_id == identifier),
            Employee.is_deleted == False,
        )
        .first()
    )
    if not emp:
        raise HTTPException(status_code=404, detail=f"Employee '{identifier}' not found.")

    fac = db.query(Factory).filter(Factory.id == emp.factory_id).first() if emp.factory_id else None
    dept = db.query(Department).filter(Department.id == emp.department_id).first() if emp.department_id else None
    return emp, fac, dept


@router.post("/capture", response_model=RecognitionLogResponse, status_code=status.HTTP_201_CREATED)
def capture_emotion_log(
    req: EmotionCaptureRequest,
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """
    Ingest an emotion / smile score record from a camera, biometric kiosk, or admin console.
    If image_base64 is included without explicit smile_score, analyzes smile automatically via OpenCV.
    Automatically links Factory and Department context from the Employee record.
    """
    emp, fac, dept = _resolve_employee_context(db, req.employee_id)

    smile_score = req.smile_score
    confidence = req.confidence if req.confidence is not None else 0.95
    dominant_emotion = (req.dominant_emotion or "happy").lower()
    breakdown_dict = req.emotion_breakdown

    if req.image_base64 and smile_score is None:
        ok, analysis = analyze_smile_from_image(req.image_base64)
        if not ok:
            raise HTTPException(status_code=400, detail=analysis.get("message", "Image analysis failed."))
        smile_score = analysis["smile_score"]
        confidence = analysis["confidence"]
        dominant_emotion = analysis["dominant_emotion"]
        breakdown_dict = analysis["emotion_breakdown"]

    if smile_score is None:
        raise HTTPException(
            status_code=400,
            detail="Provide either smile_score (0-100) or image_base64 for automatic smile detection.",
        )

    if not breakdown_dict:
        breakdown_dict = {
            dominant_emotion: round(min(1.0, smile_score / 100.0 if dominant_emotion == "happy" else 0.75), 3)
        }

    # Auto-derive status if not explicitly passed
    derived_status = req.status
    if not derived_status:
        if confidence < 0.5:
            derived_status = "rejected"
        elif smile_score < 45.0 or dominant_emotion in ("sad", "angry", "stressed"):
            derived_status = "flagged"
        else:
            derived_status = "verified"

    log = EmotionLog(
        employee_uuid=emp.id,
        employee_id=emp.employee_id,
        employee_name=emp.full_name,
        factory_id=fac.id if fac else None,
        factory_name=fac.name if fac else None,
        department_id=dept.id if dept else None,
        department_name=dept.name if dept else emp.department,
        smile_score=round(float(smile_score), 1),
        confidence=round(float(confidence), 3),
        dominant_emotion=dominant_emotion,
        emotion_breakdown=json.dumps(breakdown_dict),
        verification_method=req.verification_method or "kiosk",
        device_id=req.device_id or "KIOSK-01",
        status=derived_status,
        notes=req.notes.strip() if req.notes else None,
        raw_payload=json.dumps({
            "source": req.verification_method,
            "device_id": req.device_id,
            "smile_score": smile_score,
            "dominant_emotion": dominant_emotion,
        }),
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return log


@router.post("/analyze-camera", response_model=CameraAnalyzeResponse)
def analyze_camera_and_log_emotion(
    req: CameraAnalyzeRequest,
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """
    Live Camera / Kiosk scan:
    1. Measures smile score & emotion via OpenCV Haar cascade analysis.
    2. If employee_id is omitted, identifies the employee via 1:N Face Biometrics.
    3. Saves a verified/flagged EmotionLog entry if an employee is matched or supplied.
    """
    ok, analysis = analyze_smile_from_image(req.image_base64)
    if not ok:
        raise HTTPException(status_code=400, detail=analysis.get("message", "Invalid camera image."))

    matched_emp = None
    face_confidence = 0.0

    if req.employee_id:
        matched_emp, fac, dept = _resolve_employee_context(db, req.employee_id)
        face_confidence = 1.0
    else:
        probe_img = decode_base64_image(req.image_base64)
        _, cropped, _, _ = detect_and_crop_face(probe_img, target_size=(128, 128))
        if cropped is not None:
            probe_vec = extract_face_embedding(cropped)
            all_templates = db.query(FaceTemplate).all()
            best_score = 0.0
            best_emp_id = None
            for t in all_templates:
                if not t.embedding:
                    continue
                try:
                    vec = decompress_embedding(t.embedding)
                    score = compute_cosine_similarity(probe_vec, vec)
                    if score > best_score:
                        best_score = score
                        best_emp_id = t.employee_id
                except Exception:
                    continue

            if best_score >= 0.65 and best_emp_id:
                matched_emp = (
                    db.query(Employee)
                    .filter(Employee.id == best_emp_id, Employee.is_deleted == False)
                    .first()
                )
                face_confidence = best_score

    if not matched_emp:
        return CameraAnalyzeResponse(
            identified=False,
            employee_id=None,
            employee_name=None,
            face_confidence=round(face_confidence, 3),
            smile_score=analysis["smile_score"],
            confidence=analysis["confidence"],
            dominant_emotion=analysis["dominant_emotion"],
            emotion_breakdown=analysis["emotion_breakdown"],
            log=None,
            message=(
                f"Smile detected ({analysis['smile_score']}%), but no enrolled employee matched "
                f"in Face Biometrics. Select an employee manually or enroll their face first."
            ),
        )

    fac = db.query(Factory).filter(Factory.id == matched_emp.factory_id).first() if matched_emp.factory_id else None
    dept = db.query(Department).filter(Department.id == matched_emp.department_id).first() if matched_emp.department_id else None

    derived_status = (
        "flagged"
        if analysis["smile_score"] < 45.0 or analysis["dominant_emotion"] in ("sad", "stressed", "angry")
        else "verified"
    )

    log = EmotionLog(
        employee_uuid=matched_emp.id,
        employee_id=matched_emp.employee_id,
        employee_name=matched_emp.full_name,
        factory_id=fac.id if fac else None,
        factory_name=fac.name if fac else None,
        department_id=dept.id if dept else None,
        department_name=dept.name if dept else matched_emp.department,
        smile_score=analysis["smile_score"],
        confidence=analysis["confidence"],
        dominant_emotion=analysis["dominant_emotion"],
        emotion_breakdown=json.dumps(analysis["emotion_breakdown"]),
        verification_method=req.verification_method or "face",
        device_id=req.device_id or "WEB-CAM-KIOSK",
        status=derived_status,
        notes=req.notes,
        raw_payload=json.dumps(analysis),
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    return CameraAnalyzeResponse(
        identified=True,
        employee_id=matched_emp.employee_id,
        employee_name=matched_emp.full_name,
        face_confidence=round(face_confidence, 3),
        smile_score=analysis["smile_score"],
        confidence=analysis["confidence"],
        dominant_emotion=analysis["dominant_emotion"],
        emotion_breakdown=analysis["emotion_breakdown"],
        log=log,
        message=f"Logged {analysis['dominant_emotion']} ({analysis['smile_score']}% Smile Score) for {matched_emp.full_name}.",
    )


@router.get("/summary", response_model=EmotionSummaryResponse)
def get_emotion_summary(
    factory_id: Optional[str] = Query(None),
    department_id: Optional[str] = Query(None),
    employee_id: Optional[str] = Query(None),
    emotion: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Return KPI metrics & emotion distribution for filtered Emotion Monitoring view."""
    query = _apply_emotion_filters(
        db.query(EmotionLog),
        factory_id=factory_id,
        department_id=department_id,
        employee_id=employee_id,
        emotion=emotion,
        status_filter=status_filter,
        search=search,
        start_date=start_date,
        end_date=end_date,
    )
    rows = query.all()
    total = len(rows)

    if total == 0:
        return EmotionSummaryResponse(
            total_scans=0,
            average_smile_score=0.0,
            positive_count=0,
            positive_rate=0.0,
            flagged_count=0,
            emotion_distribution={},
        )

    avg_score = round(sum(r.smile_score for r in rows) / total, 1)
    positive_cnt = sum(1 for r in rows if r.smile_score >= 60.0)
    flagged_cnt = sum(1 for r in rows if r.status == "flagged")

    dist: Dict[str, int] = {}
    for r in rows:
        key = (r.dominant_emotion or "happy").lower()
        dist[key] = dist.get(key, 0) + 1

    return EmotionSummaryResponse(
        total_scans=total,
        average_smile_score=avg_score,
        positive_count=positive_cnt,
        positive_rate=round((positive_cnt / total) * 100.0, 1),
        flagged_count=flagged_cnt,
        emotion_distribution=dist,
    )


@router.get("/logs", response_model=List[RecognitionLogResponse])
def get_recognition_logs(
    limit: int = Query(50, ge=1, le=500),
    factory_id: Optional[str] = Query(None),
    department_id: Optional[str] = Query(None),
    employee_id: Optional[str] = Query(None),
    emotion: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Fetch recent face and smile recognition activity logs (backward-compatible array)."""
    query = _apply_emotion_filters(
        db.query(EmotionLog),
        factory_id=factory_id,
        department_id=department_id,
        employee_id=employee_id,
        emotion=emotion,
        status_filter=status_filter,
        search=search,
        start_date=start_date,
        end_date=end_date,
    )
    return query.order_by(EmotionLog.timestamp.desc()).limit(limit).all()


@router.get("/history", response_model=EmotionPaginatedResponse)
def get_emotion_history_paginated(
    factory_id: Optional[str] = Query(None),
    department_id: Optional[str] = Query(None),
    employee_id: Optional[str] = Query(None),
    emotion: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    size: int = Query(15, ge=1, le=100),
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Paginated emotion logs history with date, factory, department, employee, and mood filters."""
    query = _apply_emotion_filters(
        db.query(EmotionLog),
        factory_id=factory_id,
        department_id=department_id,
        employee_id=employee_id,
        emotion=emotion,
        status_filter=status_filter,
        search=search,
        start_date=start_date,
        end_date=end_date,
    )
    total = query.count()
    total_pages = max(1, math.ceil(total / size))
    items = (
        query.order_by(EmotionLog.timestamp.desc())
        .offset((page - 1) * size)
        .limit(size)
        .all()
    )

    return EmotionPaginatedResponse(
        items=items,
        total=total,
        page=page,
        size=size,
        total_pages=total_pages,
    )


@router.get("/employees/{employee_id}/history", response_model=List[RecognitionLogResponse])
def get_employee_emotion_timeline(
    employee_id: str,
    limit: int = Query(50, ge=1, le=200),
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Return chronological emotion & smile score timeline for a single employee."""
    logs = (
        db.query(EmotionLog)
        .filter(
            or_(
                EmotionLog.employee_id == employee_id,
                EmotionLog.employee_uuid == employee_id,
            )
        )
        .order_by(EmotionLog.timestamp.desc())
        .limit(limit)
        .all()
    )
    return logs


@router.delete("/logs/{log_id}", response_model=MessageResponse)
def delete_emotion_log(
    log_id: str,
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Delete an individual emotion log entry."""
    log = db.query(EmotionLog).filter(EmotionLog.id == log_id).first()
    if not log:
        raise HTTPException(status_code=404, detail="Emotion log record not found.")

    audit = AuditLog(
        admin_id=current_admin.id,
        action="DELETE_EMOTION_LOG",
        details=f"Deleted emotion log {log.id} for '{log.employee_name}' ({log.smile_score}%).",
    )
    db.add(audit)
    db.delete(log)
    db.commit()

    return MessageResponse(success=True, message="Emotion log record deleted.")
