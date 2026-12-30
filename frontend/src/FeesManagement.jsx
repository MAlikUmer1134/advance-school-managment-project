import {printSection} from "./printSection";

import React, { useCallback, useEffect, useState } from "react";
import "./FeesManagement.css";

const API = "/api";

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const readDueDay = () => Number(localStorage.getItem("schoolFeeDueDay") || 10);

function FeesManagement() {
  const [students, setStudents] = useState([]);
  const [fees, setFees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const currentDate = new Date();
  const [monthFilter, setMonthFilter] = useState(monthNames[currentDate.getMonth()]);
  const [yearFilter, setYearFilter] = useState(currentDate.getFullYear());
  const [statusFilter, setStatusFilter] = useState("All");
  const [dueDay, setDueDay] = useState(readDueDay);
  const [school, setSchool] = useState({
    schoolName: "",
    address: "",
    phone: "",
    email: ""
  });

  const [selectedReceipt, setSelectedReceipt] = useState(null);

  const [form, setForm] = useState({
    studentId: "",
    month: monthNames[currentDate.getMonth()],
    year: currentDate.getFullYear(),
    totalFee: "",
    paidAmount: "",
    paymentMethod: "Cash"
  });

  // Load students, generate missing monthly invoices, then load fee records.
  const fetchData = useCallback(async () => {
    // Only generate invoices on load or explicit refresh, never on field edits.
    const currentDate = new Date();
    const dueDay = readDueDay();
    try {
      setLoading(true);
      const token = sessionStorage.getItem("token") || localStorage.getItem("token");
      const authHeaders = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
      const [studentRes, schoolRes] = await Promise.all([
        fetch(`${API}/students`),
        fetch(`${API}/school`)
      ]);
      if (!studentRes.ok) throw new Error("Failed to load students");
      const [studentData, schoolData] = await Promise.all([
        studentRes.json(),
        schoolRes.ok ? schoolRes.json() : Promise.resolve({})
      ]);
      const studentList = Array.isArray(studentData) ? studentData : studentData.students || studentData.data || [];
      setStudents(studentList);

      // Existing students must have Monthly Fee configured in Student Management.
      try {
        await fetch(`${API}/fees/generate-month`, {
          method: "POST", headers: authHeaders,
          body: JSON.stringify({ month: monthNames[currentDate.getMonth()], year: currentDate.getFullYear(), dueDay })
        });
        await fetch(`${API}/fees/send-reminders`, {
          method: "POST", headers: authHeaders, body: JSON.stringify({ dueDay })
        });
      } catch (generationError) {
        console.warn("Monthly fee automation could not run:", generationError);
      }

      const feeRes = await fetch(`${API}/fees`);
      if (!feeRes.ok) throw new Error("Failed to load fee records");
      const feeData = await feeRes.json();
      setFees(Array.isArray(feeData) ? feeData : feeData.fees || feeData.data || []);

      if (schoolData && schoolData._id) {
        setSchool({ schoolName: schoolData.schoolName || "", address: schoolData.address || "", phone: schoolData.phone || "", email: schoolData.email || "" });
      }
    } catch (error) {
      console.error(error);
      window.__appToast("Data load nahi ho saka. Backend check karein.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const getClassInfo = (student) => {
    const value = (student.className || "").trim();
    const parts = value.split("-");

    return {
      className: parts[0]?.trim() || "",
      section: parts[1]?.trim() || ""
    };
  };

  // Add new fee
  const currentInvoice = fees.find(f => f.studentId === form.studentId && f.month === form.month && Number(f.year) === Number(form.year));
  const handleSubmit = async (e) => {
    e.preventDefault();

    const student = students.find(
      (item) => item._id === form.studentId
    );

    if (!student) {
      window.__appToast("Please select a student");
      return;
    }

    const existing = currentInvoice;
    if (existing) {
      if (await handlePaymentUpdate(existing, form.paidAmount, form.paymentMethod))
        setForm(prev => ({...prev, paidAmount: ""}));
      return;
    }
    const total = Number(form.totalFee);
    const paid = Number(form.paidAmount || 0);

    if (
      !Number.isFinite(total) ||
      !Number.isFinite(paid) ||
      total <= 0 ||
      paid < 0 ||
      paid > total
    ) {
      window.__appToast("Please enter valid fee amounts");
      return;
    }

    const { className, section } = getClassInfo(student);

    if (!section) {
      window.__appToast("Student ke className mein section bhi hona chahiye, example: 10-A");
      return;
    }

    const feeData = {
      studentId: student._id,
      studentName: student.name,
      rollNumber: student.rollNumber,
      className,
      section,
      month: form.month,
      year: Number(form.year),
      totalFee: total,
      paidAmount: paid,
      dueDate: new Date(Number(form.year), monthNames.indexOf(form.month), dueDay, 23, 59, 59, 999),
      paymentMethod: form.paymentMethod
    };

    try {
      const response = await fetch(`${API}/fees`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(feeData)
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Fee could not be added");
      }

      window.__appToast("Fee added successfully!");

      setForm({
        studentId: "",
        month: monthNames[currentDate.getMonth()],
        year: currentDate.getFullYear(),
        totalFee: "",
        paidAmount: "",
        paymentMethod: "Cash"
      });

      await fetchData();

      // Show receipt for newly added fee
      if (result.fee) {
        setSelectedReceipt(result.fee);
      } else {
        const updatedFees = await fetch(`${API}/fees`);
        const updatedData = await updatedFees.json();
        const records = Array.isArray(updatedData)
          ? updatedData
          : updatedData.fees || updatedData.data || [];

        const newFee = records.find(
          (item) =>
            item.studentId === student._id &&
            item.month === form.month &&
            Number(item.year) === Number(form.year)
        );

        if (newFee) setSelectedReceipt(newFee);
      }

    } catch (error) {
      window.__appToast(error.message);
    }
  };

  async function handlePaymentUpdate(fee, initial = "", method = fee.paymentMethod) {
    const balance = Number(fee.remainingAmount);
    if (balance <= 0) {
      window.__appToast("This invoice is already paid.");
      return false;
    }
    const value = await window.__appPrompt(
      fee.studentName + " · " + fee.month + " " + fee.year + " | Paid: " + formatMoney(fee.paidAmount) + " | Balance: " + formatMoney(balance) + ". Enter only the new payment (Rs).",
      String(initial || ""), "Add payment"
    );
    if (value == null) return false;
    const amount = Number(value);
    if (!/^\d+(?:\.\d{1,2})?$/.test(String(value).trim()) || amount <= 0 || amount > balance) {
      window.__appToast("Enter a payment between Rs. 0.01 and " + formatMoney(balance));
      return false;
    }
    try {
      const response = await fetch(API + "/fees/" + fee._id, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installment: amount, previousPaid: Number(fee.paidAmount), paymentMethod: method })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Payment failed");
      setFees(list => list.map(row => row._id === fee._id ? result.fee : row));
      setSelectedReceipt(result.fee);
      window.__appToast("Payment added. Balance: " + formatMoney(result.fee.remainingAmount));
      return true;
    } catch (error) {
      window.__appToast(error.message);
      return false;
    }
  }

  // Delete fee
  const handleDelete = async (id) => {
    if (!await window.__appConfirm("Are you sure you want to delete this fee record?")) {
      return;
    }

    try {
      const response = await fetch(`${API}/fees/${id}`, {
        method: "DELETE"
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Delete failed");
      }

      window.__appToast("Fee record deleted!");
      if (selectedReceipt?._id === id) setSelectedReceipt(null);
      fetchData();
    } catch (error) {
      window.__appToast(error.message);
    }
  };

  // Print receipt
  const handlePrintReceipt = () => {
    if (!selectedReceipt) return;

    printSection("#fee-receipt", "Fee receipt");
  };

  // Search
  const filteredFees = fees.filter((fee) => {
    const value = search.toLowerCase();
    const matchesSearch = fee.studentName?.toLowerCase().includes(value) || fee.rollNumber?.toLowerCase().includes(value) || fee.className?.toLowerCase().includes(value);
    const matchesMonth = monthFilter === "All" || fee.month === monthFilter;
    const matchesYear = yearFilter === "All" || Number(fee.year) === Number(yearFilter);
    const due = fee.dueDate ? new Date(fee.dueDate) : new Date(Number(fee.year), monthNames.indexOf(fee.month), 10, 23, 59, 59, 999);
    const isOverdue = Number(fee.remainingAmount) > 0 && due < new Date();
    const matchesStatus = statusFilter === "All" || (statusFilter === "Pending" ? fee.status === "Pending" || fee.status === "Partial" : statusFilter === "Overdue" ? isOverdue : fee.status === statusFilter);
    return matchesSearch && matchesMonth && matchesYear && matchesStatus;
  });

  const outstandingByStudent = Object.values(fees.reduce((groups, fee) => {
    if (Number(fee.remainingAmount) <= 0) return groups;
    const key = String(fee.studentId);
    if (!groups[key]) groups[key] = { studentName: fee.studentName, rollNumber: fee.rollNumber, className: fee.className, balance: 0, invoices: [], studentId: key };
    groups[key].balance += Number(fee.remainingAmount || 0);
    groups[key].invoices.push(fee);
    return groups;
  }, {})).sort((a, b) => b.balance - a.balance);
  const carryForwardTotal = outstandingByStudent.reduce((sum, item) => sum + item.balance, 0);

  // Statistics
  const totalFee = fees.reduce(
    (sum, fee) => sum + Number(fee.totalFee || 0),
    0
  );

  const collectedFee = fees.reduce(
    (sum, fee) => sum + Number(fee.paidAmount || 0),
    0
  );

  const remainingFee = fees.reduce(
    (sum, fee) => sum + Number(fee.remainingAmount || 0),
    0
  );

  const formatMoney = (amount) =>
    `Rs. ${Number(amount).toLocaleString("en-PK")}`;

  return (
    <div className="fees-page">

      <div className="fees-header">
        <div>
          <h1>Fees Management</h1>
          <p>Manage student fees and payment records</p>
        </div>
      </div>

      {/* Statistics */}
      <div className="fees-stats">
        <div className="fee-stat-card">
          <h3>Total Fees</h3>
          <h2>{formatMoney(totalFee)}</h2>
        </div>

        <div className="fee-stat-card">
          <h3>Collected Fees</h3>
          <h2>{formatMoney(collectedFee)}</h2>
        </div>

        <div className="fee-stat-card">
          <h3>Remaining Fees</h3>
          <h2>{formatMoney(remainingFee)}</h2>
        </div>

        <div className="fee-stat-card">
          <h3>Total Records</h3>
          <h2>{fees.length}</h2>
        </div>
        <div className="fee-stat-card carry-forward-card">
          <h3>Previous / Outstanding Balance</h3>
          <h2>{formatMoney(carryForwardTotal)}</h2>
          <small>{outstandingByStudent.length} students have unpaid dues</small>
        </div>
      </div>

      <div className="fees-automation-card">
        <div>
          <h2>Monthly Fee Automation</h2>
          <p>Each month, missing fee records are generated for students whose Monthly Fee is configured. Overdue reminders are sent to linked student and parent accounts.</p>
        </div>
        <label>Payment due day
          <input type="number" min="1" max="28" value={dueDay} onChange={e => { const value = Math.min(28, Math.max(1, Number(e.target.value) || 1)); setDueDay(value); localStorage.setItem("schoolFeeDueDay", String(value)); }} />
        </label>
        <button type="button" onClick={fetchData}>↻ Generate / Refresh Monthly Fees</button>
      </div>

      {/* Add Fee Form */}
      <div className="fees-form-card">
        <h2>Add Student Fee</h2>

        <form onSubmit={handleSubmit}>
          <div className="fees-form-grid">

            <div className="fees-field">
              <label>Select Student</label>
              <select
                value={form.studentId}
                onChange={(e) =>
                  setForm({ ...form, studentId: e.target.value })
                }
                required
              >
                <option value="">Select Student</option>
                {students.map((student) => (
                  <option key={student._id} value={student._id}>
                    {student.name} ({student.rollNumber})
                  </option>
                ))}
              </select>
            </div>

            <div className="fees-field">
              <label>Month</label>
              <select
                value={form.month}
                onChange={(e) =>
                  setForm({ ...form, month: e.target.value })
                }
              >
                {[
                  "January", "February", "March", "April",
                  "May", "June", "July", "August",
                  "September", "October", "November", "December"
                ].map((month) => (
                  <option key={month} value={month}>
                    {month}
                  </option>
                ))}
              </select>
            </div>

            <div className="fees-field">
              <label>Year</label>
              <input
                type="number"
                value={form.year}
                onChange={(e) =>
                  setForm({ ...form, year: e.target.value })
                }
                required
              />
            </div>

            <div className="fees-field">
              <label>Total Fee (Rs.)</label>
              <input
                type="number"
                min="1"
                placeholder="Enter total fee"
                readOnly={!!currentInvoice} step="0.01" value={currentInvoice?.totalFee ?? form.totalFee}
                onChange={(e) =>
                  setForm({ ...form, totalFee: e.target.value })
                }
                required
              />
            </div>

            <div className="fees-field">
              <label>New payment (Rs.)</label>
              <input
                type="number"
                min="0"
                step="0.01" placeholder="New payment only"
                value={form.paidAmount}
                onChange={(e) =>
                  setForm({ ...form, paidAmount: e.target.value })
                }
              />
            </div>

            <div className="fees-field">
              <label>Payment Method</label>
              <select
                value={form.paymentMethod}
                onChange={(e) =>
                  setForm({ ...form, paymentMethod: e.target.value })
                }
              >
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Online">Online</option>
                <option value="Other">Other</option>
              </select>
            </div>

          </div>

          <button type="submit" className="add-fee-btn">
            {currentInvoice ? "Add payment · Balance " + formatMoney(currentInvoice.remainingAmount) : "+ Add Fee"}
          </button>
        </form>
      </div>

      {/* Fee Records */}
      <div className="fees-table-card">
        <div className="fees-table-header">
          <div><h2>Monthly Fee Ledger</h2><p>Track current month payments and all previous dues.</p></div>
          <div className="fees-filters">
            <select value={monthFilter} onChange={e => setMonthFilter(e.target.value)} aria-label="Filter month">
              <option value="All">All Months</option>{monthNames.map(month => <option key={month}>{month}</option>)}
            </select>
            <select value={yearFilter} onChange={e => setYearFilter(e.target.value === "All" ? "All" : Number(e.target.value))} aria-label="Filter year">
              <option value="All">All Years</option>{[...new Set([currentDate.getFullYear(), ...fees.map(f => Number(f.year))])].sort((a,b) => b-a).map(year => <option key={year} value={year}>{year}</option>)}
            </select>
            <input type="text" placeholder="Search student..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
        <div className="fee-status-tabs">
          {["All", "Pending", "Overdue", "Paid", "Partial"].map(status => <button key={status} className={statusFilter === status ? "active" : ""} onClick={() => setStatusFilter(status)}>{status === "Pending" ? "Pending / Part Paid" : status === "Paid" ? "Submitted / Paid" : status}</button>)}
        </div>

        <div className="fees-table-wrapper">
          <table className="fees-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Roll Number</th>
                <th>Class</th>
                <th>Month</th>
                <th>Due Date</th>
                <th>Total Fee</th>
                <th>Paid</th>
                <th>Remaining</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr><td colSpan="10">Loading fee records...</td></tr>
              ) : filteredFees.length === 0 ? (
                <tr><td colSpan="10">No fee records found</td></tr>
              ) : (
                filteredFees.map((fee) => (
                  <tr key={fee._id}>
                    <td>{fee.studentName}</td>
                    <td>{fee.rollNumber}</td>
                    <td>{fee.className}-{fee.section}</td>
                    <td>{fee.month} {fee.year}</td>
                    <td>{fee.dueDate ? new Date(fee.dueDate).toLocaleDateString() : `10 ${fee.month} ${fee.year}`}</td>
                    <td>{formatMoney(fee.totalFee)}</td>
                    <td>{formatMoney(fee.paidAmount)}</td>
                    <td>{formatMoney(fee.remainingAmount)}</td>
                    <td>
                      <span className={`fee-status ${Number(fee.remainingAmount) > 0 && new Date(fee.dueDate || new Date(Number(fee.year), monthNames.indexOf(fee.month), 10, 23, 59, 59, 999)) < new Date() ? "overdue" : fee.status?.toLowerCase()}`}>
                        {Number(fee.remainingAmount) > 0 && new Date(fee.dueDate || new Date(Number(fee.year), monthNames.indexOf(fee.month), 10, 23, 59, 59, 999)) < new Date() ? (Number(fee.paidAmount) > 0 ? "Partial · Overdue" : "Overdue") : fee.status}
                      </span>
                    </td>
                    <td>
                      <div className="fee-actions">
                        <button
                          className="fee-edit-btn"
                          disabled={Number(fee.remainingAmount) <= 0} onClick={() => handlePaymentUpdate(fee)}
                        >
                          {Number(fee.remainingAmount) > 0 ? "Add payment" : "Paid"}
                        </button>

                        <button
                          className="fee-delete-btn"
                          onClick={() => handleDelete(fee._id)}
                        >
                          Delete
                        </button>

                        <button
                          className="fee-edit-btn"
                          onClick={() => setSelectedReceipt(fee)}
                        >
                          Receipt
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="fees-table-card">
        <div className="fees-table-header"><div><h2>Student Outstanding Balances</h2><p>Previous unpaid months are carried forward until fully paid.</p></div></div>
        <div className="fees-table-wrapper">
          <table className="fees-table"><thead><tr><th>Student</th><th>Roll Number</th><th>Class</th><th>Choose a month to pay</th><th>Total Outstanding</th></tr></thead>
            <tbody>{outstandingByStudent.length ? outstandingByStudent.map(item => <tr key={item.studentId}><td>{item.studentName}</td><td>{item.rollNumber}</td><td>{item.className}</td><td>{item.invoices.map(fee => <button type="button" key={fee._id} className="due-chip" onClick={() => handlePaymentUpdate(fee)}>{fee.month} {fee.year} · {formatMoney(fee.remainingAmount)} +</button>)}</td><td><strong>{formatMoney(item.balance)}</strong></td></tr>) : <tr><td colSpan="5">No outstanding balances. All recorded fees are paid.</td></tr>}</tbody>
          </table>
        </div>
      </div>

      {/* Printable Fee Receipt */}
      {selectedReceipt && (
        <div className="receipt-section">

          <div className="receipt-actions">
            <button onClick={handlePrintReceipt}>
              🖨️ Print Receipt
            </button>

            <button onClick={() => setSelectedReceipt(null)}>
              Close Receipt
            </button>
          </div>

          <div className="fee-receipt" id="fee-receipt">

            <div className="receipt-school-header">
              <h1>{school.schoolName || "School Name"}</h1>
              {school.address && <p>{school.address}</p>}
              {school.phone && <p>Phone: {school.phone}</p>}
              {school.email && <p>Email: {school.email}</p>}
              <h2>FEE PAYMENT RECEIPT</h2>
            </div>

            <hr />

            <div className="receipt-details">
              <p><strong>Receipt Number:</strong> {selectedReceipt._id}</p>
              <p><strong>Date:</strong> {selectedReceipt.paymentDate
                ? new Date(selectedReceipt.paymentDate).toLocaleDateString()
                : new Date().toLocaleDateString()}</p>
              <p><strong>Student Name:</strong> {selectedReceipt.studentName}</p>
              <p><strong>Roll Number:</strong> {selectedReceipt.rollNumber}</p>
              <p><strong>Class:</strong> {selectedReceipt.className}-{selectedReceipt.section}</p>
              <p><strong>Fee Month:</strong> {selectedReceipt.month} {selectedReceipt.year}</p>
              <p><strong>Payment Method:</strong> {selectedReceipt.paymentMethod}</p>
            </div>

            <table className="receipt-table">
              <thead>
                <tr>
                  <th>Description</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Total Fee</td>
                  <td>{formatMoney(selectedReceipt.totalFee)}</td>
                </tr>
                <tr>
                  <td>Paid Amount</td>
                  <td>{formatMoney(selectedReceipt.paidAmount)}</td>
                </tr>
                <tr>
                  <td>Remaining Amount</td>
                  <td>{formatMoney(selectedReceipt.remainingAmount)}</td>
                </tr>
              </tbody>
            </table>

            <h3 className="receipt-status">
              Payment Status: {selectedReceipt.status}
            </h3>

            <div className="receipt-signatures">
              <span>____________________<br />Student Signature</span>
              <span>____________________<br />Authorized Signature</span>
            </div>

            <p className="receipt-thanks">
              Thank you for your payment!
            </p>

          </div>
        </div>
      )}

    </div>
  );
}

export default FeesManagement;
