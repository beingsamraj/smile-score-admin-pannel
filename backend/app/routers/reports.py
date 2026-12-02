from datetime import datetime, timedelta, timezone
from typing import List, Optional, Tuple, Any, Dict
from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.database.session import get_db
from app.routers.deps import get_current_admin
from app.models.admin_user import AdminUser
from app.models.system_models import (
    Employee,
    Factory,
    Department,
    EmotionLog,
    AttendanceLog,
    AuditLog,
    FaceTemplate,
    FingerprintRecord,
)
from app.services.report_generator import (
    generate_csv_bytes,
    generate_excel_bytes,
    generate_pdf_bytes,
)

router = APIRouter(prefix="/reports", tags=["Reports & Exports"])


def _parse_dates(start_date: Optional[str], end_date: Optional[str]):
    start_dt = None
    end_dt = None
    if start_date:
        try:
            start_dt = datetime.strptime(start_date.strip(), "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid start_date format. Use YYYY-MM-DD.")
    if end_date:
        try:
            end_dt = datetime.strptime(end_date.strip(), "%Y-%m-%d") + timedelta(days=1)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD.")
    return start_dt, end_dt


def _build_report_dataset(
    db: Session,
    report_type: str,
    factory_id: Optional[str] = None,
    department_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    search: Optional[str] = None,
) -> Tuple[str, str, List[str], List[List[Any]], Dict[str, Any]]:
    """
    Assemble report title, metadata subtitle, column headers, rows, and summary stats
    for smile_scores, attendance, or audit_logs.
    """
    start_dt, end_dt = _parse_dates(start_date, end_date)
    date_label = (
        f"{start_date or 'Beginning'} to {end_date or 'Present'}"
        if (start_date or end_date)
        else "All Time"
    )
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    if report_type == "smile_scores":
        query = db.query(EmotionLog)
        if factory_id:
            query = query.filter(EmotionLog.factory_id == factory_id)
        if department_id:
            query = query.filter(EmotionLog.department_id == department_id)
        if start_dt:
            query = query.filter(EmotionLog.timestamp >= start_dt)
        if end_dt:
            query = query.filter(EmotionLog.timestamp < end_dt)
        if search:
            term = f"%{search.strip()}%"
            query = query.filter(
                or_(
                    EmotionLog.employee_name.ilike(term),
                    EmotionLog.employee_id.ilike(term),
                    EmotionLog.device_id.ilike(term),
                    EmotionLog.dominant_emotion.ilike(term),
                )
            )
        logs = query.order_by(EmotionLog.timestamp.desc()).limit(2000).all()

        columns = [
            "Timestamp",
            "Employee ID",
            "Employee Name",
            "Factory",
            "Department",
            "Emotion",
            "Smile Score (%)",
            "Confidence (%)",
            "Method",
            "Device",
            "Status",
        ]
        rows = [
            [
                l.timestamp.strftime("%Y-%m-%d %H:%M:%S"),
                l.employee_id,
                l.employee_name,
                l.factory_name or "—",
                l.department_name or "—",
                (l.dominant_emotion or "happy").capitalize(),
                round(l.smile_score, 1),
                round(l.confidence * 100.0, 1),
                (l.verification_method or "face").upper(),
                l.device_id or "KIOSK",
                l.status.capitalize(),
            ]
            for l in logs
        ]
        avg_score = round(sum(l.smile_score for l in logs) / len(logs), 1) if logs else 0.0
        summary = {"total_records": len(rows), "average_smile_score": avg_score}
        title = "Smile Score & Emotion Monitoring Report"
        subtitle = f"Generated: {now_str} | Date Range: {date_label} | Records: {len(rows)} | Avg Score: {avg_score}%"
        return title, subtitle, columns, rows, summary

    elif report_type == "attendance":
        emp_query = db.query(Employee).filter(Employee.is_deleted == False)
        if factory_id:
            emp_query = emp_query.filter(Employee.factory_id == factory_id)
        if department_id:
            emp_query = emp_query.filter(Employee.department_id == department_id)
        if search:
            term = f"%{search.strip()}%"
            emp_query = emp_query.filter(
                or_(
                    Employee.full_name.ilike(term),
                    Employee.employee_id.ilike(term),
                )
            )
        employees = emp_query.order_by(Employee.full_name.asc()).all()

        fac_map = {f.id: f.name for f in db.query(Factory).all()}
        dept_map = {d.id: d.name for d in db.query(Department).all()}
        face_emp_ids = {r[0] for r in db.query(FaceTemplate.employee_id).distinct().all()}
        fp_emp_ids = {r[0] for r in db.query(FingerprintRecord.employee_id).distinct().all()}

        att_query = db.query(AttendanceLog)
        if factory_id:
            att_query = att_query.filter(AttendanceLog.factory_id == factory_id)
        if department_id:
            att_query = att_query.filter(AttendanceLog.department_id == department_id)
        if start_dt:
            att_query = att_query.filter(AttendanceLog.check_in_at >= start_dt)
        if end_dt:
            att_query = att_query.filter(AttendanceLog.check_in_at < end_dt)
        all_att_logs = att_query.order_by(AttendanceLog.check_in_at.asc()).all()

        att_by_emp: Dict[str, List[AttendanceLog]] = defaultdict(list)
        for a in all_att_logs:
            att_by_emp[a.employee_id].append(a)

        log_query = db.query(EmotionLog)
        if factory_id:
            log_query = log_query.filter(EmotionLog.factory_id == factory_id)
        if department_id:
            log_query = log_query.filter(EmotionLog.department_id == department_id)
        if start_dt:
            log_query = log_query.filter(EmotionLog.timestamp >= start_dt)
        if end_dt:
            log_query = log_query.filter(EmotionLog.timestamp < end_dt)
        all_logs = log_query.order_by(EmotionLog.timestamp.asc()).all()

        logs_by_emp: Dict[str, List[EmotionLog]] = defaultdict(list)
        for l in all_logs:
            logs_by_emp[l.employee_id].append(l)

        columns = [
            "Employee ID",
            "Full Name",
            "Factory",
            "Department",
            "Biometrics",
            "Check-ins",
            "First Scan",
            "Last Scan",
            "Avg Smile (%)",
            "Attendance Status",
        ]
        rows = []
        present_count = 0
        for emp in employees:
            a_logs = att_by_emp.get(emp.employee_id, [])
            e_logs = logs_by_emp.get(emp.employee_id, [])
            has_face = emp.id in face_emp_ids or bool(emp.face_id)
            has_fp = emp.id in fp_emp_ids or bool(emp.fingerprint_id)
            if has_face and has_fp:
                bio = "Face + Fingerprint"
            elif has_face:
                bio = "Face Only"
            elif has_fp:
                bio = "Fingerprint Only"
            else:
                bio = "Not Enrolled"

            avg_smile = (
                round(sum(x.smile_score for x in e_logs) / len(e_logs), 1)
                if e_logs
                else "—"
            )

            if a_logs:
                present_count += 1
                check_ins = len(a_logs)
                first_scan = a_logs[0].check_in_at.strftime("%Y-%m-%d %H:%M")
                last_scan = a_logs[-1].check_in_at.strftime("%Y-%m-%d %H:%M")
                att_status = "Present"
            elif e_logs:
                # Backward-compatible fallback for historical emotion-only check-ins
                present_count += 1
                check_ins = len(e_logs)
                first_scan = e_logs[0].timestamp.strftime("%Y-%m-%d %H:%M")
                last_scan = e_logs[-1].timestamp.strftime("%Y-%m-%d %H:%M")
                att_status = "Present"
            else:
                check_ins = 0
                first_scan = "—"
                last_scan = "—"
                att_status = "No Check-in" if emp.is_active else "Inactive"

            rows.append([
                emp.employee_id,
                emp.full_name,
                fac_map.get(emp.factory_id, "—"),
                dept_map.get(emp.department_id, emp.department or "—"),
                bio,
                check_ins,
                first_scan,
                last_scan,
                avg_smile,
                att_status,
            ])

        summary = {"total_records": len(rows), "present_employees": present_count}
        title = "Workforce Attendance & Biometrics Report"
        subtitle = f"Generated: {now_str} | Date Range: {date_label} | Workforce: {len(rows)} | Checked In: {present_count}"
        return title, subtitle, columns, rows, summary

    else:  # audit_logs
        query = db.query(AuditLog)
        if start_dt:
            query = query.filter(AuditLog.created_at >= start_dt)
        if end_dt:
            query = query.filter(AuditLog.created_at < end_dt)
        if search:
            term = f"%{search.strip()}%"
            query = query.filter(
                or_(
                    AuditLog.action.ilike(term),
                    AuditLog.details.ilike(term),
                    AuditLog.ip_address.ilike(term),
                )
            )
        audits = query.order_by(AuditLog.created_at.desc()).limit(2000).all()
        admin_map = {a.id: a.username for a in db.query(AdminUser).all()}

        columns = [
            "Timestamp",
            "Admin User",
            "Action",
            "IP Address",
            "Details",
        ]
        rows = [
            [
                a.created_at.strftime("%Y-%m-%d %H:%M:%S"),
                admin_map.get(a.admin_id, "System"),
                a.action,
                a.ip_address or "localhost",
                a.details or "—",
            ]
            for a in audits
        ]
        summary = {"total_records": len(rows)}
        title = "System Admin Security & Audit Trail Report"
        subtitle = f"Generated: {now_str} | Date Range: {date_label} | Events: {len(rows)}"
        return title, subtitle, columns, rows, summary


@router.get("/preview")
def preview_report(
    report_type: str = Query("smile_scores", pattern="^(smile_scores|attendance|audit_logs)$"),
    factory_id: Optional[str] = Query(None),
    department_id: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Return a live structured preview of rows & columns before exporting."""
    title, subtitle, columns, rows, summary = _build_report_dataset(
        db=db,
        report_type=report_type,
        factory_id=factory_id,
        department_id=department_id,
        start_date=start_date,
        end_date=end_date,
        search=search,
    )
    return {
        "report_type": report_type,
        "title": title,
        "subtitle": subtitle,
        "columns": columns,
        "rows": rows[:limit],
        "total_rows": len(rows),
        "summary": summary,
    }


@router.get("/export")
def export_reports(
    report_type: str = Query("smile_scores", pattern="^(smile_scores|attendance|audit_logs)$"),
    export_format: str = Query("excel", pattern="^(excel|pdf|csv)$"),
    factory_id: Optional[str] = Query(None),
    department_id: Optional[str] = Query(None),
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """
    Generate and stream real downloadable PDF, Excel (.xlsx), or CSV reports
    for Smile Scores, Workforce Attendance, or System Audit Logs.
    """
    title, subtitle, columns, rows, _ = _build_report_dataset(
        db=db,
        report_type=report_type,
        factory_id=factory_id,
        department_id=department_id,
        start_date=start_date,
        end_date=end_date,
        search=search,
    )

    stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")

    if export_format == "csv":
        content = generate_csv_bytes(columns, rows)
        media_type = "text/csv; charset=utf-8"
        filename = f"{report_type}_report_{stamp}.csv"
    elif export_format == "excel":
        content = generate_excel_bytes(title, subtitle, columns, rows)
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        filename = f"{report_type}_report_{stamp}.xlsx"
    else:  # pdf
        content = generate_pdf_bytes(title, subtitle, columns, rows)
        media_type = "application/pdf"
        filename = f"{report_type}_report_{stamp}.pdf"

    # Record export in audit log
    audit = AuditLog(
        admin_id=current_admin.id,
        action="EXPORT_REPORT",
        details=f"Exported {report_type} report as {export_format.upper()} ({len(rows)} rows).",
    )
    db.add(audit)
    db.commit()

    return Response(
        content=content,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        },
    )
