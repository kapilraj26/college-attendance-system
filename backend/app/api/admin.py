import csv
import io
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from app.core.security import hash_password
from fastapi.responses import StreamingResponse
from fpdf import FPDF
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.dependencies import require_role
from app.models.user import User, UserRole
from app.models.subject import Subject
from app.models.attendance import AttendanceSession, AttendanceRecord, AttendanceStatus
from app.schemas.attendance import SubjectCreate
from datetime import date
from typing import Optional
from fastapi import Query
from sqlalchemy import func
from app.models.attendance import Subject, AttendanceSession, AttendanceRecord

router = APIRouter(prefix="/api/admin", tags=["Admin"])

def build_shortage_data(department: str, semester: int, db: Session):
    students = db.query(User).filter(
        User.role == UserRole.student,
        User.department == department,
        User.semester == semester
    ).all()

    total_sessions = db.query(AttendanceSession).join(
        Subject, AttendanceSession.subject_id == Subject.id
    ).filter(
        Subject.department == department,
        Subject.semester == semester
    ).count()

    report = []
    for stu in students:
        attended = db.query(AttendanceRecord).join(
            AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id
        ).join(
            Subject, AttendanceSession.subject_id == Subject.id
        ).filter(
            Subject.department == department,
            Subject.semester == semester,
            AttendanceRecord.student_id == stu.id,
            AttendanceRecord.status.in_([AttendanceStatus.Present, AttendanceStatus.OD])
        ).count()

        pct = round((attended / total_sessions) * 100, 2) if total_sessions > 0 else 100.0
        report.append({
            "register_no": stu.register_or_staff_id,
            "full_name": stu.full_name,
            "total_classes": total_sessions,
            "attended": attended,
            "percentage": pct,
            "eligible_for_exam": pct >= 75.0
        })
    return report

@router.post("/subjects")
def create_subject(
    payload: SubjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.admin]))
):
    subject = Subject(**payload.model_dump())
    db.add(subject)
    db.commit()
    db.refresh(subject)
    return subject

@router.get("/shortage-report")
def get_shortage_report(
    department: str,
    semester: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.admin, UserRole.faculty]))
):
    return build_shortage_data(department, semester, db)

@router.get("/export-csv")
def export_shortage_csv(
    department: str,
    semester: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.admin, UserRole.faculty]))
):
    data = build_shortage_data(department, semester, db)
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Register No", "Student Name", "Attended", "Total Classes", "Percentage (%)", "Status"])
    for row in data:
        writer.writerow([
            row["register_no"],
            row["full_name"],
            row["attended"],
            row["total_classes"],
            row["percentage"],
            "Eligible" if row["eligible_for_exam"] else "Shortage (<75%)"
        ])
    output.seek(0)
    filename = f"Attendance_{department}_Sem{semester}.csv"
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@router.get("/export-pdf")
def export_shortage_pdf(
    department: str,
    semester: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.admin, UserRole.faculty]))
):
    data = build_shortage_data(department, semester, db)
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Arial", "B", 14)
    pdf.cell(0, 10, f"J.J. College of Engineering & Technology - Attendance Report", ln=True, align="C")
    pdf.set_font("Arial", "", 11)
    pdf.cell(0, 8, f"Department: {department}  |  Semester: {semester}", ln=True, align="C")
    pdf.ln(6)

    # Table Header
    pdf.set_font("Arial", "B", 10)
    pdf.cell(40, 8, "Register No", border=1)
    pdf.cell(55, 8, "Student Name", border=1)
    pdf.cell(30, 8, "Attended", border=1, align="C")
    pdf.cell(30, 8, "Percentage", border=1, align="C")
    pdf.cell(35, 8, "Status", border=1, align="C")
    pdf.ln()

    # Table Rows
    pdf.set_font("Arial", "", 10)
    for row in data:
        pdf.cell(40, 8, str(row["register_no"]), border=1)
        pdf.cell(55, 8, str(row["full_name"]), border=1)
        pdf.cell(30, 8, f"{row['attended']} / {row['total_classes']}", border=1, align="C")
        pdf.cell(30, 8, f"{row['percentage']}%", border=1, align="C")
        status_text = "Eligible" if row["eligible_for_exam"] else "Shortage"
        pdf.cell(35, 8, status_text, border=1, align="C")
        pdf.ln()

    pdf_bytes = pdf.output(dest="S").encode("latin-1")
    filename = f"Attendance_{department}_Sem{semester}.pdf"
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@router.get("/faculty-list")
def get_faculty_list(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.admin]))
):
    faculty = db.query(User).filter(User.role == UserRole.faculty).all()
    return [
        {
            "id": f.id,
            "staff_id": f.register_or_staff_id,
            "full_name": f.full_name,
            "department": f.department
        }
        for f in faculty
    ]

@router.post("/bulk-upload-students")
async def bulk_upload_students(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.admin]))
):
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file")

    content = await file.read()
    decoded = content.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(decoded))

    added = 0
    skipped = 0
    for row in reader:
        reg_no = row.get("register_no", "").strip()
        full_name = row.get("full_name", "").strip()
        email = row.get("email", "").strip()
        dept = row.get("department", "CSE-Cybersecurity").strip()
        sem = int(row.get("semester", 5))
        password = row.get("password", "student123").strip() or "student123"

        if not reg_no or not full_name:
            continue

        exists = db.query(User).filter(User.register_or_staff_id == reg_no).first()
        if exists:
            skipped += 1
            continue

        new_student = User(
            register_or_staff_id=reg_no,
            full_name=full_name,
            email=email or f"{reg_no.lower()}@jjcet.ac.in",
            password_hash=hash_password(password),
            role=UserRole.student,
            department=dept,
            semester=sem
        )
        db.add(new_student)
        added += 1

    db.commit()
    return {"message": f"Bulk import complete: {added} students added, {skipped} skipped (already exist)."}

@router.get("/subject-analytics")
def get_subject_analytics(
    department: str = "CSE-Cybersecurity",
    semester: int = 5,
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.admin, UserRole.faculty]))
):
    subjects = db.query(Subject).filter(
        Subject.department == department,
        Subject.semester == semester
    ).all()

    total_students = db.query(User).filter(
        User.role == UserRole.student,
        User.department == department,
        User.semester == semester
    ).count()

    results = []
    for subj in subjects:
        session_query = db.query(AttendanceSession).filter(AttendanceSession.subject_id == subj.id)
        if start_date:
            session_query = session_query.filter(func.date(AttendanceSession.created_at) >= start_date)
        if end_date:
            session_query = session_query.filter(func.date(AttendanceSession.created_at) <= end_date)

        sessions = session_query.all()
        session_ids = [s.id for s in sessions]
        total_classes = len(session_ids)

        present_or_od = 0
        if session_ids:
            present_or_od = db.query(AttendanceRecord).filter(
                AttendanceRecord.session_id.in_(session_ids),
                AttendanceRecord.status.in_(["present", "od", "Present", "OD"])
            ).count()

        expected_total = total_classes * total_students
        avg_pct = round((present_or_od / expected_total) * 100, 1) if expected_total > 0 else 0.0

        results.append({
            "subject_id": subj.id,
            "subject_code": subj.subject_code,
            "subject_name": subj.subject_name,
            "total_classes": total_classes,
            "total_students": total_students,
            "average_percentage": avg_pct,
        })

    return results


@router.get("/session-history")
def get_session_history(
    department: str = "CSE-Cybersecurity",
    semester: int = 5,
    subject_id: Optional[int] = Query(None),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role([UserRole.admin, UserRole.faculty]))
):
    query = db.query(AttendanceSession).join(Subject).filter(
        Subject.department == department,
        Subject.semester == semester
    )

    if subject_id:
        query = query.filter(AttendanceSession.subject_id == subject_id)
    if start_date:
        query = query.filter(func.date(AttendanceSession.created_at) >= start_date)
    if end_date:
        query = query.filter(func.date(AttendanceSession.created_at) <= end_date)

    sessions = query.order_by(AttendanceSession.created_at.desc()).limit(50).all()

    total_students = db.query(User).filter(
        User.role == UserRole.student,
        User.department == department,
        User.semester == semester
    ).count()

    history = []
    for s in sessions:
        present_count = db.query(AttendanceRecord).filter(
            AttendanceRecord.session_id == s.id,
            AttendanceRecord.status.in_(["present", "od", "Present", "OD"])
        ).count()
        absent_count = max(total_students - present_count, 0)

        history.append({
            "session_id": s.id,
            "date": s.created_at.strftime("%Y-%m-%d %I:%M %p") if s.created_at else "N/A",
            "subject_code": s.subject.subject_code,
            "subject_name": s.subject.subject_name,
            "present_count": present_count,
            "absent_count": absent_count,
            "total_students": total_students,
        })

    return history