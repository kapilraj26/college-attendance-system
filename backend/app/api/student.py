import math
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, Header
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.dependencies import get_current_user, require_role
from app.models.user import User, UserRole
from app.models.subject import Subject
from app.models.attendance import AttendanceSession, AttendanceRecord

router = APIRouter(prefix="/api/student", tags=["Student"])


class QRScanPayload(BaseModel):
    session_id: int
    token: str


@router.post("/scan-qr")
def scan_qr(
    payload: QRScanPayload,
    request: Request,
    x_device_id: Optional[str] = Header(None, alias="X-Device-ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.student]))
):
    session = db.query(AttendanceSession).filter(
        AttendanceSession.id == payload.session_id
    ).first()
    if not session:
        raise HTTPException(status_code=404, detail="Invalid attendance session.")

    if not session.active_token or session.active_token != payload.token:
        raise HTTPException(status_code=400, detail="QR code expired or invalid. Scan the latest code!")

    if session.token_expires_at and datetime.utcnow() > session.token_expires_at:
        raise HTTPException(status_code=400, detail="QR code expired (15s limit exceeded). Scan again!")

    # Check if this student already scanned for this session
    existing_student = db.query(AttendanceRecord).filter(
        AttendanceRecord.session_id == session.id,
        AttendanceRecord.student_id == current_user.id
    ).first()
    if existing_student:
        raise HTTPException(status_code=400, detail="Your attendance is already marked for this class!")

    # Anti-Proxy Device / IP Fingerprint Lock Check
    client_ip = request.client.host if request.client else "unknown"
    fingerprint = f"{client_ip}|{x_device_id or 'browser'}"

    duplicate_device = db.query(AttendanceRecord).filter(
        AttendanceRecord.session_id == session.id,
        AttendanceRecord.device_fingerprint == fingerprint,
        AttendanceRecord.student_id != current_user.id
    ).first()

    if duplicate_device:
        raise HTTPException(
            status_code=403,
            detail="Anti-Proxy Alert: This phone/browser has already been used by another student in this session!"
        )

    new_record = AttendanceRecord(
        session_id=session.id,
        student_id=current_user.id,
        status="Present",
        device_fingerprint=fingerprint
    )
    db.add(new_record)
    db.commit()

    return {
        "message": f"Attendance marked for {session.subject.subject_code} - {session.subject.subject_name}!"
    }


@router.get("/summary")
def get_student_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.student]))
):
    subjects = db.query(Subject).filter(
        Subject.department == current_user.department,
        Subject.semester == current_user.semester
    ).all()

    summary = []
    for subj in subjects:
        sessions = db.query(AttendanceSession).filter(
            AttendanceSession.subject_id == subj.id
        ).all()
        session_ids = [s.id for s in sessions]
        total_classes = len(session_ids)

        attended = 0
        if session_ids:
            attended = db.query(AttendanceRecord).filter(
                AttendanceRecord.session_id.in_(session_ids),
                AttendanceRecord.student_id == current_user.id,
                AttendanceRecord.status.in_(["Present", "OD", "present", "od"])
            ).count()

        pct = round((attended / total_classes) * 100, 1) if total_classes > 0 else 100.0

        # 75% Eligibility Predictor Calculation
        if total_classes == 0:
            prediction = "No classes conducted yet"
        elif pct >= 75.0:
            can_miss = math.floor((attended / 0.75) - total_classes)
            prediction = f"Eligible (Can miss {max(can_miss, 0)} next classes)"
        else:
            needed = math.ceil((0.75 * total_classes - attended) / 0.25)
            prediction = f"Shortage! Attend next {max(needed, 1)} classes for 75%"

        summary.append({
            "subject_id": subj.id,
            "subject_code": subj.subject_code,
            "subject_name": subj.subject_name,
            "attended": attended,
            "total_classes": total_classes,
            "percentage": pct,
            "prediction_message": prediction
        })

    return summary