import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import ThemeToggle from "./ThemeToggle";
import "./SignUpPage.css";

function SignupPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const timeoutRef = useRef(null);

  useEffect(() => () => timeoutRef.current && clearTimeout(timeoutRef.current), []);

  const validate = () => {
    if (!username.trim()) { setError("Username is required"); return false; }
    if (password.length < 6) { setError("Password must be at least 6 characters"); return false; }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(""); setMessage("");
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await fetch("http://127.0.0.1:5000/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      let data = {};
      try { data = await res.json(); } catch { data = {}; }

      if (!res.ok) throw new Error(data.message || `Signup failed (${res.status})`);

      if (data.token) localStorage.setItem("token", data.token);
      localStorage.setItem("username", username.trim());
      localStorage.setItem("allowSetup", "1");

      setMessage("Signup successful — redirecting...");
      timeoutRef.current = setTimeout(() => navigate("/PersonalInfoSetupPage", { replace: true }), 1500);
    } catch (err) {
      setError(err.message || "Signup error");
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-container">
      {/* Theme toggle is fixed by CSS; no inline positioning needed */}
      <ThemeToggle />

      <form onSubmit={handleSubmit} className="auth-form" noValidate>
        <h2>Sign Up</h2>

        {error && <p className="auth-error">{error}</p>}
        {message && <p className="auth-success">{message}</p>}

        <div className="form-group">
          <label htmlFor="username">Username</label>
          <input id="username" type="text" placeholder="Enter your username"
            value={username} onChange={(e)=>setUsername(e.target.value)} disabled={loading} required />
        </div>

        <div className="form-group">
          <label htmlFor="password">Password (min 6 chars)</label>
          <input id="password" type="password" placeholder="Enter a strong password"
            value={password} onChange={(e)=>setPassword(e.target.value)} disabled={loading} required />
        </div>

        <button type="submit" disabled={loading}>
          {loading ? "Signing up…" : "Sign Up"}
        </button>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Login</Link>
        </p>
      </form>
    </div>
  );
}

export default SignupPage;