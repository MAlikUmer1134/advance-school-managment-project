import { useState } from "react";
import { Link } from "react-router-dom";
import "./Login.css";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    try {
      setLoading(true);

      // Send login request to backend
      const response = await fetch(
        "/api/auth/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            email: email.trim(),
            password: password
          })
        }
      );

      const data = await response.json();

      // Check login response
      if (!response.ok) {
        throw new Error(data.message || "Login failed");
      }

      // Save token and user information
      sessionStorage.setItem("token", data.token);
      sessionStorage.setItem("user", JSON.stringify(data.user));

      window.__appToast("Login successful! Welcome " + data.user.name);

      // Redirect according to user role
      if (data.user.role === "admin") {
        window.location.href = "/admin-dashboard";
      } 
      else if (data.user.role === "teacher") {
        window.location.href = "/teacher-dashboard";
      } 
      else if (data.user.role === "student") {
        window.location.href = "/student-dashboard";
      }
      else if (data.user.role === "parent") {
        window.location.href = "/parent-dashboard";
      } 
      else {
        setError("Invalid user role.");
      }

    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <section className="login-banner">
        <div className="brand">
          <div className="brand-icon">🎓</div>
          <div>
            <h2>School Management System</h2>
            <p>Learn · Grow · Succeed</p>
          </div>
        </div>

        <div className="banner-content">
          <span className="welcome-tag">WELCOME TO YOUR SCHOOL</span>

          <h1>
            Better Management
            <br />
            for a Brighter Future
          </h1>

          <p className="banner-description">
            A smart and simple way to manage students,
            teachers, classes, attendance and more — all
            in one place.
          </p>

          <div className="feature-list">
            <p><span>👥</span> Manage Students & Teachers</p>
            <p><span>📅</span> Track Attendance</p>
            <p><span>📄</span> Manage Results</p>
            <p><span>📊</span> Generate Reports</p>
          </div>
        </div>

        <p className="banner-footer">
          Empowering education through technology.
        </p>
      </section>

      <section className="login-main">
        <div className="login-card">
          <div className="card-logo">🎓</div>

          <h2>School Management System</h2>
          <p className="subtitle">Login to your account</p>

          <form onSubmit={handleSubmit}>
            <label htmlFor="email">Email</label>

            <input
              id="email"
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              required
            />

            <label htmlFor="password">Password</label>

            <div className="password-wrapper">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />

              <button
                type="button"
                className="toggle-password"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>

            {error && (
              <p style={{ color: "red", marginTop: "12px" }}>
                {error}
              </p>
            )}

            <button
              type="submit"
              className="login-button"
              disabled={loading}
            >
              {loading ? "Logging in..." : "Login"}
              <span>→</span>
            </button>
          </form>

          <div className="divider">
            <span>OR</span>
          </div>

          <p className="contact-text">
            Want to check your class schedule? <Link to="/timetable">View Timetable</Link>
          </p>

          <p className="contact-text">
            Parents: <Link to="/events">Explore School Events & Photo Gallery</Link>
          </p>

          <p className="contact-text">
            Don't have an account?
            <a href="mailto:admin@school.com">
              {" "}Contact administrator
            </a>
          </p>

          <div className="security-note">
            <span>🛡️</span>
            Secure Login <span className="separator">|</span>
            Role Based Access
          </div>
        </div>
      </section>
    </div>
  );
}
