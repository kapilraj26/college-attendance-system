import enum
from datetime import date, datetime
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.core.database import Base


class AttendanceStatus(str, enum.Enum):
    Present = "Present"
    Absent = "Absent"
    OD = "OD"

    @classmethod
    def normalize(cls, value) -> str:
        """Map any casing ("present", "OD", ...) to the stored ENUM value."""
        key = str(value).strip().upper()
        mapping = {"PRESENT": "Present", "ABSENT": "Absent", "OD": "OD"}
        if key not in mapping:
            raise ValueError("Status must be one of: Present, Absent, OD")
        return mapping[key]


class AttendanceSession(Base):
    __tablename__ = "attendance_sessions"

    id = Column(Integer, primary_key=True, index=True)
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    faculty_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    session_date = Column(Date, nullable=False, default=date.today)
    period_number = Column(Integer, nullable=False, default=1)
    active_token = Column(String(64), nullable=False)
    token_expires_at = Column(DateTime, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    subject = relationship("Subject")
    faculty = relationship("User", foreign_keys=[faculty_id])
    records = relationship("AttendanceRecord", back_populates="session")


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"
    __table_args__ = (
        UniqueConstraint("session_id", "student_id", name="uq_session_student"),
    )

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("attendance_sessions.id"), nullable=False)
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(String(20), default="Present", nullable=False)
    device_ip = Column(String(45), nullable=True)
    device_fingerprint = Column(String(255), nullable=True)
    marked_at = Column(DateTime, default=datetime.utcnow)

    session = relationship("AttendanceSession", back_populates="records")
    student = relationship("User", foreign_keys=[student_id])
