import { useEffect, useState, useRef } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import api from "../api/axios";
import Navbar from "../components/Navbar";

export default function StudentDashboard() {
  const [activeTab, setActiveTab] = useState("attendance");
  const [summary, setSummary] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState(null);
  const scannerRef = useRef(null);

  // Leave / OD State
  const [leaveForm, setLeaveForm] = useState({
    subject_id: "",
    request_type: "OD",
    leave_date: new Date().toISOString().split("T")[0],
    reason: "",
  });
  const [myRequests, setMyRequests] = useState([]);
  const [leaveMsg, setLeaveMsg] = useState(null);

  const fetchSummary = () => {
    api.get("/api/student/summary").then((res) => {
      setSummary(res.data);
      if (res.data.length > 0 && !leaveForm.subject_id) {
        setLeaveForm((prev) => ({ ...prev, subject_id: res.data[0].subject_id || "" }));
      }
    });
  };

  const fetchMyRequests = () => {
    api.get("/api/leave/my-requests").then((res) => setMyRequests(res.data));
  };

  useEffect(() => {
    fetchSummary();
    fetchMyRequests();
  }, []);

  useEffect(() => {
    if (!scanning) return;

    const scanner = new Html5QrcodeScanner(
      "qr-reader",
      { fps: 10, qrbox: { width: 250, height: 250 } },
      false
    );

    scanner.render(
      async (decodedText) => {
        scanner.clear();
        setScanning(false);
        try {
          const payload = JSON.parse(decodedText);
          const res = await api.post("/api/student/scan-qr", payload);
          setScanMsg({ type: "success", text: res.data.message || "Attendance Marked!" });
          fetchSummary();
        } catch (err) {
          setScanMsg({
            type: "error",
            text: err.response?.data?.detail || "Invalid or Expired QR Code!",
          });
        }
      },
      () => {}
    );

    scannerRef.current = scanner;
    return () => {
      scanner.clear().catch(() => {});
    };
  }, [scanning]);

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    setLeaveMsg(null);
    try {
      const res = await api.post("/api/leave/apply", {
        ...leaveForm,
        subject_id: Number(leaveForm.subject_id),
      });
      setLeaveMsg({ type: "success", text: res.data.message });
      setLeaveForm((prev) => ({ ...prev, reason: "" }));
      fetchMyRequests();
    } catch (err) {
      setLeaveMsg({
        type: "error",
        text: err.response?.data?.detail || "Failed to submit request.",
      });
    }
  };

  return (
    <>
      <Navbar />
      <div className="container">
        {/* Tab Switcher */}
        <div style={{ display: "flex", gap: "0.75rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
          <button
            className={`btn ${activeTab === "attendance" ? "btn-primary" : ""}`}
            style={{
              background: activeTab === "attendance" ? "#2563eb" : "#e2e8f0",
              color: activeTab === "attendance" ? "#fff" : "#0f172a",
            }}
            onClick={() => setActiveTab("attendance")}
          >
            QR Scanner & 75% Predictor
          </button>
          <button
            className={`btn ${activeTab === "leave" ? "btn-primary" : ""}`}
            style={{
              background: activeTab === "leave" ? "#2563eb" : "#e2e8f0",
              color: activeTab === "leave" ? "#fff" : "#0f172a",
            }}
            onClick={() => {
              setActiveTab("leave");
              fetchMyRequests();
            }}
          >
            Apply OD / Medical Leave
          </button>
        </div>

        {/* TAB 1: QR SCANNER & ATTENDANCE SUMMARY */}
        {activeTab === "attendance" && (
          <>
            <div className="card" style={{ textAlign: "center" }}>
              <h2>Mark Classroom Attendance</h2>
              <p style={{ color: "#64748b", margin: "0.5rem 0 1rem" }}>
                Scan the faculty's 15-second rotating QR code before it refreshes.
              </p>

              {!scanning ? (
                <button className="btn btn-primary" onClick={() => { setScanMsg(null); setScanning(true); }}>
                  Scan Class QR
                </button>
              ) : (
                <button className="btn btn-danger" onClick={() => setScanning(false)}>
                  Cancel Scan
                </button>
              )}

              {scanning && (
                <div id="qr-reader" style={{ maxWidth: "350px", margin: "1.25rem auto 0" }} />
              )}

              {scanMsg && (
                <div
                  style={{
                    marginTop: "1rem",
                    padding: "0.85rem",
                    borderRadius: "8px",
                    fontWeight: 600,
                    background: scanMsg.type === "success" ? "#dcfce7" : "#fee2e2",
                    color: scanMsg.type === "success" ? "#166534" : "#991b1b",
                  }}
                >
                  {scanMsg.text}
                </div>
              )}
            </div>

            <div className="card">
              <h3>Subject-Wise Attendance & 75% Eligibility Predictor</h3>
              <table>
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Attended / Total</th>
                    <th>Percentage</th>
                    <th>75% Target Status</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.map((item, idx) => (
                    <tr key={idx}>
                      <td>
                        <strong>{item.subject_code}</strong> - {item.subject_name}
                      </td>
                      <td>
                        {item.attended} / {item.total_classes}
                      </td>
                      <td>
                        <strong>{item.percentage}%</strong>
                      </td>
                      <td>
                        <span className={item.percentage >= 75 ? "badge-safe" : "badge-shortage"}>
                          {item.prediction_message ||
                            (item.percentage >= 75 ? "Safe (≥75%)" : "Shortage (<75%)")}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* TAB 2: APPLY OD / MEDICAL LEAVE */}
        {activeTab === "leave" && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: "1.5rem",
              alignItems: "start",
            }}
          >
            <div className="card">
              <h2>Apply for On-Duty (OD) / Leave</h2>
              {leaveMsg && (
                <div
                  style={{
                    marginTop: "0.75rem",
                    padding: "0.75rem",
                    borderRadius: "8px",
                    fontWeight: 600,
                    background: leaveMsg.type === "success" ? "#dcfce7" : "#fee2e2",
                    color: leaveMsg.type === "success" ? "#166534" : "#991b1b",
                  }}
                >
                  {leaveMsg.text}
                </div>
              )}

              <form onSubmit={handleApplyLeave} style={{ marginTop: "1rem" }}>
                <label>Subject</label>
                <select
                  value={leaveForm.subject_id}
                  onChange={(e) => setLeaveForm({ ...leaveForm, subject_id: e.target.value })}
                  required
                >
                  <option value="">-- Select Subject --</option>
                  {summary.map((s, i) => (
                    <option key={i} value={s.subject_id}>
                      {s.subject_code} - {s.subject_name}
                    </option>
                  ))}
                </select>

                <label>Request Type</label>
                <select
                  value={leaveForm.request_type}
                  onChange={(e) => setLeaveForm({ ...leaveForm, request_type: e.target.value })}
                >
                  <option value="OD">On-Duty (Hackathon / Symposium / Sports)</option>
                  <option value="Medical Leave">Medical Leave</option>
                </select>

                <label>Date</label>
                <input
                  type="date"
                  value={leaveForm.leave_date}
                  onChange={(e) => setLeaveForm({ ...leaveForm, leave_date: e.target.value })}
                  required
                />

                <label>Reason / Event Details</label>
                <input
                  placeholder="e.g., Participating in DEFCON / Hackathon"
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                  required
                />

                <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
                  Submit Request
                </button>
              </form>
            </div>

            <div className="card">
              <h3>My OD & Leave Requests</h3>
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Subject</th>
                    <th>Type</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {myRequests.length === 0 ? (
                    <tr>
                      <td colSpan="4" style={{ textAlign: "center", color: "#64748b" }}>
                        No requests submitted yet.
                      </td>
                    </tr>
                  ) : (
                    myRequests.map((r) => (
                      <tr key={r.id}>
                        <td>{r.leave_date}</td>
                        <td>
                          <strong>{r.subject_code}</strong>
                          <div style={{ fontSize: "0.8rem", color: "#64748b" }}>{r.reason}</div>
                        </td>
                        <td>{r.request_type}</td>
                        <td>
                          <span
                            className={
                              r.status === "Approved"
                                ? "badge-safe"
                                : r.status === "Rejected"
                                ? "badge-shortage"
                                : ""
                            }
                            style={
                              r.status === "Pending"
                                ? {
                                    background: "#fef3c7",
                                    color: "#92400e",
                                    padding: "0.25rem 0.65rem",
                                    borderRadius: "999px",
                                    fontSize: "0.8rem",
                                    fontWeight: 600,
                                  }
                                : {}
                            }
                          >
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}