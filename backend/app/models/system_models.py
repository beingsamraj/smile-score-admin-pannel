import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    String,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.database.session import Base


def get_utc_now():
    return datetime.now(timezone.utc)


class Factory(Base):
    """
    Factory entity: Parent organizational unit.
    """
    __tablename__ = "factories"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    name = Column(String(128), nullable=False, index=True)
    factory_code = Column(String(64), unique=True, nullable=False, index=True)
    address = Column(String(255), nullable=False)
    city = Column(String(64), nullable=False)
    state = Column(String(64), nullable=False)
    country = Column(String(64), nullable=False)
    phone = Column(String(32), nullable=False)
    email = Column(String(128), nullable=False)
    description = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=get_utc_now, nullable=False)
    updated_at = Column(DateTime, default=get_utc_now, onupdate=get_utc_now, nullable=False)

    # Relationships
    departments = relationship("Department", back_populates="factory", cascade="all, delete-orphan")
    hr_accounts = relationship("HRAccount", back_populates="factory", cascade="all, delete-orphan")
    employees = relationship("Employee", back_populates="factory")

    def __repr__(self):
        return f"<Factory(id={self.id}, code={self.factory_code}, name={self.name})>"


class Department(Base):
    """
    Department entity: Belongs to a specific factory.
    """
    __tablename__ = "departments"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    factory_id = Column(String(36), ForeignKey("factories.id", ondelete="RESTRICT"), nullable=False, index=True)
    name = Column(String(128), nullable=False, index=True)
    department_code = Column(String(64), nullable=False, index=True)
    description = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=get_utc_now, nullable=False)
    updated_at = Column(DateTime, default=get_utc_now, onupdate=get_utc_now, nullable=False)

    __table_args__ = (
        UniqueConstraint("factory_id", "department_code", name="uq_factory_department_code"),
        UniqueConstraint("factory_id", "name", name="uq_factory_department_name"),
    )

    # Relationships
    factory = relationship("Factory", back_populates="departments")
    hr_accounts = relationship("HRAccount", back_populates="department", cascade="all, delete-orphan")
    designations = relationship("Designation", back_populates="department")
    employees = relationship("Employee", back_populates="department_rel")

    def __repr__(self):
        return f"<Department(id={self.id}, code={self.department_code}, factory_id={self.factory_id})>"


class HRAccount(Base):
    """
    HR User account: Linked to both a Factory and a Department.
    Separate identity and role from Superadmin/Admin.
    """
    __tablename__ = "hr_accounts"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    factory_id = Column(String(36), ForeignKey("factories.id", ondelete="RESTRICT"), nullable=False, index=True)
    department_id = Column(String(36), ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False, index=True)
    full_name = Column(String(128), nullable=False, index=True)
    username = Column(String(64), unique=True, nullable=False, index=True)
    email = Column(String(128), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    phone = Column(String(32), nullable=False)
    role = Column(String(32), default="hr", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=get_utc_now, nullable=False)
    updated_at = Column(DateTime, default=get_utc_now, onupdate=get_utc_now, nullable=False)
    last_login_at = Column(DateTime, nullable=True)

    # Relationships
    factory = relationship("Factory", back_populates="hr_accounts")
    department = relationship("Department", back_populates="hr_accounts")
    employees = relationship("Employee", back_populates="assigned_hr")

    def __repr__(self):
        return f"<HRAccount(id={self.id}, username={self.username}, factory_id={self.factory_id})>"


class Designation(Base):
    __tablename__ = "designations"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    title = Column(String(128), unique=True, nullable=False, index=True)
    department_id = Column(String(36), ForeignKey("departments.id"), nullable=True)
    created_at = Column(DateTime, default=get_utc_now, nullable=False)

    department = relationship("Department", back_populates="designations")


class Employee(Base):
    """
    Employee record: Belongs to Factory, Department, and is assigned to an HR account.
    """
    __tablename__ = "employees"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    employee_id = Column(String(16), unique=True, nullable=False, index=True)  # Up to 16 numeric digits preserved as string
    full_name = Column(String(128), nullable=False, index=True)
    factory_id = Column(String(36), ForeignKey("factories.id", ondelete="RESTRICT"), nullable=True, index=True)
    department_id = Column(String(36), ForeignKey("departments.id", ondelete="RESTRICT"), nullable=True, index=True)
    assigned_hr_id = Column(String(36), ForeignKey("hr_accounts.id", ondelete="RESTRICT"), nullable=True, index=True)

    # Compatibility string fields
    department = Column(String(128), nullable=True)
    designation = Column(String(128), nullable=True)

    # Biometrics references (optional)
    face_id = Column(String(64), nullable=True)
    fingerprint_id = Column(String(64), nullable=True)
    is_enrolled = Column(Boolean, default=False, nullable=False)
    enrolled_at = Column(DateTime, nullable=True)

    # Contact Info
    phone = Column(String(32), nullable=True)
    email = Column(String(128), nullable=True)

    # Status & Soft Deletion
    is_active = Column(Boolean, default=True, nullable=False)
    is_deleted = Column(Boolean, default=False, nullable=False, index=True)
    deleted_at = Column(DateTime, nullable=True)

    created_at = Column(DateTime, default=get_utc_now, nullable=False)
    updated_at = Column(DateTime, default=get_utc_now, onupdate=get_utc_now, nullable=False)

    # Relationships
    factory = relationship("Factory", back_populates="employees")
    department_rel = relationship("Department", back_populates="employees")
    assigned_hr = relationship("HRAccount", back_populates="employees")
    transfer_history = relationship("EmployeeTransferHistory", back_populates="employee", cascade="all, delete-orphan", order_by="desc(EmployeeTransferHistory.transfer_date)")

    def __repr__(self):
        return f"<Employee(id={self.id}, employee_id={self.employee_id}, name={self.full_name})>"


class EmployeeTransferHistory(Base):
    """
    Preserves audit history for Employee Department and Factory transfers.
    """
    __tablename__ = "employee_transfer_history"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    employee_id = Column(String(36), ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    transfer_type = Column(String(32), nullable=False)  # "department" or "factory"

    # Previous assignments
    previous_factory_id = Column(String(36), nullable=True)
    previous_factory_name = Column(String(128), nullable=True)
    previous_department_id = Column(String(36), nullable=True)
    previous_department_name = Column(String(128), nullable=True)
    previous_hr_id = Column(String(36), nullable=True)
    previous_hr_name = Column(String(128), nullable=True)

    # New assignments
    new_factory_id = Column(String(36), nullable=False)
    new_factory_name = Column(String(128), nullable=True)
    new_department_id = Column(String(36), nullable=False)
    new_department_name = Column(String(128), nullable=True)
    new_hr_id = Column(String(36), nullable=False)
    new_hr_name = Column(String(128), nullable=True)

    transferred_by_admin_id = Column(String(36), nullable=True)
    transfer_date = Column(DateTime, default=get_utc_now, nullable=False, index=True)
    reason = Column(Text, nullable=True)

    # Relationship
    employee = relationship("Employee", back_populates="transfer_history")

    def __repr__(self):
        return f"<EmployeeTransferHistory(id={self.id}, type={self.transfer_type}, emp_id={self.employee_id})>"


class FaceTemplate(Base):
    """Face biometric enrollment records (5-angle multi-sample storage)."""
    __tablename__ = "face_templates"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    employee_id = Column(String(36), ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    sample_index = Column(Integer, nullable=False, default=1)
    angle = Column(String(32), default="center", nullable=False)  # center, left, right, top, bottom
    file_path = Column(String(512), nullable=False)
    embedding = Column(Text, nullable=True)  # JSON or base64 representation
    quality_score = Column(Float, default=1.0, nullable=False)
    created_at = Column(DateTime, default=get_utc_now, nullable=False)


class FingerprintRecord(Base):
    """Fingerprint biometric enrollment and verification records."""
    __tablename__ = "fingerprint_records"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    employee_id = Column(String(36), ForeignKey("employees.id", ondelete="CASCADE"), nullable=False, index=True)
    finger_index = Column(Integer, default=1, nullable=False)  # 1-10 ISO finger index
    finger_name = Column(String(64), default="Right Index", nullable=False)
    scan_index = Column(Integer, default=1, nullable=False)  # Sequential scan pass (1, 2, 3)
    template_format = Column(String(32), default="OPENCV_RIDGE_128", nullable=False)  # OPENCV_RIDGE_128, ISO_19794_2, ANSI_378
    template_data = Column(Text, nullable=False)  # Compressed template / SDK payload
    embedding = Column(Text, nullable=True)  # Compressed 128-d normalized ridge vector
    preview_path = Column(String(512), nullable=True)  # Compressed WebP ridge preview path
    quality_score = Column(Float, default=1.0, nullable=False)
    device_name = Column(String(128), nullable=True)
    created_at = Column(DateTime, default=get_utc_now, nullable=False)


class EmotionLog(Base):
    """Emotion monitoring and Smile Score logs."""
    __tablename__ = "emotion_logs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    employee_uuid = Column(String(36), ForeignKey("employees.id", ondelete="SET NULL"), nullable=True, index=True)
    employee_id = Column(String(64), nullable=False, index=True)
    employee_name = Column(String(128), nullable=False)
    factory_id = Column(String(36), nullable=True, index=True)
    factory_name = Column(String(128), nullable=True)
    department_id = Column(String(36), nullable=True, index=True)
    department_name = Column(String(128), nullable=True)
    smile_score = Column(Float, nullable=False)
    confidence = Column(Float, nullable=False)
    dominant_emotion = Column(String(32), default="happy", nullable=False, index=True)  # happy, neutral, sad, surprised, angry, stressed
    emotion_breakdown = Column(Text, nullable=True)  # JSON string
    verification_method = Column(String(32), default="face", nullable=False)  # face, fingerprint, kiosk, manual
    device_id = Column(String(64), nullable=True)
    status = Column(String(32), default="verified", nullable=False)  # verified, flagged, rejected
    notes = Column(Text, nullable=True)
    timestamp = Column(DateTime, default=get_utc_now, nullable=False, index=True)
    raw_payload = Column(Text, nullable=True)


class AttendanceLog(Base):
    """Biometric login / check-in attendance logs written by User Panel & read by Admin Panel."""
    __tablename__ = "attendance_logs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    employee_uuid = Column(String(36), ForeignKey("employees.id", ondelete="SET NULL"), nullable=True, index=True)
    employee_id = Column(String(16), nullable=False, index=True)
    employee_name = Column(String(128), nullable=False)
    factory_id = Column(String(36), nullable=True, index=True)
    factory_name = Column(String(128), nullable=True)
    department_id = Column(String(36), nullable=True, index=True)
    department_name = Column(String(128), nullable=True)
    face_confidence = Column(Float, nullable=True)
    fingerprint_confidence = Column(Float, nullable=True)
    verification_mode = Column(String(32), default="face_and_fingerprint", nullable=False)
    device_id = Column(String(64), nullable=True)
    check_in_at = Column(DateTime, default=get_utc_now, nullable=False, index=True)
    status = Column(String(32), default="checked_in", nullable=False)


class AuditLog(Base):
    """Admin security and audit trail."""
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    admin_id = Column(String(36), nullable=True, index=True)
    action = Column(String(128), nullable=False)
    ip_address = Column(String(64), nullable=True)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime, default=get_utc_now, nullable=False, index=True)
