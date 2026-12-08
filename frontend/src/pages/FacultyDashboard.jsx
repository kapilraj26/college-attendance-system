import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import api from "../api/axios";
import Navbar from "../components/Navbar";

export default function FacultyDashboard() {
  const [activeTab, setActiveTab] = useState("session");
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [session, setSession] = useState(null);
  const [qrPayload, setQrPayload] = useState("");
  const [countdown, setCountdown] = useState(15);
  const [roster, setRoster] = useState([]);

  // Leave / OD Approvals State
  const [leaveRequests, setLeaveRequests] = useState([]);

  const fetchSubjects = () => {
    api.get("/api/faculty/subjects").then((res) => {
      setSubjects(res.data);
      if (res.data.length > 0 && !selectedSubject) {
        setSelectedSubject(res.data[0].id);
      }
    });
  };

  const fetchLeaveRequests = () => {
    api.get("/api/leave/faculty-requests").then((res) => setLeaveRequests(res.data));
  };

  useEffect(() => {
    fetchSubjects();
    fetchLeaveRequests();
  }, []);

  const startSession = async () => {
    if (!selectedSubject) return;
    const res = await api.post(`/api/faculty/sessions/start?subject_id=${selectedSubject}`);
    setSession(res.data);
    fetchRoster(res.data.session_id);
  };

  const fetchRoster = (sessionId) => {
    api.get(`/api/faculty/sessions/${sessionId}/roster`).then((res) => setRoster(res.data));
  };

  // 15-second Rotating QR Token & Live Roster Poll
  useEffect(() => {
    if (!session) return;

    const refreshToken = async () => {
      const res = await api.get(`/api/faculty/sessions/${session.session_id}/qr-token`);
      setQrPayload(JSON.stringify(res.data));
      setCountdown(15);
      fetchRoster(session.session_id);
    };

    refreshToken();
    const tokenInterval = setInterval(refreshToken, 15000);
    const timerInterval = setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 15));
    }, 1000);

    return () => {
      clearInterval(tokenInterval);
      clearInterval(timerInterval);
    };
  }, [session]);

  const markManualStatus = async (studentId, status) => {
    await api.post(`/api/faculty/sessions/${session.session_id}/manual-mark`, {
      student_id: studentId,
      status,
    });
    fetchRoster(session.session_id);
  };

  const handleDecision = async (requestId, action) => {
    await api.put(`/api/leave/${requestId}/decision?action=${action}`);
    fetchLeaveRequests();
  };

  const pendingCount = leaveRequests.filter((r) => r.status === "Pending").length;

  return (
    <>
      <Navbar />
      <div className="container">
        {/* Tab Switcher */}
        <div style={{ display: "flex", gap: "0.75rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
          <button
            className={`btn ${activeTab === "session" ? "btn-primary" : ""}`}
            style={{
              background: activeTab === "session" ? "#2563eb" : "#e2e8f0",
              color: activeTab === "session" ? "#fff" : "#0f172a",
            }}
            onClick={() => setActiveTab("session")}
          >
            Live QR Attendance Session
          </button>
          <button
            className={`btn ${activeTab === "approvals" ? "btn-primary" : ""}`}
            style={{
              background: activeTab === "approvals" ? "#2563eb" : "#e2e8f0",
              color: activeTab === "approvals" ? "#fff" : "#0f172a",
            }}
            onClick={() => {
              setActiveTab("approvals");
              fetchLeaveRequests();
            }}
          >
            OD & Leave Requests {pendingCount > 0 ? `(${pendingCount} Pending)` : ""}
          </button>
        </div>

        {/* TAB 1: LIVE QR SESSION */}
        {activeTab === "session" && (
          <>
            <div className="card">
              <h2>Start Classroom Attendance Session</h2>
              <div
                style={{
                  display: "flex",
                  gap: "1rem",
                  alignItems: "center",
                  flexWrap: "wrap",
                  marginTop: "1rem",
                }}
              >
                <select
                  style={{ maxWidth: "360px", marginBottom: 0 }}
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.subject_code} - {s.subject_name}
                    </option>
                  ))}
                </select>
                <button className="btn btn-primary" onClick={startSession}>
                  Generate Live QR Code
                </button>
              </div>
            </div>

            {session && (
              <div
                className="faculty-grid"
                style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: "1.5rem" }}
              >
                <div className="card" style={{ textAlign: "center" }}>
                  <h3>Rotating Anti-Proxy QR</h3>
                  <p style={{ color: "#64748b", margin: "0.5rem 0 1rem" }}>
                    Refreshes in <strong style={{ color: "#dc2626" }}>{countdown}s</strong>
                  </p>
                  {qrPayload && <QRCodeSVG value={qrPayload} size={230} />}
                </div>

                <div className="card">
                  <h3>Live Class Roster ({roster.length} Students)</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Reg No</th>
                        <th>Name</th>
                        <th>Status</th>
                        <th>Manual Override</th>
                      </tr>
                    </thead>
                    <tbody>
                      {roster.map((st) => (
                        <tr key={st.student_id}>
                          <td>{st.register_no}</td>
                          <td>{st.full_name}</td>
                          <td>
                            <span
                              className={
                                st.status === "Present" || st.status === "OD"
                                  ? "badge-safe"
                                  : "badge-shortage"
                              }
                            >
                              {st.status}
                            </span>
                          </td>
                          <td style={{ display: "flex", gap: "0.4rem" }}>
                            <button
                              className="btn btn-success"
                              style={{ padding: "0.3rem 0.6rem", fontSize: "0.8rem" }}
                              onClick={() => markManualStatus(st.student_id, "Present")}
                            >
                              P
                            </button>
                            <button
                              className="btn btn-primary"
                              style={{ padding: "0.3rem 0.6rem", fontSize: "0.8rem" }}
                              onClick={() => markManualStatus(st.student_id, "OD")}
                            >
                              OD
                            </button>
                            <button
                              className="btn btn-danger"
                              style={{ padding: "0.3rem 0.6rem", fontSize: "0.8rem" }}
                              onClick={() => markManualStatus(st.student_id, "Absent")}
                            >
                              A
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: OD & LEAVE APPROVALS */}
        {activeTab === "approvals" && (
          <div className="card">
            <h2>Student On-Duty (OD) & Medical Leave Requests</h2>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Student</th>
                  <th>Subject</th>
                  <th>Type & Reason</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {leaveRequests.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: "center", color: "#64748b" }}>
                      No OD or Leave requests received yet.
                    </td>
                  </tr>
                ) : (
                  leaveRequests.map((req) => (
                    <tr key={req.id}>
                      <td>{req.leave_date}</td>
                      <td>
                        <strong>{req.register_no}</strong>
                        <div style={{ fontSize: "0.85rem" }}>{req.student_name}</div>
                      </td>
                      <td>
                        <strong>{req.subject_code}</strong> - {req.subject_name}
                      </td>
                      <td>
                        <strong>{req.request_type}</strong>
                        <div style={{ fontSize: "0.85rem", color: "#64748b" }}>{req.reason}</div>
                      </td>
                      <td>
                        <span
                          className={
                            req.status === "Approved"
                              ? "badge-safe"
                              : req.status === "Rejected"
                              ? "badge-shortage"
                              : ""
                          }
                        >
                          {req.status}
                        </span>
                      </td>
                      <td style={{ display: "flex", gap: "0.5rem" }}>
                        <button
                          className="btn btn-success"
                          style={{ padding: "0.35rem 0.7rem", fontSize: "0.8rem" }}
                          onClick={() => handleDecision(req.id, "Approved")}
                        >
                          Approve
                        </button>
                        <button
                          className="btn btn-danger"
                          style={{ padding: "0.35rem 0.7rem", fontSize: "0.8rem" }}
                          onClick={() => handleDecision(req.id, "Rejected")}
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}