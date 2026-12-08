import { useEffect, useState } from "react";
import api from "../api/axios";
import Navbar from "../components/Navbar";

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState("reports");

  // Reports State
  const [department, setDepartment] = useState("CSE-Cybersecurity");
  const [semester, setSemester] = useState(5);
  const [report, setReport] = useState([]);

  // Subject & Date Analytics State
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [subjectStats, setSubjectStats] = useState([]);
  const [sessionHistory, setSessionHistory] = useState([]);
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState("");

  // Add Single User State
  const [userForm, setUserForm] = useState({
    register_or_staff_id: "",
    full_name: "",
    email: "",
    password: "",
    role: "student",
    department: "CSE-Cybersecurity",
    semester: 5,
  });

  // Bulk CSV Upload State
  const [csvFile, setCsvFile] = useState(null);

  // Add Subject State
  const [facultyList, setFacultyList] = useState([]);
  const [subjectForm, setSubjectForm] = useState({
    subject_code: "",
    subject_name: "",
    department: "CSE-Cybersecurity",
    semester: 5,
    faculty_id: "",
  });

  const [statusMsg, setStatusMsg] = useState(null);

  const fetchReport = () => {
    api
      .get(`/api/admin/shortage-report?department=${department}&semester=${semester}`)
      .then((res) => setReport(res.data));
  };

  const fetchAnalytics = () => {
    const params = new URLSearchParams({ department, semester });
    if (startDate) params.append("start_date", startDate);
    if (endDate) params.append("end_date", endDate);

    api
      .get(`/api/admin/subject-analytics?${params.toString()}`)
      .then((res) => setSubjectStats(res.data));

    if (selectedSubjectFilter) params.append("subject_id", selectedSubjectFilter);
    api
      .get(`/api/admin/session-history?${params.toString()}`)
      .then((res) => setSessionHistory(res.data));
  };

  const fetchFaculty = () => {
    api.get("/api/admin/faculty-list").then((res) => {
      setFacultyList(res.data);
      if (res.data.length > 0 && !subjectForm.faculty_id) {
        setSubjectForm((prev) => ({ ...prev, faculty_id: res.data[0].id }));
      }
    });
  };

  useEffect(() => {
    fetchReport();
    fetchFaculty();
  }, []);

  const downloadFile = async (type) => {
    const endpoint = type === "csv" ? "/api/admin/export-csv" : "/api/admin/export-pdf";
    const ext = type === "csv" ? "csv" : "pdf";
    const res = await api.get(`${endpoint}?department=${department}&semester=${semester}`, {
      responseType: "blob",
    });

    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Attendance_${department}_Sem${semester}.${ext}`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      const payload = {
        ...userForm,
        semester: userForm.role === "student" ? Number(userForm.semester) : null,
      };
      await api.post("/api/auth/register", payload);
      setStatusMsg({
        type: "success",
        text: `${userForm.role.toUpperCase()} (${userForm.full_name}) added successfully!`,
      });
      setUserForm({
        register_or_staff_id: "",
        full_name: "",
        email: "",
        password: "",
        role: "student",
        department: "CSE-Cybersecurity",
        semester: 5,
      });
      fetchReport();
      fetchFaculty();
    } catch (err) {
      setStatusMsg({ type: "error", text: err.response?.data?.detail || "Failed to add user." });
    }
  };

  const handleBulkUpload = async (e) => {
    e.preventDefault();
    if (!csvFile) return;
    setStatusMsg(null);
    const formData = new FormData();
    formData.append("file", csvFile);

    try {
      const res = await api.post("/api/admin/bulk-upload-students", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setStatusMsg({ type: "success", text: res.data.message });
      setCsvFile(null);
      e.target.reset();
      fetchReport();
    } catch (err) {
      setStatusMsg({ type: "error", text: err.response?.data?.detail || "CSV upload failed." });
    }
  };

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    setStatusMsg(null);
    try {
      await api.post("/api/admin/subjects", {
        ...subjectForm,
        semester: Number(subjectForm.semester),
        faculty_id: subjectForm.faculty_id ? Number(subjectForm.faculty_id) : null,
      });
      setStatusMsg({
        type: "success",
        text: `Subject ${subjectForm.subject_code} created & assigned!`,
      });
      setSubjectForm({
        subject_code: "",
        subject_name: "",
        department: "CSE-Cybersecurity",
        semester: 5,
        faculty_id: facultyList[0]?.id || "",
      });
    } catch (err) {
      setStatusMsg({ type: "error", text: err.response?.data?.detail || "Failed to create subject." });
    }
  };

  // KPI Metrics Calculation
  const totalStudents = report.length;
  const eligibleCount = report.filter((r) => r.eligible_for_exam).length;
  const shortageCount = totalStudents - eligibleCount;
  const avgAttendance =
    totalStudents > 0
      ? (report.reduce((sum, r) => sum + r.percentage, 0) / totalStudents).toFixed(1)
      : "0.0";

  return (
    <>
      <Navbar />
      <div className="container">
        {/* Tab Switcher */}
        <div style={{ display: "flex", gap: "0.75rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
          <button
            className={`btn ${activeTab === "reports" ? "btn-primary" : ""}`}
            style={{
              background: activeTab === "reports" ? "#2563eb" : "#e2e8f0",
              color: activeTab === "reports" ? "#fff" : "#0f172a",
            }}
            onClick={() => {
              setActiveTab("reports");
              setStatusMsg(null);
            }}
          >
            Attendance & Shortage Reports
          </button>
          <button
            className={`btn ${activeTab === "analytics" ? "btn-primary" : ""}`}
            style={{
              background: activeTab === "analytics" ? "#2563eb" : "#e2e8f0",
              color: activeTab === "analytics" ? "#fff" : "#0f172a",
            }}
            onClick={() => {
              setActiveTab("analytics");
              setStatusMsg(null);
              fetchAnalytics();
            }}
          >
            Subject & Date Analytics
          </button>
          <button
            className={`btn ${activeTab === "users" ? "btn-primary" : ""}`}
            style={{
              background: activeTab === "users" ? "#2563eb" : "#e2e8f0",
              color: activeTab === "users" ? "#fff" : "#0f172a",
            }}
            onClick={() => {
              setActiveTab("users");
              setStatusMsg(null);
            }}
          >
            + Add Student / Faculty
          </button>
          <button
            className={`btn ${activeTab === "subjects" ? "btn-primary" : ""}`}
            style={{
              background: activeTab === "subjects" ? "#2563eb" : "#e2e8f0",
              color: activeTab === "subjects" ? "#fff" : "#0f172a",
            }}
            onClick={() => {
              setActiveTab("subjects");
              setStatusMsg(null);
            }}
          >
            + Add Subject
          </button>
        </div>

        {statusMsg && (
          <div
            className="card"
            style={{
              background: statusMsg.type === "success" ? "#dcfce7" : "#fee2e2",
              color: statusMsg.type === "success" ? "#166534" : "#991b1b",
              fontWeight: 600,
            }}
          >
            {statusMsg.text}
          </div>
        )}

        {/* TAB 1: REPORTS */}
        {activeTab === "reports" && (
          <>
            {/* Executive Summary KPI Cards */}
            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-label">Total Students</div>
                <div className="kpi-value">{totalStudents}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Dept Avg Attendance</div>
                <div className="kpi-value">{avgAttendance}%</div>
              </div>
              <div className="kpi-card success">
                <div className="kpi-label">Exam Eligible (≥75%)</div>
                <div className="kpi-value" style={{ color: "#16a34a" }}>
                  {eligibleCount}
                </div>
              </div>
              <div className="kpi-card danger">
                <div className="kpi-label">Shortage List (&lt;75%)</div>
                <div className="kpi-value" style={{ color: "#dc2626" }}>
                  {shortageCount}
                </div>
              </div>
            </div>

            <div className="card">
              <h2>HOD / Management Attendance Analytics</h2>
              <div
                className="filter-grid"
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr auto",
                  gap: "1rem",
                  alignItems: "end",
                  marginTop: "1rem",
                }}
              >
                <div>
                  <label>Department</label>
                  <input value={department} onChange={(e) => setDepartment(e.target.value)} />
                </div>
                <div>
                  <label>Semester</label>
                  <input type="number" value={semester} onChange={(e) => setSemester(e.target.value)} />
                </div>
                <button className="btn btn-primary" style={{ marginBottom: "1rem" }} onClick={fetchReport}>
                  Load Report
                </button>
              </div>
            </div>

            <div className="card">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "1rem",
                }}
              >
                <h3>Student Eligibility & Shortage List (75% Criteria)</h3>
                <div style={{ display: "flex", gap: "0.75rem" }}>
                  <button className="btn btn-success" onClick={() => downloadFile("csv")}>
                    Export Excel (CSV)
                  </button>
                  <button className="btn btn-danger" onClick={() => downloadFile("pdf")}>
                    Export Official PDF
                  </button>
                </div>
              </div>

              <table>
                <thead>
                  <tr>
                    <th>Register No</th>
                    <th>Student Name</th>
                    <th>Attended / Total</th>
                    <th>Percentage</th>
                    <th>Exam Eligibility</th>
                  </tr>
                </thead>
                <tbody>
                  {report.map((row) => (
                    <tr key={row.register_no}>
                      <td>{row.register_no}</td>
                      <td>{row.full_name}</td>
                      <td>
                        {row.attended} / {row.total_classes}
                      </td>
                      <td>
                        <strong>{row.percentage}%</strong>
                      </td>
                      <td>
                        <span className={row.eligible_for_exam ? "badge-safe" : "badge-shortage"}>
                          {row.eligible_for_exam ? "Eligible" : "Shortage (<75%)"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* TAB 2: SUBJECT & DATE ANALYTICS */}
        {activeTab === "analytics" && (
          <>
            <div className="card">
              <h2>Subject-Wise & Date-Range Analytics</h2>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                  gap: "1rem",
                  alignItems: "end",
                  marginTop: "1rem",
                }}
              >
                <div>
                  <label>Department</label>
                  <input value={department} onChange={(e) => setDepartment(e.target.value)} />
                </div>
                <div>
                  <label>Semester</label>
                  <input type="number" value={semester} onChange={(e) => setSemester(e.target.value)} />
                </div>
                <div>
                  <label>From Date</label>
                  <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </div>
                <div>
                  <label>To Date</label>
                  <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </div>
                <div>
                  <label>Filter Subject (History)</label>
                  <select
                    value={selectedSubjectFilter}
                    onChange={(e) => setSelectedSubjectFilter(e.target.value)}
                  >
                    <option value="">All Subjects</option>
                    {subjectStats.map((s) => (
                      <option key={s.subject_id} value={s.subject_id}>
                        {s.subject_code} - {s.subject_name}
                      </option>
                    ))}
                  </select>
                </div>
                <button className="btn btn-primary" style={{ marginBottom: "1rem" }} onClick={fetchAnalytics}>
                  Apply Filters
                </button>
              </div>
            </div>

            <div className="card">
              <h3>Subject-Wise Attendance Performance</h3>
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Subject Name</th>
                    <th>Classes Conducted</th>
                    <th>Avg Attendance</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {subjectStats.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: "center", color: "#64748b" }}>
                        No subjects or sessions found for this filter.
                      </td>
                    </tr>
                  ) : (
                    subjectStats.map((s) => (
                      <tr key={s.subject_id}>
                        <td>
                          <strong>{s.subject_code}</strong>
                        </td>
                        <td>{s.subject_name}</td>
                        <td>{s.total_classes}</td>
                        <td>
                          <strong>{s.average_percentage}%</strong>
                        </td>
                        <td>
                          <span className={s.average_percentage >= 75 ? "badge-safe" : "badge-shortage"}>
                            {s.average_percentage >= 75 ? "Healthy (≥75%)" : "Low (<75%)"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h3>Date-Wise Class Session History</h3>
              <table>
                <thead>
                  <tr>
                    <th>Date & Time</th>
                    <th>Subject</th>
                    <th>Present / OD</th>
                    <th>Absent</th>
                    <th>Turnout</th>
                  </tr>
                </thead>
                <tbody>
                  {sessionHistory.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: "center", color: "#64748b" }}>
                        No class sessions conducted in this date range.
                      </td>
                    </tr>
                  ) : (
                    sessionHistory.map((h) => {
                      const pct =
                        h.total_students > 0
                          ? Math.round((h.present_count / h.total_students) * 100)
                          : 0;
                      return (
                        <tr key={h.session_id}>
                          <td>{h.date}</td>
                          <td>
                            <strong>{h.subject_code}</strong> - {h.subject_name}
                          </td>
                          <td style={{ color: "#16a34a", fontWeight: 600 }}>{h.present_count}</td>
                          <td style={{ color: "#dc2626", fontWeight: 600 }}>{h.absent_count}</td>
                          <td>
                            <strong>{pct}%</strong> ({h.present_count}/{h.total_students})
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* TAB 3: ADD STUDENT / FACULTY & BULK CSV */}
        {activeTab === "users" && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: "1.5rem",
              alignItems: "start",
            }}
          >
            <div className="card">
              <h2>Register Single Student or Faculty</h2>
              <form onSubmit={handleCreateUser} style={{ marginTop: "1rem" }}>
                <label>Role</label>
                <select
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                >
                  <option value="student">Student</option>
                  <option value="faculty">Faculty</option>
                  <option value="admin">Admin / HOD</option>
                </select>

                <label>{userForm.role === "student" ? "Register Number" : "Staff ID"}</label>
                <input
                  placeholder={userForm.role === "student" ? "e.g., 811523104002" : "e.g., FAC102"}
                  value={userForm.register_or_staff_id}
                  onChange={(e) => setUserForm({ ...userForm, register_or_staff_id: e.target.value })}
                  required
                />

                <label>Full Name</label>
                <input
                  placeholder="e.g., Priya Dharshini"
                  value={userForm.full_name}
                  onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                  required
                />

                <label>Email</label>
                <input
                  type="email"
                  placeholder="e.g., priya@jjcet.ac.in"
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  required
                />

                <label>Initial Password</label>
                <input
                  type="password"
                  placeholder="Set login password"
                  value={userForm.password}
                  onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  required
                />

                <label>Department</label>
                <input
                  value={userForm.department}
                  onChange={(e) => setUserForm({ ...userForm, department: e.target.value })}
                  required
                />

                {userForm.role === "student" && (
                  <>
                    <label>Semester</label>
                    <input
                      type="number"
                      min="1"
                      max="8"
                      value={userForm.semester}
                      onChange={(e) => setUserForm({ ...userForm, semester: e.target.value })}
                      required
                    />
                  </>
                )}

                <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
                  Create Account
                </button>
              </form>
            </div>

            <div className="card">
              <h2>Bulk Upload Students (CSV)</h2>
              <p style={{ color: "#64748b", fontSize: "0.9rem", margin: "0.75rem 0 1rem" }}>
                Import an entire class roster in one click. Required CSV headers:
                <br />
                <code>register_no, full_name, email, department, semester, password</code>
              </p>
              <form onSubmit={handleBulkUpload}>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setCsvFile(e.target.files[0])}
                  required
                />
                <button type="submit" className="btn btn-success" style={{ width: "100%", marginTop: "0.5rem" }}>
                  Upload Class CSV
                </button>
              </form>
            </div>
          </div>
        )}

        {/* TAB 4: ADD SUBJECT */}
        {activeTab === "subjects" && (
          <div className="card" style={{ maxWidth: "550px" }}>
            <h2>Add Subject & Assign Faculty</h2>
            <form onSubmit={handleCreateSubject} style={{ marginTop: "1rem" }}>
              <label>Subject Code</label>
              <input
                placeholder="e.g., CB3501"
                value={subjectForm.subject_code}
                onChange={(e) => setSubjectForm({ ...subjectForm, subject_code: e.target.value })}
                required
              />

              <label>Subject Name</label>
              <input
                placeholder="e.g., Cryptography and Network Security"
                value={subjectForm.subject_name}
                onChange={(e) => setSubjectForm({ ...subjectForm, subject_name: e.target.value })}
                required
              />

              <label>Department</label>
              <input
                value={subjectForm.department}
                onChange={(e) => setSubjectForm({ ...subjectForm, department: e.target.value })}
                required
              />

              <label>Semester</label>
              <input
                type="number"
                min="1"
                max="8"
                value={subjectForm.semester}
                onChange={(e) => setSubjectForm({ ...subjectForm, semester: e.target.value })}
                required
              />

              <label>Assign Faculty</label>
              <select
                value={subjectForm.faculty_id}
                onChange={(e) => setSubjectForm({ ...subjectForm, faculty_id: e.target.value })}
              >
                <option value="">-- Unassigned --</option>
                {facultyList.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.staff_id} - {f.full_name} ({f.department})
                  </option>
                ))}
              </select>

              <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
                Save Subject
              </button>
            </form>
          </div>
        )}
      </div>
    </>
  );
}