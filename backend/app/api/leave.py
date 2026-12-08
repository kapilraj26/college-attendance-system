from datetime import date
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_user, require_role
from app.models.user import User, UserRole
from app.models.attendance import Subject, AttendanceSession, AttendanceRecord
from app.models.leave import LeaveRequest

router = APIRouter(prefix="/api/leave", tags=["Leave & OD"])


class LeaveCreate(BaseModel):
    subject_id: int
    request_type: str  # "OD" or "Medical Leave"
    leave_date: date
    reason: str


@router.post("/apply")
def apply_leave(
    payload: LeaveCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.student]))
):
    subject = db.query(Subject).filter(Subject.id == payload.subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found")

    existing = db.query(LeaveRequest).filter(
        LeaveRequest.student_id == current_user.id,
        LeaveRequest.subject_id == payload.subject_id,
        LeaveRequest.leave_date == payload.leave_date
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="You already submitted a request for this subject and date.")

    new_req = LeaveRequest(
        student_id=current_user.id,
        subject_id=payload.subject_id,
        request_type=payload.request_type,
        leave_date=payload.leave_date,
        reason=payload.reason,
        status="Pending"
    )
    db.add(new_req)
    db.commit()
    return {"message": f"{payload.request_type} request submitted successfully!"}


@router.get("/my-requests")
def get_my_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.student]))
):
    reqs = (
        db.query(LeaveRequest)
        .filter(LeaveRequest.student_id == current_user.id)
        .order_by(LeaveRequest.created_at.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "subject_code": r.subject.subject_code,
            "subject_name": r.subject.subject_name,
            "request_type": r.request_type,
            "leave_date": str(r.leave_date),
            "reason": r.reason,
            "status": r.status,
        }
        for r in reqs
    ]


@router.get("/faculty-requests")
def get_faculty_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    query = db.query(LeaveRequest).join(Subject)
    if current_user.role == UserRole.faculty:
        query = query.filter(Subject.faculty_id == current_user.id)

    reqs = query.order_by(LeaveRequest.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "register_no": r.student.register_or_staff_id,
            "student_name": r.student.full_name,
            "subject_code": r.subject.subject_code,
            "subject_name": r.subject.subject_name,
            "request_type": r.request_type,
            "leave_date": str(r.leave_date),
            "reason": r.reason,
            "status": r.status,
        }
        for r in reqs
    ]


@router.put("/{request_id}/decision")
def decide_leave_request(
    request_id: int,
    action: str,  # "Approved" or "Rejected"
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.faculty, UserRole.admin]))
):
    if action not in ["Approved", "Rejected"]:
        raise HTTPException(status_code=400, detail="Action must be Approved or Rejected")

    req = db.query(LeaveRequest).filter(LeaveRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")

    req.status = action

    # If Approved & type is OD, auto-credit OD in AttendanceRecord for sessions on that date
    if action == "Approved" and req.request_type == "OD":
        sessions = db.query(AttendanceSession).filter(
            AttendanceSession.subject_id == req.subject_id,
            func.date(AttendanceSession.created_at) == req.leave_date
        ).all()

        for session in sessions:
            record = db.query(AttendanceRecord).filter(
                AttendanceRecord.session_id == session.id,
                AttendanceRecord.student_id == req.student_id
            ).first()
            if record:
                record.status = "OD"
            else:
                db.add(AttendanceRecord(
                    session_id=session.id,
                    student_id=req.student_id,
                    status="OD"
                ))

    db.commit()
    return {"message": f"Request marked as {action}."}