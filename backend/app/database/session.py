import os
from typing import Generator
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from app.core.config import settings

db_url = settings.DATABASE_URL
connect_args = {}
is_sqlite = db_url.startswith("sqlite")

if is_sqlite:
    connect_args = {"check_same_thread": False, "timeout": 30}
    # If using relative sqlite path, always resolve relative to project root / database directory
    raw_path = db_url.replace("sqlite:///", "")
    if not os.path.isabs(raw_path):
        root_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
        # Strip leading dots and slashes
        clean_path = raw_path.replace("../", "").replace("./", "").replace("\\", "/")
        if not clean_path.startswith("database/"):
            clean_path = os.path.join("database", os.path.basename(clean_path))
        abs_db_path = os.path.abspath(os.path.join(root_dir, clean_path))
        # Ensure directory exists
        os.makedirs(os.path.dirname(abs_db_path), exist_ok=True)
        # Use forward slashes for sqlite url on Windows
        db_url = f"sqlite:///{abs_db_path.replace(os.sep, '/')}"

engine = create_engine(
    db_url,
    connect_args=connect_args,
    pool_pre_ping=True,
)

if is_sqlite:
    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        """Enable SQLite WAL mode and busy_timeout for safe dual-backend concurrency."""
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.execute("PRAGMA synchronous=NORMAL;")
        cursor.execute("PRAGMA busy_timeout=10000;")
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency for yielding database sessions."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
