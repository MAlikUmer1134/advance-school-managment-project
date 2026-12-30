import { BookOpen, Eye, EyeOff, ArrowRight, CalendarDays } from "lucide-react";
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
      setError(error instanceof TypeError || error instanceof SyntaxError ? "Cannot reach the school server. Check your connection and try again." : error.message);
    } finally {
      setLoading(false);
    }
  };


  return <main className="lv-login">
    <div className="lv-identity">{window.schoolSite?.logo?<img width="36" height="36" alt="" src={window.schoolSite.logo}/>:<BookOpen size={24}/>}{window.schoolSite?.name||"Learnova"}</div>
    <section>
      <h1>Sign in</h1>
      <p>Use your school email and password.</p>
      <form onSubmit={handleSubmit}>
        <label htmlFor="email">Email address</label>
        <input id="email" type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@school.edu"/>
        <label htmlFor="password">Password</label>
        <div>
          <input id="password" type={showPassword?"text":"password"} autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/>
          <button type="button" onClick={()=>setShowPassword(!showPassword)} aria-label={showPassword?"Hide password":"Show password"}>{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button>
        </div>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={loading}>{loading?"Signing in…":"Sign in"}<ArrowRight size={18}/></button>
      </form>
      <small>Need access? Contact your school administrator.</small>
    </section>
    <Link to="/events"><CalendarDays size={17}/> School events & gallery</Link>
  </main>;
}

