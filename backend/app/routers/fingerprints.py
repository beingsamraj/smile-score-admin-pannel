import os
import uuid
import hashlib
from typing import List, Optional
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.database.session import get_db
from app.routers.deps import get_current_admin
from app.models.admin_user import AdminUser
from app.models.system_models import (
    Employee,
    Factory,
    Department,
    HRAccount,
    FaceTemplate,
    FingerprintRecord,
    AuditLog,
)
from app.schemas.admin import (
    FingerprintSummaryResponse,
    FingerprintEmployeeItemResponse,
    FingerprintRecordResponse,
    FingerprintEnrollmentBatchRequest,
    FingerprintVerifyRequest,
    FingerprintVerifyResponse,
    FingerprintIdentifyRequest,
    FingerprintIdentifyResponse,
    ScannerSimulateRequest,
    ScannerCapturePayloadResponse,
    MessageResponse,
)
from app.services.fingerprint_engine import (
    decode_base64_image,
    enhance_and_crop_fingerprint,
    extract_ridge_embedding,
    extract_vector_from_sdk_payload,
    compress_vector,
    decompress_vector,
    compress_text_template,
    decompress_text_template,
    compute_fingerprint_similarity,
    save_fingerprint_preview,
    generate_synthetic_fingerprint_base64,
)

router = APIRouter(prefix="/fingerprints", tags=["Fingerprint Management"])

UPLOADS_ROOT = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "uploads", "fingerprints")
)


def get_preview_url(record_id: str) -> str:
    return f"/api/v1/fingerprints/previews/{record_id}"


def _build_employee_fp_item(emp: Employee, db: Session) -> FingerprintEmployeeItemResponse:
    records = (
        db.query(FingerprintRecord)
        .filter(FingerprintRecord.employee_id == emp.id)
        .order_by(FingerprintRecord.finger_index.asc(), FingerprintRecord.scan_index.asc())
        .all()
    )
    sample_cnt = len(records)
    has_fp = sample_cnt > 0 or bool(emp.fingerprint_id)
    enrolled_fingers = list(dict.fromkeys([r.finger_name for r in records if r.finger_name]))

    primary_preview = None
    for r in records:
        if r.preview_path and os.path.exists(r.preview_path):
            primary_preview = get_preview_url(r.id)
            break

    fac = db.query(Factory).filter(Factory.id == emp.factory_id).first() if emp.factory_id else None
    dept = db.query(Department).filter(Department.id == emp.department_id).first() if emp.department_id else None
    hr = db.query(HRAccount).filter(HRAccount.id == emp.assigned_hr_id).first() if emp.assigned_hr_id else None

    return FingerprintEmployeeItemResponse(
        id=emp.id,
        employee_id=emp.employee_id,
        full_name=emp.full_name,
        factory_name=fac.name if fac else None,
        department_name=dept.name if dept else None,
        assigned_hr_name=hr.full_name if hr else None,
        is_active=emp.is_active,
        has_fingerprint_enrolled=has_fp,
        samples_count=sample_cnt,
        enrolled_fingers=enrolled_fingers,
        primary_preview_url=primary_preview,
        enrolled_at=emp.enrolled_at if has_fp else None,
    )


@router.get("/summary", response_model=FingerprintSummaryResponse)
def get_fingerprint_summary(
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Return KPI summary for Fingerprint Biometrics Hub."""
    active_emps = db.query(Employee).filter(Employee.is_deleted == False).all()
    total_emps = len(active_emps)

    enrolled_emp_ids = {
        row[0] for row in db.query(FingerprintRecord.employee_id).distinct().all()
    }
    enrolled_emps = sum(
        1 for e in active_emps if (e.id in enrolled_emp_ids or bool(e.fingerprint_id))
    )
    pending_emps = max(0, total_emps - enrolled_emps)
    total_records = db.query(FingerprintRecord).count()

    return FingerprintSummaryResponse(
        total_employees=total_emps,
        enrolled_employees=enrolled_emps,
        pending_employees=pending_emps,
        total_fingerprint_records=total_records,
    )


@router.get("", response_model=List[FingerprintEmployeeItemResponse])
def get_fingerprint_roster(
    factory_id: Optional[str] = Query(None),
    department_id: Optional[str] = Query(None),
    status: Optional[str] = Query("all"),  # all, enrolled, pending
    search: Optional[str] = Query(None),
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """List employees with their fingerprint enrollment status, fingers, and sample counts."""
    query = db.query(Employee).filter(Employee.is_deleted == False)

    if factory_id:
        query = query.filter(Employee.factory_id == factory_id)
    if department_id:
        query = query.filter(Employee.department_id == department_id)

    if search:
        search_term = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Employee.full_name.ilike(search_term),
                Employee.employee_id.ilike(search_term),
            )
        )

    employees = query.order_by(Employee.created_at.desc()).all()
    results: List[FingerprintEmployeeItemResponse] = []

    for emp in employees:
        item = _build_employee_fp_item(emp, db)
        if status == "enrolled" and not item.has_fingerprint_enrolled:
            continue
        if status == "pending" and item.has_fingerprint_enrolled:
            continue
        results.append(item)

    return results


@router.get("/{employee_id}/records", response_model=List[FingerprintRecordResponse])
def get_employee_fingerprint_records(
    employee_id: str,
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Retrieve all enrolled fingerprint scans & metadata for an employee."""
    emp = (
        db.query(Employee)
        .filter(or_(Employee.id == employee_id, Employee.employee_id == employee_id))
        .first()
    )
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found.")

    records = (
        db.query(FingerprintRecord)
        .filter(FingerprintRecord.employee_id == emp.id)
        .order_by(FingerprintRecord.finger_index.asc(), FingerprintRecord.scan_index.asc())
        .all()
    )

    return [
        FingerprintRecordResponse(
            id=r.id,
            employee_id=r.employee_id,
            finger_index=r.finger_index,
            finger_name=r.finger_name,
            scan_index=r.scan_index,
            template_format=r.template_format,
            preview_url=get_preview_url(r.id) if r.preview_path and os.path.exists(r.preview_path) else None,
            quality_score=r.quality_score,
            device_name=r.device_name,
            created_at=r.created_at,
        )
        for r in records
    ]


@router.post("/enroll/{employee_id}", response_model=MessageResponse)
def enroll_employee_fingerprint(
    employee_id: str,
    req: FingerprintEnrollmentBatchRequest,
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """
    Enroll fingerprint scans for an employee (supports 3-pass sequential scanner images,
    raw ISO-19794-2 / ANSI-378 SDK template strings, or hybrid device payloads).
    Replaces existing records for the same finger_index so re-enrolling a finger stays clean.
    """
    emp = (
        db.query(Employee)
        .filter(or_(Employee.id == employee_id, Employee.employee_id == employee_id))
        .first()
    )
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found.")

    if not req.samples or len(req.samples) == 0:
        raise HTTPException(status_code=400, detail="At least 1 fingerprint sample required.")

    emp_upload_dir = os.path.join(UPLOADS_ROOT, emp.id)
    os.makedirs(emp_upload_dir, exist_ok=True)

    # Clear previous scans for the incoming finger_index(es)
    incoming_fingers = {s.finger_index for s in req.samples}
    existing_records = (
        db.query(FingerprintRecord)
        .filter(
            FingerprintRecord.employee_id == emp.id,
            FingerprintRecord.finger_index.in_(incoming_fingers),
        )
        .all()
    )
    for old_r in existing_records:
        try:
            if old_r.preview_path and os.path.exists(old_r.preview_path):
                os.remove(old_r.preview_path)
        except Exception:
            pass
        db.delete(old_r)

    saved_count = 0
    for sample in req.samples:
        record_uuid = str(uuid.uuid4())
        preview_path = None
        compressed_vec = None
        quality = sample.quality_score or 0.9
        template_format = sample.template_format or "OPENCV_RIDGE_128"
        compressed_raw = None

        # Path A: Image scan provided (from Optical Sensor, USB SDK bitmap, or Upload)
        if sample.image_base64:
            img = decode_base64_image(sample.image_base64)
            if img is None:
                continue
            ok, enhanced, detected_quality, msg = enhance_and_crop_fingerprint(img)
            if not ok or enhanced is None:
                continue
            quality = sample.quality_score or detected_quality
            vec = extract_ridge_embedding(enhanced)
            compressed_vec = compress_vector(vec)

            preview_filename = f"fp_f{sample.finger_index}_s{sample.scan_index}_{record_uuid[:8]}.webp"
            preview_path, _ = save_fingerprint_preview(enhanced, emp_upload_dir, preview_filename)
            compressed_raw = (
                compress_text_template(sample.raw_template_data)
                if sample.raw_template_data
                else compressed_vec
            )

        # Path B: Raw ISO/ANSI SDK template payload only (no image pixels)
        elif sample.raw_template_data and sample.raw_template_data.strip():
            vec = extract_vector_from_sdk_payload(sample.raw_template_data)
            compressed_vec = compress_vector(vec)
            compressed_raw = compress_text_template(sample.raw_template_data)
            if template_format == "OPENCV_RIDGE_128":
                template_format = "SDK_RAW"

        else:
            continue

        record = FingerprintRecord(
            id=record_uuid,
            employee_id=emp.id,
            finger_index=sample.finger_index,
            finger_name=sample.finger_name,
            scan_index=sample.scan_index,
            template_format=template_format,
            template_data=compressed_raw,
            embedding=compressed_vec,
            preview_path=preview_path,
            quality_score=round(float(quality), 3),
            device_name=sample.device_name or "USB Optical Scanner",
        )
        db.add(record)
        saved_count += 1

    if saved_count == 0:
        raise HTTPException(
            status_code=400,
            detail="Failed to extract valid fingerprint ridge data from submitted scans. Please rescan firmly.",
        )

    emp.fingerprint_id = f"FP-{emp.employee_id}"
    emp.is_enrolled = True
    if not emp.enrolled_at:
        emp.enrolled_at = datetime.now(timezone.utc)
    emp.updated_at = datetime.now(timezone.utc)

    finger_label = req.samples[0].finger_name
    audit = AuditLog(
        admin_id=current_admin.id,
        action="ENROLL_FINGERPRINT",
        details=f"Enrolled {saved_count} fingerprint scan(s) ({finger_label}) for '{emp.full_name}' (ID: {emp.employee_id}).",
    )
    db.add(audit)
    db.commit()

    return MessageResponse(
        success=True,
        message=f"Successfully enrolled {saved_count} fingerprint scan(s) ({finger_label}) for {emp.full_name}!",
    )


@router.delete("/{employee_id}", response_model=MessageResponse)
def delete_employee_fingerprint_biometrics(
    employee_id: str,
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Remove all fingerprint records and disk preview files for an employee."""
    emp = (
        db.query(Employee)
        .filter(or_(Employee.id == employee_id, Employee.employee_id == employee_id))
        .first()
    )
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found.")

    records = db.query(FingerprintRecord).filter(FingerprintRecord.employee_id == emp.id).all()
    count = len(records)
    for r in records:
        try:
            if r.preview_path and os.path.exists(r.preview_path):
                os.remove(r.preview_path)
        except Exception:
            pass
        db.delete(r)

    has_face = (
        db.query(FaceTemplate).filter(FaceTemplate.employee_id == emp.id).first() is not None
        or bool(emp.face_id)
    )
    emp.fingerprint_id = None
    if not has_face:
        emp.is_enrolled = False
        emp.enrolled_at = None
    emp.updated_at = datetime.now(timezone.utc)

    audit = AuditLog(
        admin_id=current_admin.id,
        action="DELETE_FINGERPRINT",
        details=f"Cleared {count} fingerprint records for '{emp.full_name}' (ID: {emp.employee_id}).",
    )
    db.add(audit)
    db.commit()

    return MessageResponse(
        success=True,
        message=f"Removed {count} fingerprint record(s) for {emp.full_name}.",
    )


@router.delete("/records/{record_id}", response_model=MessageResponse)
def delete_single_fingerprint_record(
    record_id: str,
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Delete a single fingerprint scan record."""
    rec = db.query(FingerprintRecord).filter(FingerprintRecord.id == record_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Fingerprint record not found.")

    emp = db.query(Employee).filter(Employee.id == rec.employee_id).first()
    try:
        if rec.preview_path and os.path.exists(rec.preview_path):
            os.remove(rec.preview_path)
    except Exception:
        pass
    db.delete(rec)
    db.flush()

    if emp:
        remaining = db.query(FingerprintRecord).filter(FingerprintRecord.employee_id == emp.id).count()
        if remaining == 0:
            emp.fingerprint_id = None
            has_face = (
                db.query(FaceTemplate).filter(FaceTemplate.employee_id == emp.id).first() is not None
                or bool(emp.face_id)
            )
            if not has_face:
                emp.is_enrolled = False
                emp.enrolled_at = None

    db.commit()
    return MessageResponse(success=True, message="Fingerprint scan record deleted.")


def _extract_probe_features(
    image_base64: Optional[str],
    raw_template_data: Optional[str],
):
    """Extract probe vector & raw string from either scanner image or SDK template string."""
    probe_vec = None
    probe_raw = raw_template_data.strip() if raw_template_data else None

    if image_base64:
        img = decode_base64_image(image_base64)
        if img is None:
            raise HTTPException(status_code=400, detail="Invalid fingerprint image data.")
        ok, enhanced, _, msg = enhance_and_crop_fingerprint(img)
        if not ok or enhanced is None:
            raise HTTPException(status_code=400, detail=msg)
        probe_vec = extract_ridge_embedding(enhanced)
    elif probe_raw:
        probe_vec = extract_vector_from_sdk_payload(probe_raw)
    else:
        raise HTTPException(
            status_code=400,
            detail="Provide either a fingerprint image scan or a raw SDK template payload.",
        )
    return probe_vec, probe_raw


@router.post("/verify", response_model=FingerprintVerifyResponse)
def verify_fingerprint_1_to_1(
    req: FingerprintVerifyRequest,
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """1:1 Fingerprint verification against a specific employee's enrolled records."""
    emp = (
        db.query(Employee)
        .filter(or_(Employee.id == req.employee_id, Employee.employee_id == req.employee_id))
        .first()
    )
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found.")

    records = db.query(FingerprintRecord).filter(FingerprintRecord.employee_id == emp.id).all()
    if not records:
        return FingerprintVerifyResponse(
            is_match=False,
            confidence_score=0.0,
            confidence_percentage=0.0,
            matched_finger=None,
            message="No fingerprint records enrolled for this employee.",
        )

    probe_vec, probe_raw = _extract_probe_features(req.image_base64, req.raw_template_data)

    best_score = 0.0
    best_finger = None
    for r in records:
        try:
            enrolled_vec = decompress_vector(r.embedding) if r.embedding else None
            enrolled_raw = None
            if probe_raw and r.template_data and r.template_format != "OPENCV_RIDGE_128":
                try:
                    enrolled_raw = decompress_text_template(r.template_data)
                except Exception:
                    enrolled_raw = None
            score = compute_fingerprint_similarity(probe_vec, enrolled_vec, probe_raw, enrolled_raw)
            if score > best_score:
                best_score = score
                best_finger = r.finger_name
        except Exception:
            continue

    threshold = req.threshold or 0.70
    is_match = best_score >= threshold
    pct = round(best_score * 100.0, 1)

    msg = (
        f"Verified identity: {emp.full_name} ({pct}% match on {best_finger})"
        if is_match
        else f"Fingerprint does not match employee records ({pct}% below {int(threshold * 100)}% threshold)."
    )

    return FingerprintVerifyResponse(
        is_match=is_match,
        confidence_score=best_score,
        confidence_percentage=pct,
        matched_finger=best_finger,
        message=msg,
    )


@router.post("/identify", response_model=FingerprintIdentifyResponse)
def identify_fingerprint_1_to_n(
    req: FingerprintIdentifyRequest,
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """1:N Fingerprint identification across all enrolled workforce records."""
    probe_vec, probe_raw = _extract_probe_features(req.image_base64, req.raw_template_data)

    all_records = db.query(FingerprintRecord).all()
    if not all_records:
        return FingerprintIdentifyResponse(
            is_identified=False,
            matched_employee=None,
            confidence_score=0.0,
            confidence_percentage=0.0,
            matched_finger=None,
            message="No enrolled fingerprint templates found in the database.",
        )

    best_score = 0.0
    best_record = None
    for r in all_records:
        try:
            enrolled_vec = decompress_vector(r.embedding) if r.embedding else None
            enrolled_raw = None
            if probe_raw and r.template_data and r.template_format != "OPENCV_RIDGE_128":
                try:
                    enrolled_raw = decompress_text_template(r.template_data)
                except Exception:
                    enrolled_raw = None
            score = compute_fingerprint_similarity(probe_vec, enrolled_vec, probe_raw, enrolled_raw)
            if score > best_score:
                best_score = score
                best_record = r
        except Exception:
            continue

    threshold = req.threshold or 0.70
    pct = round(best_score * 100.0, 1)

    if best_score >= threshold and best_record:
        emp = db.query(Employee).filter(Employee.id == best_record.employee_id).first()
        if emp and not emp.is_deleted:
            emp_item = _build_employee_fp_item(emp, db)
            return FingerprintIdentifyResponse(
                is_identified=True,
                matched_employee=emp_item,
                confidence_score=best_score,
                confidence_percentage=pct,
                matched_finger=best_record.finger_name,
                message=f"Identified {emp.full_name} ({pct}% match on {best_record.finger_name}).",
            )

    return FingerprintIdentifyResponse(
        is_identified=False,
        matched_employee=None,
        confidence_score=best_score,
        confidence_percentage=pct,
        matched_finger=best_record.finger_name if best_record else None,
        message=f"No matching employee found (Top candidate {pct}% below {int(threshold * 100)}% threshold).",
    )


@router.post("/scanner/simulate", response_model=ScannerCapturePayloadResponse)
def simulate_scanner_capture(
    req: ScannerSimulateRequest,
    current_admin: AdminUser = Depends(get_current_admin),
):
    """
    Generate a realistic optical scanner capture payload (PNG ridge scan + ISO-style template token)
    for testing enrollment & 1:N verification when no physical USB scanner hardware is connected.
    """
    image_b64 = generate_synthetic_fingerprint_base64(
        seed_key=f"{req.seed_key}_{req.finger_index}",
        scan_variation=req.scan_variation,
    )
    token_hash = hashlib.sha256(f"{req.seed_key}_{req.finger_index}".encode("utf-8")).hexdigest().upper()
    raw_iso_token = f"FMR-ISO19794-2:{req.finger_index}:{token_hash[:48]}"

    return ScannerCapturePayloadResponse(
        image_base64=image_b64,
        raw_template_data=raw_iso_token,
        template_format="OPENCV_RIDGE_128",
        quality_score=0.94,
        device_name=req.device_name,
        finger_index=req.finger_index,
        finger_name=req.finger_name,
    )


@router.get("/previews/{record_id}")
def get_fingerprint_preview(
    record_id: str,
    db: Session = Depends(get_db),
):
    """Serve the compressed WebP grayscale ridge preview for a fingerprint record."""
    rec = db.query(FingerprintRecord).filter(FingerprintRecord.id == record_id).first()
    if not rec or not rec.preview_path or not os.path.exists(rec.preview_path):
        raise HTTPException(status_code=404, detail="Fingerprint preview not found.")
    return FileResponse(rec.preview_path, media_type="image/webp")
