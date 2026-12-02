from sqlalchemy.orm import Session
from sqlalchemy import text
from app.database.session import Base, engine, SessionLocal
from app.models.admin_user import AdminUser
from app.models.system_models import (
    Factory,
    Department,
    HRAccount,
    Designation,
    Employee,
    EmployeeTransferHistory,
    FaceTemplate,
    FingerprintRecord,
    EmotionLog,
    AttendanceLog,
    AuditLog,
)
from app.core.config import settings
from app.core.security import hash_password
from app.core.logging import logger


def init_db() -> None:
    """Initialize database tables and create default superadmin if table is empty."""
    logger.info("Initializing database schema...")
    Base.metadata.create_all(bind=engine)

    db: Session = SessionLocal()
    try:
        # Check and migrate columns on SQLite if missing
        try:
            cols = [row[1] for row in db.execute(text("PRAGMA table_info(employees)")).fetchall()]
            migrations = [
                ("factory_id", "VARCHAR(36) REFERENCES factories(id)"),
                ("department_id", "VARCHAR(36) REFERENCES departments(id)"),
                ("assigned_hr_id", "VARCHAR(36) REFERENCES hr_accounts(id)"),
                ("phone", "VARCHAR(32)"),
                ("email", "VARCHAR(128)"),
                ("face_id", "VARCHAR(64)"),
                ("fingerprint_id", "VARCHAR(64)"),
                ("is_deleted", "BOOLEAN DEFAULT 0"),
                ("deleted_at", "DATETIME"),
            ]
            # Migrate face_templates columns if missing
            face_cols = [row[1] for row in db.execute(text("PRAGMA table_info(face_templates)")).fetchall()]
            face_migrations = [
                ("angle", "VARCHAR(32) DEFAULT 'center'"),
                ("quality_score", "FLOAT DEFAULT 1.0"),
            ]
            for col_name, col_type in face_migrations:
                if col_name not in face_cols:
                    db.execute(text(f"ALTER TABLE face_templates ADD COLUMN {col_name} {col_type}"))
                    logger.info(f"Migrated face_templates table: added {col_name} column.")

            # Migrate fingerprint_records columns if missing
            fp_cols = [row[1] for row in db.execute(text("PRAGMA table_info(fingerprint_records)")).fetchall()]
            fp_migrations = [
                ("finger_name", "VARCHAR(64) DEFAULT 'Right Index'"),
                ("scan_index", "INTEGER DEFAULT 1"),
                ("template_format", "VARCHAR(32) DEFAULT 'OPENCV_RIDGE_128'"),
                ("embedding", "TEXT"),
                ("preview_path", "VARCHAR(512)"),
                ("quality_score", "FLOAT DEFAULT 1.0"),
                ("device_name", "VARCHAR(128)"),
            ]
            for col_name, col_type in fp_migrations:
                if col_name not in fp_cols:
                    db.execute(text(f"ALTER TABLE fingerprint_records ADD COLUMN {col_name} {col_type}"))
                    logger.info(f"Migrated fingerprint_records table: added {col_name} column.")

            # Migrate emotion_logs columns if missing
            emo_cols = [row[1] for row in db.execute(text("PRAGMA table_info(emotion_logs)")).fetchall()]
            emo_migrations = [
                ("employee_uuid", "VARCHAR(36)"),
                ("factory_id", "VARCHAR(36)"),
                ("factory_name", "VARCHAR(128)"),
                ("department_id", "VARCHAR(36)"),
                ("department_name", "VARCHAR(128)"),
                ("dominant_emotion", "VARCHAR(32) DEFAULT 'happy'"),
                ("emotion_breakdown", "TEXT"),
                ("verification_method", "VARCHAR(32) DEFAULT 'face'"),
                ("device_id", "VARCHAR(64)"),
                ("notes", "TEXT"),
            ]
            for col_name, col_type in emo_migrations:
                if col_name not in emo_cols:
                    db.execute(text(f"ALTER TABLE emotion_logs ADD COLUMN {col_name} {col_type}"))
                    logger.info(f"Migrated emotion_logs table: added {col_name} column.")
            db.commit()
        except Exception as mig_err:
            logger.warning(f"Column migration check note: {mig_err}")

        # Check if an admin user already exists
        existing_admin = db.query(AdminUser).first()
        if not existing_admin:
            logger.info("No admin user found. Creating initial Superadmin user...")
            superadmin = AdminUser(
                username=settings.FIRST_SUPERADMIN_USERNAME,
                email=settings.FIRST_SUPERADMIN_EMAIL,
                full_name=settings.FIRST_SUPERADMIN_NAME,
                hashed_password=hash_password(settings.FIRST_SUPERADMIN_PASSWORD),
                role="superadmin",
                is_active=True,
            )
            db.add(superadmin)
            
            # Initial audit entry
            audit = AuditLog(
                action="SYSTEM_INIT",
                details="Initial superadmin account automatically seeded.",
            )
            db.add(audit)
            db.commit()
            logger.info(f"Initial superadmin created: {superadmin.username} ({superadmin.email})")
        else:
            logger.info("Admin user(s) already exist. Skipping seed.")
    except Exception as e:
        logger.error(f"Error during database initialization: {e}")
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
