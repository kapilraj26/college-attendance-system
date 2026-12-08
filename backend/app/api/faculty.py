import secrets
from datetime import datetime, date, timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.dependencies import require_role
from app.models.user import User, UserRole
from app.models.subject import Subject
from app.models.attendance import AttendanceSession, AttendanceRecord, AttendanceStatus
from app.schemas.attendance import ManualAttendanceRequest

router = APIRouter(prefix="/api/faculty", tags=["Faculty"])

TOKEN_TTL_SECONDS = 15


def _token_payload(session: AttendanceSession, token: str) -> dict:
    """Shape expected by the QR frontend (it JSON-stringifies this for the code)."""
    return {
        "session_id": session.id,
        "token": token,
        "qr_payload": f"{session.id}:{token}",
        "expires_in_seconds": TOKEN_TTL_SECONDS,
    }


def _rotate_token(session: AttendanceSession) -> str:
    """Issue a fresh token and persist it (naive UTC to match DATETIME reads)."""
    token = secrets.token_hex(16)
    session.active_token = token
    session.token_expires_at = datetime.utcnow() + timedelta(seconds=TOKEN_TTL_SECONDS)
    return token


def _status_text(value) -> str:
    return value.value if isinstance(value, AttendanceStatus) else str(value)


def _get_active_session(session_id: int, db: Session) -> AttendanceSession:
    session = db.query(AttendanceSession).filter(
        AttendanceSession.id == session_id,
        AttendanceSession.is_active.is_(True)
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Active session not found")
    return session


@router.get("/subjects")
def get_faculty_subjects(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    if current_user.role == UserRole.admin:
        return db.query(Subject).all()
    return db.query(Subject).filter(Subject.faculty_id == current_user.id).all()


@router.post("/sessions/start")
def start_attendance_session(
    subject_id: int,
    period_number: int = 1,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    subject = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found")

    session = AttendanceSession(
        subject_id=subject.id,
        faculty_id=current_user.id,
        session_date=date.today(),
        period_number=period_number,
        active_token=secrets.token_hex(16),
        token_expires_at=datetime.utcnow() + timedelta(seconds=TOKEN_TTL_SECONDS),
        is_active=True,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    return _token_payload(session, session.active_token)


@router.get("/sessions/{session_id}/qr-token")
def get_qr_token(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    session = _get_active_session(session_id, db)
    token = _rotate_token(session)
    db.commit()

    return _token_payload(session, token)


@router.post("/sessions/{session_id}/close")
def close_session(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    session = db.query(AttendanceSession).filter(AttendanceSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    session.is_active = False
    db.commit()
    return {"message": "Attendance session closed"}


@router.get("/sessions/{session_id}/roster")
def get_session_roster(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    session = db.query(AttendanceSession).filter(AttendanceSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    subject = db.query(Subject).filter(Subject.id == session.subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found")

    students = db.query(User).filter(
        User.role == UserRole.student,
        User.department == subject.department,
        User.semester == subject.semester
    ).order_by(User.register_or_staff_id).all()

    records = db.query(AttendanceRecord).filter(
        AttendanceRecord.session_id == session_id
    ).all()
    record_map = {r.student_id: _status_text(r.status) for r in records}

    return [
        {
            "student_id": stu.id,
            "register_no": stu.register_or_staff_id,
            "full_name": stu.full_name,
            "status": record_map.get(stu.id, "Absent")
        }
        for stu in students
    ]


@router.post("/sessions/{session_id}/manual-mark")
def manual_mark_attendance(
    session_id: int,
    payload: ManualAttendanceRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    session = db.query(AttendanceSession).filter(AttendanceSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    student = db.query(User).filter(
        User.id == payload.student_id,
        User.role == UserRole.student
    ).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    try:
        status = AttendanceStatus.normalize(payload.status)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    record = db.query(AttendanceRecord).filter(
        AttendanceRecord.session_id == session_id,
        AttendanceRecord.student_id == payload.student_id
    ).first()
    if record:
        record.status = status
    else:
        db.add(AttendanceRecord(
            session_id=session_id,
            student_id=payload.student_id,
            status=status,
            device_ip="MANUAL_FACULTY"
        ))
    db.commit()
    return {"message": f"Marked as {status}"}
