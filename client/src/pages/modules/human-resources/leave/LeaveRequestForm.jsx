/**
 * @fileoverview LeaveRequestForm component.
 * Provides functionality for LeaveRequestForm.
 */

import React from "react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import { CalendarPlus, Send } from "lucide-react";
import { Button } from "@/components/ui";
import { HrFormHeader, HrSectionCard } from "../components/HrFormLayout.jsx";
import { useNavigate, useParams } from "react-router-dom";
import { usePermission } from "@/auth/PermissionContext.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function LeaveRequestForm() {
  const { id } = useParams();
  const { hasExceptional } = usePermission();
  const navigate = useNavigate();
  const [form, setForm] = React.useState({
    employee_id: "",
    leave_type_id: "",
    start_date: "",
    end_date: "",
    total_days: 1,
    reason: "",
  });
  const [types, setTypes] = React.useState([]);
  const [employees, setEmployees] = React.useState([]);
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [tRes, eRes] = await Promise.all([
          api.get("/hr/leave/types").catch(() => ({ data: { items: [] } })),
          api.get("/hr/employees").catch(() => ({ data: { items: [] } })),
        ]);
        if (mounted) {
          setTypes(tRes?.data?.items || []);
          setEmployees(eRes?.data?.items || []);
        }
      } catch {}
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/hr/leave/apply", { ...form });
      toast.success("Leave requested");
      navigate("/human-resources/attendance");
    } catch {
      toast.error("Failed to request leave");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 w-full">
      <HrFormHeader
        icon={CalendarPlus}
        title="Leave Request"
        subtitle="Create and submit a leave request for approval"
        onBack={() => navigate(-1)}
      />
      <form onSubmit={submit} className="space-y-6">
        <HrSectionCard icon={CalendarPlus} title="Leave Request Details" description="Provide employee, leave type, duration, and reason">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm mb-1">Employee</label>
            <select
              className="input"
              value={form.employee_id}
              onChange={(e) =>
                setForm((s) => ({ ...s, employee_id: e.target.value }))
              }
            >
              <option value="">Select</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.full_name || `${e.first_name} ${e.last_name}`} (
                  {e.emp_code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm mb-1">Leave Type</label>
            <select
              className="input"
              value={form.leave_type_id}
              onChange={(e) =>
                setForm((s) => ({ ...s, leave_type_id: e.target.value }))
              }
            >
              <option value="">Select</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.type_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm mb-1">Start Date</label>
            <AntDateTimeInput
              type="date"
              className="input"
              value={form.start_date}
              onChange={(e) =>
                setForm((s) => ({ ...s, start_date: e.target.value }))
              }
            
              disabled={!!id && !hasExceptional("DOCUMENT.EDIT_DATE")}
            />
          </div>
          <div>
            <label className="block text-sm mb-1">End Date</label>
            <AntDateTimeInput
              type="date"
              className="input"
              value={form.end_date}
              onChange={(e) =>
                setForm((s) => ({ ...s, end_date: e.target.value }))
              }
            
              disabled={!!id && !hasExceptional("DOCUMENT.EDIT_DATE")}
            />
          </div>
          <div>
            <label className="block text-sm mb-1">Total Days</label>
            <input
              type="number"
              className="input"
              value={form.total_days}
              onChange={(e) =>
                setForm((s) => ({ ...s, total_days: Number(e.target.value) }))
              }
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm mb-1">Reason</label>
            <textarea
              className="input"
              rows={3}
              value={form.reason}
              onChange={(e) =>
                setForm((s) => ({ ...s, reason: e.target.value }))
              }
            />
          </div>
        </div>
        </HrSectionCard>
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" size="md" onClick={() => navigate(-1)} disabled={loading}>Cancel</Button>
          <Button type="submit" variant="prominent" size="md" icon={<Send className="w-4 h-4" />} loading={loading}>
            {loading ? "Submitting..." : "Submit Request"}
          </Button>
        </div>
      </form>
    </div>
  );
}
