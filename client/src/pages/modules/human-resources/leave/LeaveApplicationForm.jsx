/**
 * @fileoverview LeaveApplicationForm component.
 * Provides functionality for LeaveApplicationForm.
 */

import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import { CalendarCheck, Send } from "lucide-react";
import { Button } from "@/components/ui";
import { HrFormHeader, HrSectionCard } from "../components/HrFormLayout.jsx";
import { usePermission } from "@/auth/PermissionContext.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function LeaveApplicationForm() {
  const { id } = useParams();
  const { hasExceptional } = usePermission();
  const navigate = useNavigate();
  const [types, setTypes] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [form, setForm] = useState({
    employee_id: "",
    leave_type_id: "",
    start_date: "",
    end_date: "",
    total_days: "",
    reason: "",
  });

  useEffect(() => {
    const load = async () => {
      try {
        const [t, e] = await Promise.all([
          api.get("/hr/leave/types").catch(() => ({ data: { items: [] } })),
          api.get("/hr/employees?status=ACTIVE").catch(() => ({ data: { items: [] } })),
        ]);
        setTypes(t.data?.items || []);
        setEmployees(e.data?.items || []);
      } catch {
        toast.error("Failed to load data");
      }
    };
    load();
  }, []);

  useEffect(() => {
    if (!form.start_date || !form.end_date) {
      setForm((p) => ({ ...p, total_days: "" }));
      return;
    }
    const s = new Date(form.start_date);
    const e = new Date(form.end_date);
    const diff = (e - s) / (1000 * 3600 * 24) + 1;
    setForm((p) => ({ ...p, total_days: diff > 0 ? diff.toFixed(1) : "" }));
  }, [form.start_date, form.end_date]);

  async function submit(e) {
    e.preventDefault();
    try {
      await api.post("/hr/leave/apply", form);
      toast.success("Leave request submitted");
      navigate("/human-resources/leave/applications");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to submit leave");
    }
  }

  return (
    <div className="space-y-6 w-full">
      <HrFormHeader
        icon={CalendarCheck}
        title="New Leave Application"
        subtitle="Submit an employee leave application with dates and reason"
      />
      <form onSubmit={submit} className="space-y-6">
        <HrSectionCard icon={CalendarCheck} title="Leave Application Details" description="Select employee, leave type, and date range">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="label">Employee</label>
            <select
              className="input"
              value={form.employee_id}
              onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
              required
            >
              <option value="">Select</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.first_name} {e.last_name} ({e.emp_code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Leave Type</label>
            <select
              className="input"
              value={form.leave_type_id}
              onChange={(e) => setForm({ ...form, leave_type_id: e.target.value })}
              required
            >
              <option value="">Select</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.type_name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Start Date</label>
              <AntDateTimeInput
                type="date"
                className="input"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                required
              
                disabled={!!id && !hasExceptional("DOCUMENT.EDIT_DATE")}
              />
            </div>
            <div>
              <label className="label">End Date</label>
              <AntDateTimeInput
                type="date"
                className="input"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                required
              
                disabled={!!id && !hasExceptional("DOCUMENT.EDIT_DATE")}
              />
            </div>
          </div>
          <div>
            <label className="label">Total Days</label>
            <input className="input bg-white dark:bg-slate-900" value={form.total_days} readOnly />
          </div>
          <div>
            <label className="label">Reason</label>
            <textarea
              className="input"
              rows={3}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
            />
          </div>
          </div>
        </HrSectionCard>
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" size="md" onClick={() => window.history.back()}>Cancel</Button>
          <Button type="submit" variant="prominent" size="md" icon={<Send className="w-4 h-4" />}>Submit Application</Button>
        </div>
      </form>
    </div>
  );
}

