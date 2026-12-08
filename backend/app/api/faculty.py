import secrets
from datetime import datetime, date, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.dependencies import require_role
from app.models.user import User, UserRole
from app.models.subject import Subject
from app.models.attendance import AttendanceSession, AttendanceRecord, AttendanceStatus
from app.schemas.attendance import SessionStart, ManualAttendanceRequest

router = APIRouter(prefix="/api/faculty", tags=["Faculty"])

@router.get("/subjects")
def get_faculty_subjects(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    if current_user.role == UserRole.admin:
        return db.query(Subject).all()
    return db.query(Subject).filter(Subject.faculty_id == current_user.id).all()

@router.post("/session/start")
def start_attendance_session(
    payload: SessionStart,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    token = secrets.token_hex(16)
    expires_at = datetime.now(timezone.utc) + timedelta(seconds=15)

    session = AttendanceSession(
        subject_id=payload.subject_id,
        faculty_id=current_user.id,
        session_date=date.today(),
        period_number=payload.period_number,
        active_token=token,
        token_expires_at=expires_at,
        is_active=True
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    return {
        "session_id": session.id,
        "qr_payload": f"{session.id}:{token}",
        "expires_in_seconds": 15
    }

@router.post("/session/{session_id}/refresh-qr")
def refresh_qr_token(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    session = db.query(AttendanceSession).filter(
        AttendanceSession.id == session_id,
        AttendanceSession.is_active == True
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Active session not found")

    new_token = secrets.token_hex(16)
    session.active_token = new_token
    session.token_expires_at = datetime.now(timezone.utc) + timedelta(seconds=15)
    db.commit()

    return {
        "session_id": session.id,
        "qr_payload": f"{session.id}:{new_token}",
        "expires_in_seconds": 15
    }

@router.post("/session/{session_id}/close")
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

@router.get("/session/{session_id}/roster")
def get_session_roster(
    session_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    session = db.query(AttendanceSession).filter(AttendanceSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    subject = db.query(Subject).filter(Subject.id == session.subject_id).first()
    students = db.query(User).filter(
        User.role == UserRole.student,
        User.department == subject.department,
        User.semester == subject.semester
    ).order_by(User.register_or_staff_id).all()

    records = db.query(AttendanceRecord).filter(
        AttendanceRecord.session_id == session_id
    ).all()
    record_map = {r.student_id: r.status.value for r in records}

    return [
        {
            "student_id": stu.id,
            "register_no": stu.register_or_staff_id,
            "full_name": stu.full_name,
            "status": record_map.get(stu.id, "Absent")
        }
        for stu in students
    ]

@router.post("/manual-mark")
def manual_mark_attendance(
    payload: ManualAttendanceRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    record = db.query(AttendanceRecord).filter(
        AttendanceRecord.session_id == payload.session_id,
        AttendanceRecord.student_id == payload.student_id
    ).first()
    if record:
        record.status = AttendanceStatus(payload.status)
    else:
        record = AttendanceRecord(
            session_id=payload.session_id,
            student_id=payload.student_id,
            status=AttendanceStatus(payload.status),
            device_ip="MANUAL_FACULTY"
        )
        db.add(record)
    db.commit()
    return {"message": f"Marked as {payload.status}"}