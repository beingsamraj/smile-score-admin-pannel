from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, field_validator
import re


# -------------------------------------------------------------
# Admin User & Auth Schemas
# -------------------------------------------------------------
class AdminLoginRequest(BaseModel):
    username: str = Field(..., description="Email or Username")
    password: str = Field(..., min_length=4)


class AdminUserResponse(BaseModel):
    id: str
    username: str
    email: EmailStr
    name: str
    role: str
    is_active: bool
    last_login_at: Optional[datetime] = None
    created_at: datetime

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: AdminUserResponse


class AdminCreateRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=64)
    email: EmailStr
    full_name: str = Field(..., min_length=2, max_length=128)
    password: str = Field(..., min_length=8)
    role: str = Field(default="admin", pattern="^(admin|superadmin)$")


class AdminUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    is_active: Optional[bool] = None
    role: Optional[str] = None


# -------------------------------------------------------------
# Factory Schemas
# -------------------------------------------------------------
class FactoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=128)
    factory_code: str = Field(..., min_length=2, max_length=64)
    address: str = Field(..., min_length=3, max_length=255)
    city: str = Field(..., min_length=2, max_length=64)
    state: str = Field(..., min_length=2, max_length=64)
    country: str = Field(..., min_length=2, max_length=64)
    phone: str = Field(..., min_length=5, max_length=32)
    email: EmailStr
    description: Optional[str] = None
    is_active: bool = True


class FactoryUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=128)
    factory_code: Optional[str] = Field(None, min_length=2, max_length=64)
    address: Optional[str] = Field(None, min_length=3, max_length=255)
    city: Optional[str] = Field(None, min_length=2, max_length=64)
    state: Optional[str] = Field(None, min_length=2, max_length=64)
    country: Optional[str] = Field(None, min_length=2, max_length=64)
    phone: Optional[str] = Field(None, min_length=5, max_length=32)
    email: Optional[EmailStr] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None


class StatusToggleRequest(BaseModel):
    is_active: bool


class FactoryResponse(BaseModel):
    id: str
    name: str
    factory_code: str
    address: str
    city: str
    state: str
    country: str
    phone: str
    email: str
    description: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    departments_count: Optional[int] = 0
    hr_accounts_count: Optional[int] = 0

    class Config:
        from_attributes = True


# -------------------------------------------------------------
# Department Schemas
# -------------------------------------------------------------
class DepartmentCreate(BaseModel):
    factory_id: str
    name: str = Field(..., min_length=2, max_length=128)
    department_code: str = Field(..., min_length=2, max_length=64)
    description: Optional[str] = None
    is_active: bool = True


class DepartmentUpdate(BaseModel):
    factory_id: Optional[str] = None
    name: Optional[str] = Field(None, min_length=2, max_length=128)
    department_code: Optional[str] = Field(None, min_length=2, max_length=64)
    description: Optional[str] = None
    is_active: Optional[bool] = None


class DepartmentResponse(BaseModel):
    id: str
    factory_id: str
    factory_name: Optional[str] = None
    factory_code: Optional[str] = None
    name: str
    department_code: str
    description: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: datetime
    hr_accounts_count: Optional[int] = 0

    class Config:
        from_attributes = True


# -------------------------------------------------------------
# HR Management Schemas
# -------------------------------------------------------------
class HRCreateRequest(BaseModel):
    factory_id: str
    department_id: str
    full_name: str = Field(..., min_length=2, max_length=128)
    username: str = Field(..., min_length=3, max_length=64)
    email: EmailStr
    password: str = Field(..., min_length=6)
    phone: str = Field(..., min_length=5, max_length=32)
    is_active: bool = True


class HRUpdateRequest(BaseModel):
    factory_id: Optional[str] = None
    department_id: Optional[str] = None
    full_name: Optional[str] = Field(None, min_length=2, max_length=128)
    phone: Optional[str] = Field(None, min_length=5, max_length=32)
    email: Optional[EmailStr] = None
    username: Optional[str] = Field(None, min_length=3, max_length=64)
    is_active: Optional[bool] = None


class HRResetPasswordRequest(BaseModel):
    new_password: str = Field(..., min_length=6)


class HRResponse(BaseModel):
    id: str
    factory_id: str
    factory_name: Optional[str] = None
    factory_code: Optional[str] = None
    department_id: str
    department_name: Optional[str] = None
    department_code: Optional[str] = None
    full_name: str
    username: str
    email: str
    phone: str
    role: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    last_login_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# -------------------------------------------------------------
# Employee Management Schemas (Strict 1-16 numeric digit ID validation)
# -------------------------------------------------------------
class EmployeeCreate(BaseModel):
    employee_id: str = Field(..., description="Numeric string up to 16 digits, preserves leading zeros")
    full_name: str = Field(..., min_length=2, max_length=128)
    factory_id: str
    department_id: str
    assigned_hr_id: str
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    face_id: Optional[str] = None
    fingerprint_id: Optional[str] = None
    is_active: bool = True

    @field_validator("employee_id")
    def validate_employee_id(cls, v: str) -> str:
        v_clean = v.strip()
        if not v_clean:
            raise ValueError("Employee ID cannot be empty.")
        if not re.match(r"^\d+$", v_clean):
            raise ValueError("Employee ID must contain only numeric digits (up to 16 digits).")
        if len(v_clean) > 16:
            raise ValueError(f"Employee ID cannot exceed 16 digits (received {len(v_clean)} digits).")
        return v_clean


class EmployeeUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=128)
    factory_id: Optional[str] = None
    department_id: Optional[str] = None
    assigned_hr_id: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    face_id: Optional[str] = None
    fingerprint_id: Optional[str] = None
    is_active: Optional[bool] = None


class EmployeeStatusUpdate(BaseModel):
    is_active: bool


# Transfer Request Schemas
class DepartmentTransferRequest(BaseModel):
    target_department_id: str
    new_assigned_hr_id: str
    reason: Optional[str] = None


class FactoryTransferRequest(BaseModel):
    target_factory_id: str
    target_department_id: str
    new_assigned_hr_id: str
    reason: Optional[str] = None


class TransferHistoryResponse(BaseModel):
    id: str
    employee_id: str
    transfer_type: str
    previous_factory_id: Optional[str] = None
    previous_factory_name: Optional[str] = None
    previous_department_id: Optional[str] = None
    previous_department_name: Optional[str] = None
    previous_hr_id: Optional[str] = None
    previous_hr_name: Optional[str] = None
    new_factory_id: str
    new_factory_name: Optional[str] = None
    new_department_id: str
    new_department_name: Optional[str] = None
    new_hr_id: str
    new_hr_name: Optional[str] = None
    transferred_by_admin_id: Optional[str] = None
    transfer_date: datetime
    reason: Optional[str] = None

    class Config:
        from_attributes = True


class EmployeeResponse(BaseModel):
    id: str
    employee_id: str
    full_name: str
    factory_id: Optional[str] = None
    factory_name: Optional[str] = None
    factory_code: Optional[str] = None
    department_id: Optional[str] = None
    department_name: Optional[str] = None
    department_code: Optional[str] = None
    assigned_hr_id: Optional[str] = None
    assigned_hr_name: Optional[str] = None
    assigned_hr_username: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    face_id: Optional[str] = None
    fingerprint_id: Optional[str] = None
    has_face_enrolled: bool = False
    has_fingerprint_enrolled: bool = False
    is_active: bool
    is_enrolled: bool
    enrolled_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class EmployeeSummaryResponse(BaseModel):
    total_employees: int
    active_employees: int
    inactive_employees: int
    total_factories: int
    total_departments: int


class EmployeePaginatedResponse(BaseModel):
    items: List[EmployeeResponse]
    total: int
    page: int
    size: int
    total_pages: int


class RecognitionLogResponse(BaseModel):
    id: str
    employee_uuid: Optional[str] = None
    employee_id: str
    employee_name: str
    factory_id: Optional[str] = None
    factory_name: Optional[str] = None
    department_id: Optional[str] = None
    department_name: Optional[str] = None
    smile_score: float
    confidence: float
    dominant_emotion: str = "happy"
    emotion_breakdown: Optional[str] = None
    verification_method: str = "face"
    device_id: Optional[str] = None
    notes: Optional[str] = None
    timestamp: datetime
    status: str

    class Config:
        from_attributes = True


class EmotionCaptureRequest(BaseModel):
    employee_id: str  # UUID or numeric string employee_id
    smile_score: Optional[float] = Field(None, ge=0.0, le=100.0)
    confidence: Optional[float] = Field(0.95, ge=0.0, le=1.0)
    dominant_emotion: Optional[str] = "happy"  # happy, neutral, sad, surprised, angry, stressed
    emotion_breakdown: Optional[dict] = None
    verification_method: str = "kiosk"  # face, fingerprint, kiosk, manual
    device_id: Optional[str] = "KIOSK-01"
    status: Optional[str] = None  # auto-derived if None (verified / flagged / rejected)
    notes: Optional[str] = None
    image_base64: Optional[str] = None  # Optional frame for OpenCV smile analysis


class CameraAnalyzeRequest(BaseModel):
    image_base64: str
    employee_id: Optional[str] = None  # If omitted, auto-identifies via 1:N face engine
    verification_method: str = "face"
    device_id: Optional[str] = "WEB-CAM-KIOSK"
    notes: Optional[str] = None


class CameraAnalyzeResponse(BaseModel):
    identified: bool
    employee_id: Optional[str] = None
    employee_name: Optional[str] = None
    face_confidence: float = 0.0
    smile_score: float
    confidence: float
    dominant_emotion: str
    emotion_breakdown: dict
    log: Optional[RecognitionLogResponse] = None
    message: str


class EmotionSummaryResponse(BaseModel):
    total_scans: int
    average_smile_score: float
    positive_count: int
    positive_rate: float
    flagged_count: int
    emotion_distribution: dict


class EmotionPaginatedResponse(BaseModel):
    items: List[RecognitionLogResponse]
    total: int
    page: int
    size: int
    total_pages: int


# -------------------------------------------------------------
# Smile Score Dashboard & Analytics Schemas
# -------------------------------------------------------------
class SmileTrendPoint(BaseModel):
    label: str
    date_key: str
    average_score: float
    scan_count: int
    positive_rate: float


class FactoryComparisonItem(BaseModel):
    factory_id: str
    factory_name: str
    factory_code: str
    employee_count: int
    scan_count: int
    average_smile_score: float
    positive_rate: float
    flagged_count: int


class DepartmentTrendItem(BaseModel):
    department_id: str
    department_name: str
    factory_name: str
    scan_count: int
    average_smile_score: float
    previous_score: Optional[float] = None
    trend_delta: float = 0.0
    positive_rate: float


class LowScoreAlertItem(BaseModel):
    log_id: str
    employee_id: str
    employee_name: str
    factory_name: Optional[str] = None
    department_name: Optional[str] = None
    smile_score: float
    dominant_emotion: str
    status: str
    timestamp: datetime
    alert_reason: str


class TopPerformerItem(BaseModel):
    employee_id: str
    employee_name: str
    factory_name: Optional[str] = None
    department_name: Optional[str] = None
    average_smile_score: float
    scan_count: int


class DashboardAnalyticsResponse(BaseModel):
    period: str  # daily, weekly, monthly
    total_employees: int
    enrolled_employees: int
    active_employees: int
    total_factories: int
    total_departments: int
    total_scans: int
    period_average_score: float
    previous_period_average_score: float
    trend_delta: float
    daily_average_score: float
    weekly_average_score: float
    monthly_average_score: float
    positive_rate: float
    flagged_alerts_count: int
    trend_series: List[SmileTrendPoint]
    factory_comparison: List[FactoryComparisonItem]
    department_trends: List[DepartmentTrendItem]
    emotion_breakdown: dict
    low_score_alerts: List[LowScoreAlertItem]
    top_performers: List[TopPerformerItem]


# -------------------------------------------------------------
# Audit Logs & Security Center Schemas
# -------------------------------------------------------------
class AuditLogResponse(BaseModel):
    id: str
    admin_id: Optional[str] = None
    admin_username: Optional[str] = "System"
    admin_name: Optional[str] = "System"
    action: str
    ip_address: Optional[str] = None
    details: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class AuditLogPaginatedResponse(BaseModel):
    items: List[AuditLogResponse]
    total: int
    page: int
    size: int
    total_pages: int
    available_actions: List[str] = []


class SecuritySummaryResponse(BaseModel):
    total_audit_events: int
    events_today: int
    login_events_today: int
    total_admins: int
    active_admins: int
    superadmin_count: int


class AdminStatusUpdateRequest(BaseModel):
    is_active: bool


class AdminResetPasswordRequest(BaseModel):
    new_password: str = Field(..., min_length=8)


class MessageResponse(BaseModel):
    success: bool
    message: str


# -------------------------------------------------------------
# Dedicated Face Management & Biometrics Schemas
# -------------------------------------------------------------
class FaceSampleInput(BaseModel):
    sample_index: int  # 1 to 5
    angle: str  # "center", "left", "right", "top", "bottom"
    image_base64: str  # Base64 image data


class FaceEnrollmentBatchRequest(BaseModel):
    samples: List[FaceSampleInput]  # Expected 5 samples


class FaceTemplateResponse(BaseModel):
    id: str
    employee_id: str
    sample_index: int
    angle: str
    thumbnail_url: str
    quality_score: float
    created_at: datetime

    class Config:
        from_attributes = True


class FaceSummaryResponse(BaseModel):
    total_employees: int
    enrolled_employees: int
    pending_employees: int
    total_face_templates: int


class FaceEmployeeItemResponse(BaseModel):
    id: str
    employee_id: str
    full_name: str
    factory_name: Optional[str] = None
    department_name: Optional[str] = None
    assigned_hr_name: Optional[str] = None
    is_active: bool
    has_face_enrolled: bool
    samples_count: int
    primary_thumbnail_url: Optional[str] = None
    enrolled_at: Optional[datetime] = None


class FaceVerifyRequest(BaseModel):
    employee_id: str
    image_base64: str


class FaceVerifyResponse(BaseModel):
    is_match: bool
    confidence_score: float  # 0.0 to 1.0
    confidence_percentage: float  # 0% to 100%
    matched_angle: Optional[str] = None
    message: str


class FaceIdentifyRequest(BaseModel):
    image_base64: str
    threshold: Optional[float] = 0.65


class FaceIdentifyResponse(BaseModel):
    is_identified: bool
    matched_employee: Optional[FaceEmployeeItemResponse] = None
    confidence_score: float
    confidence_percentage: float
    matched_angle: Optional[str] = None
    message: str


# -------------------------------------------------------------
# Dedicated Fingerprint Management & Biometrics Schemas
# -------------------------------------------------------------
class FingerprintSampleInput(BaseModel):
    scan_index: int  # 1, 2, 3
    finger_index: int = 1  # 1 to 10
    finger_name: str = "Right Index"
    template_format: str = "OPENCV_RIDGE_128"  # OPENCV_RIDGE_128 | ISO_19794_2 | ANSI_378 | SDK_RAW
    image_base64: Optional[str] = None
    raw_template_data: Optional[str] = None
    device_name: Optional[str] = "USB Optical Scanner"
    quality_score: Optional[float] = None


class FingerprintEnrollmentBatchRequest(BaseModel):
    samples: List[FingerprintSampleInput]  # 3 sequential scan passes


class FingerprintRecordResponse(BaseModel):
    id: str
    employee_id: str
    finger_index: int
    finger_name: str
    scan_index: int
    template_format: str
    preview_url: Optional[str] = None
    quality_score: float
    device_name: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class FingerprintSummaryResponse(BaseModel):
    total_employees: int
    enrolled_employees: int
    pending_employees: int
    total_fingerprint_records: int


class FingerprintEmployeeItemResponse(BaseModel):
    id: str
    employee_id: str
    full_name: str
    factory_name: Optional[str] = None
    department_name: Optional[str] = None
    assigned_hr_name: Optional[str] = None
    is_active: bool
    has_fingerprint_enrolled: bool
    samples_count: int
    enrolled_fingers: List[str] = []
    primary_preview_url: Optional[str] = None
    enrolled_at: Optional[datetime] = None


class FingerprintVerifyRequest(BaseModel):
    employee_id: str
    image_base64: Optional[str] = None
    raw_template_data: Optional[str] = None
    threshold: Optional[float] = 0.70


class FingerprintVerifyResponse(BaseModel):
    is_match: bool
    confidence_score: float
    confidence_percentage: float
    matched_finger: Optional[str] = None
    message: str


class FingerprintIdentifyRequest(BaseModel):
    image_base64: Optional[str] = None
    raw_template_data: Optional[str] = None
    threshold: Optional[float] = 0.70


class FingerprintIdentifyResponse(BaseModel):
    is_identified: bool
    matched_employee: Optional[FingerprintEmployeeItemResponse] = None
    confidence_score: float
    confidence_percentage: float
    matched_finger: Optional[str] = None
    message: str


class ScannerSimulateRequest(BaseModel):
    seed_key: str = "demo_finger"
    scan_variation: int = 0
    finger_index: int = 1
    finger_name: str = "Right Index"
    device_name: str = "Simulated Optical SDK Scanner"


class ScannerCapturePayloadResponse(BaseModel):
    image_base64: str
    raw_template_data: str
    template_format: str
    quality_score: float
    device_name: str
    finger_index: int
    finger_name: str


