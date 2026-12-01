from datetime import datetime, timedelta, timezone
from typing import Dict, Any, List, Optional
from collections import defaultdict
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database.session import get_db
from app.routers.deps import get_current_admin
from app.models.admin_user import AdminUser
from app.models.system_models import Employee, EmotionLog, Factory, Department
from app.schemas.admin import (
    DashboardAnalyticsResponse,
    SmileTrendPoint,
    FactoryComparisonItem,
    DepartmentTrendItem,
    LowScoreAlertItem,
    TopPerformerItem,
)

router = APIRouter(prefix="/dashboard", tags=["Smile Score Dashboard Analytics"])


def _safe_avg(scores: List[float]) -> float:
    return round(sum(scores) / len(scores), 1) if scores else 0.0


def _safe_pos_rate(scores: List[float]) -> float:
    if not scores:
        return 0.0
    pos = sum(1 for s in scores if s >= 60.0)
    return round((pos / len(scores)) * 100.0, 1)


@router.get("/summary", response_model=Dict[str, Any])
def get_dashboard_summary(
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """
    Overview KPI summary including daily, weekly, and monthly Smile Score averages.
    """
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    day_start = now - timedelta(days=1)
    week_start = now - timedelta(days=7)
    month_start = now - timedelta(days=30)

    total_employees = db.query(Employee).filter(Employee.is_deleted == False).count()
    enrolled_employees = db.query(Employee).filter(
        Employee.is_deleted == False, Employee.is_enrolled == True
    ).count()
    active_employees = db.query(Employee).filter(
        Employee.is_deleted == False, Employee.is_active == True
    ).count()
    total_factories = db.query(Factory).filter(Factory.is_active == True).count()
    total_departments = db.query(Department).filter(Department.is_active == True).count()

    total_scans = db.query(EmotionLog).count()
    avg_smile = db.query(func.avg(EmotionLog.smile_score)).scalar() or 0.0

    daily_avg = (
        db.query(func.avg(EmotionLog.smile_score))
        .filter(EmotionLog.timestamp >= day_start)
        .scalar()
        or 0.0
    )
    weekly_avg = (
        db.query(func.avg(EmotionLog.smile_score))
        .filter(EmotionLog.timestamp >= week_start)
        .scalar()
        or 0.0
    )
    monthly_avg = (
        db.query(func.avg(EmotionLog.smile_score))
        .filter(EmotionLog.timestamp >= month_start)
        .scalar()
        or 0.0
    )
    flagged_count = db.query(EmotionLog).filter(
        (EmotionLog.status == "flagged") | (EmotionLog.smile_score < 50.0)
    ).count()

    return {
        "total_employees": total_employees,
        "enrolled_employees": enrolled_employees,
        "active_employees": active_employees,
        "total_factories": total_factories,
        "total_departments": total_departments,
        "total_scans": total_scans,
        "average_smile_score": round(float(avg_smile), 1),
        "daily_average_score": round(float(daily_avg), 1),
        "weekly_average_score": round(float(weekly_avg), 1),
        "monthly_average_score": round(float(monthly_avg), 1),
        "flagged_alerts_count": flagged_count,
    }


@router.get("/analytics", response_model=DashboardAnalyticsResponse)
def get_dashboard_analytics(
    period: str = Query("daily", pattern="^(daily|weekly|monthly)$"),
    factory_id: Optional[str] = Query(None),
    current_admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """
    Comprehensive Smile Score analytics for Daily (14 days), Weekly (8 weeks), or Monthly (6 months).
    Calculates period trends, factory-wise comparisons, department trends, low-score alerts, and top performers.
    """
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    # Determine current & previous comparison windows
    if period == "daily":
        window_days = 14
    elif period == "weekly":
        window_days = 56  # 8 weeks
    else:
        window_days = 180  # ~6 months

    window_start = now - timedelta(days=window_days)
    prev_window_start = window_start - timedelta(days=window_days)

    # Base workforce KPIs
    emp_query = db.query(Employee).filter(Employee.is_deleted == False)
    if factory_id:
        emp_query = emp_query.filter(Employee.factory_id == factory_id)
    employees = emp_query.all()

    total_employees = len(employees)
    enrolled_employees = sum(1 for e in employees if e.is_enrolled)
    active_employees = sum(1 for e in employees if e.is_active)

    factories = db.query(Factory).all()
    departments = db.query(Department).all()
    if factory_id:
        active_factories_cnt = sum(1 for f in factories if f.id == factory_id and f.is_active)
        active_depts_cnt = sum(1 for d in departments if d.factory_id == factory_id and d.is_active)
    else:
        active_factories_cnt = sum(1 for f in factories if f.is_active)
        active_depts_cnt = sum(1 for d in departments if d.is_active)

    # Fetch logs across current + previous window
    logs_query = db.query(EmotionLog).filter(EmotionLog.timestamp >= prev_window_start)
    if factory_id:
        logs_query = logs_query.filter(EmotionLog.factory_id == factory_id)
    all_window_logs = logs_query.order_by(EmotionLog.timestamp.desc()).all()

    current_logs = [l for l in all_window_logs if l.timestamp >= window_start]
    prev_logs = [l for l in all_window_logs if l.timestamp < window_start]

    # Daily / Weekly / Monthly headline averages (independent of chart window)
    day_logs = [l.smile_score for l in current_logs if l.timestamp >= now - timedelta(days=1)]
    week_logs = [l.smile_score for l in current_logs if l.timestamp >= now - timedelta(days=7)]
    month_logs = [l.smile_score for l in current_logs if l.timestamp >= now - timedelta(days=30)]

    curr_scores = [l.smile_score for l in current_logs]
    prev_scores = [l.smile_score for l in prev_logs]
    period_avg = _safe_avg(curr_scores)
    prev_avg = _safe_avg(prev_scores)
    trend_delta = round(period_avg - prev_avg, 1) if prev_scores else 0.0

    # ---------------------------------------------------------
    # 1. Build Time-Series Trend Buckets (Daily / Weekly / Monthly)
    # ---------------------------------------------------------
    trend_series: List[SmileTrendPoint] = []

    if period == "daily":
        buckets: Dict[str, List[float]] = defaultdict(list)
        for l in current_logs:
            buckets[l.timestamp.strftime("%Y-%m-%d")].append(l.smile_score)
        for i in range(13, -1, -1):
            day_dt = now - timedelta(days=i)
            key = day_dt.strftime("%Y-%m-%d")
            scores = buckets.get(key, [])
            trend_series.append(
                SmileTrendPoint(
                    label=day_dt.strftime("%b %d"),
                    date_key=key,
                    average_score=_safe_avg(scores),
                    scan_count=len(scores),
                    positive_rate=_safe_pos_rate(scores),
                )
            )
    elif period == "weekly":
        for w in range(7, -1, -1):
            w_end = now - timedelta(days=w * 7)
            w_start = w_end - timedelta(days=7)
            scores = [
                l.smile_score for l in current_logs if w_start <= l.timestamp < (w_end + timedelta(seconds=1))
            ]
            trend_series.append(
                SmileTrendPoint(
                    label=f"Wk {w_start.strftime('%b %d')}",
                    date_key=w_start.strftime("%Y-%m-%d"),
                    average_score=_safe_avg(scores),
                    scan_count=len(scores),
                    positive_rate=_safe_pos_rate(scores),
                )
            )
    else:  # monthly (6 buckets of 30 days / calendar months)
        buckets_m: Dict[str, List[float]] = defaultdict(list)
        for l in current_logs:
            buckets_m[l.timestamp.strftime("%Y-%m")].append(l.smile_score)
        # Generate last 6 calendar months reliably
        yr, mo = now.year, now.month
        month_keys = []
        for _ in range(6):
            month_keys.append((yr, mo))
            mo -= 1
            if mo == 0:
                mo = 12
                yr -= 1
        month_keys.reverse()
        for y_val, m_val in month_keys:
            dt = datetime(y_val, m_val, 1)
            key = dt.strftime("%Y-%m")
            scores = buckets_m.get(key, [])
            trend_series.append(
                SmileTrendPoint(
                    label=dt.strftime("%b %Y"),
                    date_key=key,
                    average_score=_safe_avg(scores),
                    scan_count=len(scores),
                    positive_rate=_safe_pos_rate(scores),
                )
            )

    # ---------------------------------------------------------
    # 2. Factory-Wise Comparison
    # ---------------------------------------------------------
    emp_count_by_fac: Dict[str, int] = defaultdict(int)
    for e in employees:
        if e.factory_id:
            emp_count_by_fac[e.factory_id] += 1

    logs_by_fac: Dict[str, List[EmotionLog]] = defaultdict(list)
    for l in current_logs:
        if l.factory_id:
            logs_by_fac[l.factory_id].append(l)

    factory_comparison: List[FactoryComparisonItem] = []
    target_factories = [f for f in factories if not factory_id or f.id == factory_id]
    for f in target_factories:
        f_logs = logs_by_fac.get(f.id, [])
        f_scores = [l.smile_score for l in f_logs]
        flagged = sum(1 for l in f_logs if l.status == "flagged" or l.smile_score < 50.0)
        factory_comparison.append(
            FactoryComparisonItem(
                factory_id=f.id,
                factory_name=f.name,
                factory_code=f.factory_code,
                employee_count=emp_count_by_fac.get(f.id, 0),
                scan_count=len(f_logs),
                average_smile_score=_safe_avg(f_scores),
                positive_rate=_safe_pos_rate(f_scores),
                flagged_count=flagged,
            )
        )
    factory_comparison.sort(key=lambda x: (x.average_smile_score, x.scan_count), reverse=True)

    # ---------------------------------------------------------
    # 3. Department Trends (Current vs Previous Window Delta)
    # ---------------------------------------------------------
    fac_name_map = {f.id: f.name for f in factories}
    curr_by_dept: Dict[str, List[float]] = defaultdict(list)
    prev_by_dept: Dict[str, List[float]] = defaultdict(list)
    for l in current_logs:
        if l.department_id:
            curr_by_dept[l.department_id].append(l.smile_score)
    for l in prev_logs:
        if l.department_id:
            prev_by_dept[l.department_id].append(l.smile_score)

    department_trends: List[DepartmentTrendItem] = []
    target_depts = [d for d in departments if not factory_id or d.factory_id == factory_id]
    for d in target_depts:
        c_scores = curr_by_dept.get(d.id, [])
        p_scores = prev_by_dept.get(d.id, [])
        c_avg = _safe_avg(c_scores)
        p_avg = _safe_avg(p_scores) if p_scores else None
        delta = round(c_avg - p_avg, 1) if p_avg is not None and c_scores else 0.0
        department_trends.append(
            DepartmentTrendItem(
                department_id=d.id,
                department_name=d.name,
                factory_name=fac_name_map.get(d.factory_id, "—"),
                scan_count=len(c_scores),
                average_smile_score=c_avg,
                previous_score=p_avg,
                trend_delta=delta,
                positive_rate=_safe_pos_rate(c_scores),
            )
        )
    department_trends.sort(key=lambda x: (x.scan_count > 0, x.average_smile_score), reverse=True)

    # ---------------------------------------------------------
    # 4. Emotion Breakdown
    # ---------------------------------------------------------
    emotion_breakdown: Dict[str, int] = defaultdict(int)
    for l in current_logs:
        emotion_breakdown[(l.dominant_emotion or "happy").lower()] += 1

    # ---------------------------------------------------------
    # 5. Low-Score Alerts (Score < 50% or flagged status)
    # ---------------------------------------------------------
    alert_logs = [
        l for l in current_logs if l.status == "flagged" or l.smile_score < 50.0
    ]
    low_score_alerts: List[LowScoreAlertItem] = []
    for l in alert_logs[:10]:
        reason = (
            f"Low Smile Score ({l.smile_score:.1f}%)"
            if l.smile_score < 50.0
            else f"Flagged mood ({l.dominant_emotion})"
        )
        low_score_alerts.append(
            LowScoreAlertItem(
                log_id=l.id,
                employee_id=l.employee_id,
                employee_name=l.employee_name,
                factory_name=l.factory_name,
                department_name=l.department_name,
                smile_score=l.smile_score,
                dominant_emotion=l.dominant_emotion,
                status=l.status,
                timestamp=l.timestamp,
                alert_reason=reason,
            )
        )

    # ---------------------------------------------------------
    # 6. Top Performers (Highest Avg Smile Score in Period)
    # ---------------------------------------------------------
    emp_scores: Dict[str, List[EmotionLog]] = defaultdict(list)
    for l in current_logs:
        emp_scores[l.employee_id].append(l)

    top_performers: List[TopPerformerItem] = []
    for emp_code, e_logs in emp_scores.items():
        avg_e = _safe_avg([x.smile_score for x in e_logs])
        latest = e_logs[0]
        top_performers.append(
            TopPerformerItem(
                employee_id=emp_code,
                employee_name=latest.employee_name,
                factory_name=latest.factory_name,
                department_name=latest.department_name,
                average_smile_score=avg_e,
                scan_count=len(e_logs),
            )
        )
    top_performers.sort(key=lambda x: (x.average_smile_score, x.scan_count), reverse=True)
    top_performers = top_performers[:5]

    return DashboardAnalyticsResponse(
        period=period,
        total_employees=total_employees,
        enrolled_employees=enrolled_employees,
        active_employees=active_employees,
        total_factories=active_factories_cnt,
        total_departments=active_depts_cnt,
        total_scans=len(current_logs),
        period_average_score=period_avg,
        previous_period_average_score=prev_avg,
        trend_delta=trend_delta,
        daily_average_score=_safe_avg(day_logs),
        weekly_average_score=_safe_avg(week_logs),
        monthly_average_score=_safe_avg(month_logs),
        positive_rate=_safe_pos_rate(curr_scores),
        flagged_alerts_count=len(alert_logs),
        trend_series=trend_series,
        factory_comparison=factory_comparison,
        department_trends=department_trends,
        emotion_breakdown=dict(emotion_breakdown),
        low_score_alerts=low_score_alerts,
        top_performers=top_performers,
    )
