from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.core.database import Base, engine

# Import all models so SQLAlchemy creates/verifies all MySQL tables on startup
from app.models.user import User
from app.models.subject import Subject
from app.models.attendance import AttendanceSession, AttendanceRecord
from app.models.leave import LeaveRequest

# Import all API routers
from app.api import auth, faculty, student, admin, leave

# Create database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Smart Campus Anti-Proxy Attendance System",
    description="Role-based QR Attendance, 75% Eligibility Predictor, OD Workflow, and HOD Analytics API",
    version="2.0.0",
)

# CORS Middleware (allows Vite dev server & LAN HTTPS mobile clients)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register Routers
app.include_router(auth.router)
app.include_router(faculty.router)
app.include_router(student.router)
app.include_router(admin.router)
app.include_router(leave.router)


@app.get("/")
def root():
    return {
        "status": "running",
        "system": "Smart Campus Anti-Proxy Attendance System",
        "docs": "/docs",
    }


@app.get("/health")
def health():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_status = "up"
    except Exception:
        db_status = "down"
    return {"status": "healthy" if db_status == "up" else "degraded", "database": db_status}