from app.core.database import SessionLocal, Base, engine
from app.core.security import hash_password
from app.models.user import User, UserRole
from app.models.subject import Subject

Base.metadata.create_all(bind=engine)
db = SessionLocal()

def seed():
    if db.query(User).first():
        print("Database already seeded!")
        return

    admin_user = User(
        register_or_staff_id="ADMIN01",
        full_name="Dr. HOD Cybersecurity",
        email="hod.cyber@college.edu",
        password_hash=hash_password("admin123"),
        role=UserRole.admin,
        department="CSE-Cybersecurity"
    )
    faculty_user = User(
        register_or_staff_id="FAC101",
        full_name="Prof. Arun Kumar",
        email="arun.cyber@college.edu",
        password_hash=hash_password("faculty123"),
        role=UserRole.faculty,
        department="CSE-Cybersecurity"
    )
    student_user = User(
        register_or_staff_id="811523104001",
        full_name="Kapilraj M",
        email="kapil@college.edu",
        password_hash=hash_password("student123"),
        role=UserRole.student,
        department="CSE-Cybersecurity",
        semester=5
    )
    db.add_all([admin_user, faculty_user, student_user])
    db.commit()
    db.refresh(faculty_user)

    sub = Subject(
        subject_code="CS3591",
        subject_name="Computer Networks & Security",
        department="CSE-Cybersecurity",
        semester=5,
        faculty_id=faculty_user.id
    )
    db.add(sub)
    db.commit()
    print("Seeded Admin (ADMIN01 / admin123), Faculty (FAC101 / faculty123), Student (811523104001 / student123)!")

if __name__ == "__main__":
    seed()