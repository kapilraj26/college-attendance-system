import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const [idInput, setIdInput] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const { loginUser } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const res = await api.post("/api/auth/login", {
        register_or_staff_id: idInput,
        password,
      });
      loginUser(res.data.access_token, res.data.user);

      const role = res.data.user.role;
      if (role === "admin") navigate("/admin");
      else if (role === "faculty") navigate("/faculty");
      else navigate("/student");
    } catch (err) {
      setError(err.response?.data?.detail || "Login failed. Check credentials.");
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div className="card" style={{ width: "100%", maxWidth: "420px" }}>
        <h2 style={{ marginBottom: "0.5rem" }}>College Attendance Portal</h2>
        <p style={{ color: "#64748b", marginBottom: "1.5rem", fontSize: "0.9rem" }}>
          Sign in with your Register No or Staff ID
        </p>

        {error && (
          <div style={{ background: "#fee2e2", color: "#991b1b", padding: "0.75rem", borderRadius: "8px", marginBottom: "1rem" }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label>Register No / Staff ID</label>
          <input
            type="text"
            placeholder="e.g., 811523104001 or FAC101"
            value={idInput}
            onChange={(e) => setIdInput(e.target.value)}
            required
          />

          <label>Password</label>
          <input
            type="password"
            placeholder="Enter password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
            Login
          </button>
        </form>

        <div style={{ marginTop: "1.25rem", fontSize: "0.8rem", color: "#64748b", background: "#f8fafc", padding: "0.75rem", borderRadius: "8px" }}>
          <strong>Demo Logins:</strong><br />
          Admin: <code>ADMIN01</code> / <code>admin123</code><br />
          Faculty: <code>FAC101</code> / <code>faculty123</code><br />
          Student: <code>811523104001</code> / <code>student123</code>
        </div>
      </div>
    </div>
  );
}