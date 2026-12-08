import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

export default function Navbar() {
  const { user, logoutUser } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logoutUser();
    navigate("/");
  };

  return (
    <nav className="navbar">
      <div>
        <strong>Smart Campus Attendance</strong>
        {user && (
          <span style={{ marginLeft: "12px", fontSize: "0.85rem", color: "#94a3b8" }}>
            | {user.department} ({user.role.toUpperCase()})
          </span>
        )}
      </div>
      {user && (
        <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
          <span>{user.full_name}</span>
          <button className="btn btn-danger" onClick={handleLogout}>
            Logout
          </button>
        </div>
      )}
    </nav>
  );
}