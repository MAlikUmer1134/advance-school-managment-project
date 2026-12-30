import { useEffect, useState } from "react";
import "./AccountSettings.css";

export default function AccountSettings({ role = "user" }) {
  const [profile, setProfile] = useState({ name: "", email: "" });
  const [password, setPassword] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const toast = (message, type = "info") => {
    if (typeof window.__appToast === "function") window.__appToast(message, type);
    else window.alert(message);
  };

  useEffect(() => {
    let mounted = true;
    fetch("/api/profile/me")
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to load account profile.");
        if (mounted) setProfile({ name: data.name || "", email: data.email || "" });
      })
      .catch(error => toast(error.message, "error"))
      .finally(() => mounted && setLoading(false));
    return () => { mounted = false; };
  }, []);

  const saveProfile = async event => {
    event.preventDefault(); setSavingProfile(true);
    try {
      const response = await fetch("/api/profile/me", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Profile update failed.");
      setProfile({ name: data.user.name, email: data.user.email });
      const saved = JSON.parse(sessionStorage.getItem("user") || localStorage.getItem("user") || "{}");
      const updated = { ...saved, name: data.user.name, email: data.user.email, role: data.user.role };
      if (sessionStorage.getItem("user") !== null) sessionStorage.setItem("user", JSON.stringify(updated));
      else localStorage.setItem("user", JSON.stringify(updated));
      toast("Your profile has been updated successfully.", "success");
    } catch (error) { toast(error.message, "error"); }
    finally { setSavingProfile(false); }
  };

  const changePassword = async event => {
    event.preventDefault();
    if (password.newPassword.length < 8) return toast("Password must contain at least 8 characters.", "error");
    if (password.newPassword !== password.confirmPassword) return toast("New password and confirmation do not match.", "error");
    setSavingPassword(true);
    try {
      const response = await fetch("/api/profile/change-password", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(password) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Password change failed.");
      setPassword({ currentPassword: "", newPassword: "", confirmPassword: "" });
      toast("Password changed successfully. Please sign in again.", "success");
    } catch (error) { toast(error.message, "error"); }
    finally { setSavingPassword(false); }
  };

  if (loading) return <section className="account-settings"><p>Loading your account settings…</p></section>;
  return <section className="account-settings">
    <div className="account-settings-heading"><div><span className="account-kicker">ACCOUNT &amp; SECURITY</span><h2>My Account</h2><p>Update your login details and keep your account secure.</p></div><div className="account-role">{String(role).toUpperCase()} ACCOUNT</div></div>
    <div className="account-settings-grid">
      <form className="account-card" onSubmit={saveProfile}>
        <div className="account-card-icon">👤</div><h3>Personal Information</h3><p>These details are used for your account and sign in.</p>
        <label>Full name<input value={profile.name} onChange={e => setProfile({ ...profile, name: e.target.value })} required maxLength={100} placeholder="Enter your full name" /></label>
        <label>Email address<input type="email" value={profile.email} onChange={e => setProfile({ ...profile, email: e.target.value })} required placeholder="you@example.com" /></label>
        <button className="account-primary" disabled={savingProfile}>{savingProfile ? "Saving…" : "Save Profile Changes"}</button>
      </form>
      <form className="account-card" onSubmit={changePassword}>
        <div className="account-card-icon">🔒</div><h3>Change Password</h3><p>Choose a password that only you know. Minimum 8 characters.</p>
        <label>Current password<input type="password" autoComplete="current-password" value={password.currentPassword} onChange={e => setPassword({ ...password, currentPassword: e.target.value })} required placeholder="Enter current password" /></label>
        <label>New password<input type="password" autoComplete="new-password" minLength={8} value={password.newPassword} onChange={e => setPassword({ ...password, newPassword: e.target.value })} required placeholder="At least 8 characters" /></label>
        <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} value={password.confirmPassword} onChange={e => setPassword({ ...password, confirmPassword: e.target.value })} required placeholder="Re-enter new password" /></label>
        <button className="account-primary" disabled={savingPassword}>{savingPassword ? "Updating…" : "Update Password"}</button>
      </form>
    </div>
    <div className="account-security-note"><span>🛡️</span><p><strong>Your account is protected.</strong> You must enter your current password before changing it. Your new password is securely encrypted before it is saved.</p></div>
  </section>;
}
