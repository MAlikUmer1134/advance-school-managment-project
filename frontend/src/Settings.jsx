
import React, { useEffect, useState } from "react";
import "./Settings.css";

const API_URL = "/api";

export default function Settings() {
  const [activeTab, setActiveTab] = useState("school");

  const [school, setSchool] = useState({
    schoolName: "",
    address: "",
    phone: "",
    email: ""
  });

  const [schoolId, setSchoolId] = useState(null);

  const [profile, setProfile] = useState({
    name: "",
    email: ""
  });

  const [password, setPassword] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: ""
  });

  const [notifications, setNotifications] = useState({
    attendance: true,
    fees: true,
    exams: true
  });

  // Load School Information
  useEffect(() => {
    const fetchSchool = async () => {
      try {
        const response = await fetch(`${API_URL}/school`);
        const data = await response.json();

        if (data && data._id) {
          setSchoolId(data._id);

          setSchool({
            schoolName: data.schoolName || "",
            address: data.address || "",
            phone: data.phone || "",
            email: data.email || ""
          });
        }
      } catch (error) {
        console.error("School information load nahi hui:", error);
      }
    };

    fetchSchool();
  }, []);

  // Load Admin Profile from Backend
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = sessionStorage.getItem("token");

        if (!token) {
          window.__appToast("Please login again.");
          return;
        }

        const response = await fetch(`${API_URL}/profile/me`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`
          }
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Profile load failed");
        }

        setProfile({
          name: data.name || "",
          email: data.email || ""
        });

      } catch (error) {
        console.error("Profile loading error:", error);
        window.__appToast(error.message);
      }
    };

    fetchProfile();
  }, []);

  // Save or Update School Information
  const handleSchoolSubmit = async (e) => {
    e.preventDefault();

    try {
      const response = await fetch(`${API_URL}/school`, {
        method: schoolId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(school)
      });

      const data = await response.json();

      if (!response.ok) {
        window.__appToast(data.message || "School information save nahi hui");
        return;
      }

      setSchoolId(data.school?._id || schoolId);
      window.__appToast("School information successfully saved!");

    } catch (error) {
      console.error(error);
      window.__appToast("Backend se connection nahi ho saka");
    }
  };

  const handleSchoolChange = (e) => {
    setSchool({
      ...school,
      [e.target.name]: e.target.value
    });
  };

  // Profile Input Change
  const handleProfileChange = (e) => {
    setProfile({
      ...profile,
      [e.target.name]: e.target.value
    });
  };

  // Update Admin Profile
  const handleProfileSubmit = async (e) => {
    e.preventDefault();

    try {
      const token = sessionStorage.getItem("token");

      if (!token) {
        window.__appToast("Please login again.");
        return;
      }

      const response = await fetch(`${API_URL}/profile/me`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: profile.name,
          email: profile.email
        })
      });

      const data = await response.json();

      if (!response.ok) {
        window.__appToast(data.message || "Profile update failed");
        return;
      }

      // Update profile on screen
      setProfile({
        name: data.user.name,
        email: data.user.email
      });

      // Update saved login user information
      const savedUser = JSON.parse(
        sessionStorage.getItem("user") || "{}"
      );

      const updatedUser = {
        ...savedUser,
        name: data.user.name,
        email: data.user.email
      };

      sessionStorage.setItem(
        "user",
        JSON.stringify(updatedUser)
      );

      window.__appToast("Admin profile successfully updated!");

    } catch (error) {
      console.error("Profile update error:", error);
      window.__appToast("Backend se connection nahi ho saka");
    }
  };

  const handlePasswordChange = (e) => {
    setPassword({
      ...password,
      [e.target.name]: e.target.value
    });
  };


  const handlePasswordSubmit = async (e) => {
    e.preventDefault();

    try {
      const token = sessionStorage.getItem("token");

      if (!token) {
        window.__appToast("Please login again.");
        return;
      }

      if (password.newPassword !== password.confirmPassword) {
        window.__appToast("New password and confirm password do not match!");
        return;
      }

      const response = await fetch(
        "/api/profile/change-password",
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            currentPassword: password.oldPassword,
            newPassword: password.newPassword,
            confirmPassword: password.confirmPassword
          })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        window.__appToast(data.message || "Password change failed");
        return;
      }

      window.__appToast("Password changed successfully!");

      // Clear all password fields
      setPassword({
        oldPassword: "",
        newPassword: "",
        confirmPassword: ""
      });

    } catch (error) {
      console.error("Password change error:", error);
      window.__appToast("Backend connection failed.");
    }
  };


  const handleBackup = () => {
    window.__appToast("Database backup functionality will be connected with backend.");
  };

  return (
    <div className="settings-page">
      <div className="settings-header">
        <h2>Settings</h2>
        <p>Manage your school system preferences</p>
      </div>

      <div className="settings-layout">

        <div className="settings-sidebar">
          <button
            className={activeTab === "school" ? "selected" : ""}
            onClick={() => setActiveTab("school")}
          >
            🏫 School Information
          </button>

          <button
            className={activeTab === "profile" ? "selected" : ""}
            onClick={() => setActiveTab("profile")}
          >
            👤 Profile Settings
          </button>

          <button
            className={activeTab === "password" ? "selected" : ""}
            onClick={() => setActiveTab("password")}
          >
            🔒 Change Password
          </button>

          <button
            className={activeTab === "notifications" ? "selected" : ""}
            onClick={() => setActiveTab("notifications")}
          >
            🔔 Notifications
          </button>

          <button
            className={activeTab === "backup" ? "selected" : ""}
            onClick={() => setActiveTab("backup")}
          >
            💾 Database Backup
          </button>
        </div>

        <div className="settings-content">

          {/* School Information */}
          {activeTab === "school" && (
            <div>
              <h3>School Information</h3>
              <p>Update your school details.</p>

              <form onSubmit={handleSchoolSubmit}>
                <label>School Name</label>
                <input
                  name="schoolName"
                  value={school.schoolName}
                  onChange={handleSchoolChange}
                  placeholder="Enter school name"
                  required
                />

                <label>School Address</label>
                <input
                  name="address"
                  value={school.address}
                  onChange={handleSchoolChange}
                  placeholder="Enter school address"
                />

                <label>Phone Number</label>
                <input
                  name="phone"
                  value={school.phone}
                  onChange={handleSchoolChange}
                  placeholder="Enter phone number"
                />

                <label>Email Address</label>
                <input
                  type="email"
                  name="email"
                  value={school.email}
                  onChange={handleSchoolChange}
                  placeholder="Enter school email"
                />

                <button type="submit" className="settings-save">
                  Save School Information
                </button>
              </form>
            </div>
          )}

          {/* Profile Settings */}
          {activeTab === "profile" && (
            <div>
              <h3>Profile Settings</h3>
              <p>Update administrator profile details.</p>

              <form onSubmit={handleProfileSubmit}>
                <label>Admin Name</label>
                <input
                  name="name"
                  value={profile.name}
                  onChange={handleProfileChange}
                  placeholder="Enter admin name"
                  required
                />

                <label>Email Address</label>
                <input
                  type="email"
                  name="email"
                  value={profile.email}
                  onChange={handleProfileChange}
                  placeholder="Enter admin email"
                  required
                />

                <button type="submit" className="settings-save">
                  Update Profile
                </button>
              </form>
            </div>
          )}

          {/* Change Password */}
          {activeTab === "password" && (
            <div>
              <h3>Change Password</h3>
              <p>Update your administrator password.</p>

              <form onSubmit={handlePasswordSubmit}>
                <label>Current Password</label>
                <input
                  type="password"
                  name="oldPassword"
                  value={password.oldPassword}
                  onChange={handlePasswordChange}
                  required
                />

                <label>New Password</label>
                <input
                  type="password"
                  name="newPassword"
                  value={password.newPassword}
                  onChange={handlePasswordChange}
                  required
                />

                <label>Confirm New Password</label>
                <input
                  type="password"
                  name="confirmPassword"
                  value={password.confirmPassword}
                  onChange={handlePasswordChange}
                  required
                />

                <button type="submit" className="settings-save">
                  Change Password
                </button>
              </form>
            </div>
          )}

          {/* Notifications */}
          {activeTab === "notifications" && (
            <div>
              <h3>Notification Settings</h3>
              <p>Choose which alerts you want to receive.</p>

              {[
                ["attendance", "Attendance Notifications"],
                ["fees", "Fee Payment Notifications"],
                ["exams", "Exam & Result Notifications"]
              ].map(([key, title]) => (
                <div className="notification-setting" key={key}>
                  <span>{title}</span>

                  <input
                    type="checkbox"
                    checked={notifications[key]}
                    onChange={(e) =>
                      setNotifications({
                        ...notifications,
                        [key]: e.target.checked
                      })
                    }
                  />
                </div>
              ))}

              <button
                className="settings-save"
                onClick={() =>
                  window.__appToast("Notification preferences backend connection will be added next.")
                }
              >
                Save Preferences
              </button>
            </div>
          )}

          {/* Database Backup */}
          {activeTab === "backup" && (
            <div>
              <h3>Database Backup</h3>
              <p>Manage your school database backup.</p>

              <div className="backup-info">
                <h4>Database Protection</h4>
                <p>
                  Create a backup of your students, teachers, classes,
                  attendance, fees and examination records.
                </p>
              </div>

              <button
                className="settings-save"
                onClick={handleBackup}
              >
                Create Database Backup
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
