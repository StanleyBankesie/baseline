/**
 * @fileoverview InterviewForm component.
 * Provides functionality for InterviewForm.
 */

import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import { CalendarClock, Save } from "lucide-react";
import { Button } from "@/components/ui";
import { HrFormHeader, HrSectionCard } from "../components/HrFormLayout.jsx";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function InterviewForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);

  const [loading, setLoading] = useState(false);
  const [requisitions, setRequisitions] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({
    requisition_id: "",
    candidate_id: "",
    interviewer_user_id: "",
    scheduled_at: "",
    status: "SCHEDULED",
    feedback: "",
  });

  useEffect(() => {
    async function loadData() {
      try {
        const [reqRes, candRes, userRes] = await Promise.all([
          api.get("/hr/requisitions").catch(() => ({ data: { items: [] } })),
          api.get("/hr/candidates").catch(() => ({ data: { items: [] } })),
          api.get("/admin/users").catch(() => ({ data: { items: [] } })),
        ]);
        setRequisitions(reqRes?.data?.items || []);
        setCandidates(candRes?.data?.items || []);
        setUsers(userRes?.data?.items || []);
      } catch {}
    }
    loadData();
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    async function fetchItem() {
      setLoading(true);
      try {
        const res = await api.get(`/hr/interviews/${id}`);
        const item = res?.data?.item || {};
        setForm({
          ...item,
          scheduled_at: item.scheduled_at ? item.scheduled_at.slice(0, 16) : "",
        });
      } catch {
        toast.error("Failed to fetch interview details");
      } finally {
        setLoading(false);
      }
    }
    fetchItem();
  }, [id, isEdit]);

  async function submit(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/hr/interviews", form);
      toast.success("Interview saved successfully");
      navigate("/human-resources/interviews");
    } catch {
      toast.error("Failed to save interview");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6 w-full">
      <HrFormHeader
        icon={CalendarClock}
        title={isEdit ? "Edit Interview" : "Schedule Interview"}
        subtitle="Assign interviewer, schedule date/time, and capture interview feedback"
      />
      <form onSubmit={submit} className="space-y-6">
        <HrSectionCard icon={CalendarClock} title="Interview Schedule" description="Requisition, candidate, interviewer, and notes">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="label">Job Requisition *</label>
            <select
              className="input"
              value={form.requisition_id}
              onChange={(e) => setForm({ ...form, requisition_id: e.target.value })}
              required
            >
              <option value="">Select Requisition</option>
              {requisitions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.req_no} - {r.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Candidate *</label>
            <select
              className="input"
              value={form.candidate_id}
              onChange={(e) => setForm({ ...form, candidate_id: e.target.value })}
              required
            >
              <option value="">Select Candidate</option>
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.first_name} {c.last_name} ({c.email})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Interviewer</label>
            <select
              className="input"
              value={form.interviewer_user_id}
              onChange={(e) => setForm({ ...form, interviewer_user_id: e.target.value })}
            >
              <option value="">Select Interviewer</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name || u.username}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Scheduled At *</label>
            <AntDateTimeInput
              type="datetime-local"
              className="input"
              value={form.scheduled_at}
              onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="label">Status</label>
            <select
              className="input"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="SCHEDULED">Scheduled</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="label">Feedback / Notes</label>
            <textarea
              className="input"
              rows={3}
              value={form.feedback}
              onChange={(e) => setForm({ ...form, feedback: e.target.value })}
            />
          </div>
        </div>
        </HrSectionCard>
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" size="md" onClick={() => navigate("/human-resources/interviews")} disabled={loading}>Cancel</Button>
          <Button type="submit" variant="prominent" size="md" icon={<Save className="w-4 h-4" />} loading={loading}>
            {loading ? "Saving..." : "Save Interview"}
          </Button>
        </div>
      </form>
    </div>
  );
}
