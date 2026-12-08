from pydantic import BaseModel
from datetime import date, datetime
from typing import Optional

class SubjectCreate(BaseModel):
    subject_code: str
    subject_name: str
    department: str
    semester: int
    faculty_id: Optional[int] = None

class SessionStart(BaseModel):
    subject_id: int
    period_number: int

class QRScanRequest(BaseModel):
    session_id: int
    token: str

class ManualAttendanceRequest(BaseModel):
    session_id: Optional[int] = None  # taken from the URL path when omitted
    student_id: int
    status: str = "Present"  # Present, Absent, OD