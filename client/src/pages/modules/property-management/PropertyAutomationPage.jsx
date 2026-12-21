import React, { useState, useEffect, useCallback } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Bot, Play, Settings } from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";

export default function PropertyAutomationPage() {
  const navigate = useNavigate();
  const [logs, setLogs] = useState([]);
  const [running, setRunning] = useState(false);

  const loadLogs = useCallback(async () => {
    const res = await api.get("/property-management/pm/automation/logs").catch(() => ({ data: { data: [] } }));
    setLogs(res.data?.data || []);
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleRunNow = async () => {
    setRunning(true);
    try {
      const res = await api.post("/property-management/pm/automation/run", {});
      toast.success(res.data?.data?.summary || "Automation cycle completed");
      loadLogs();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Automation run failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate("/property-management")} className="btn btn-secondary btn-sm">
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bot className="w-6 h-6 text-indigo-500" /> Billing Automation &amp; Job Log
            </h1>
            <p className="text-xs text-slate-500">Automated late-fee application, lease expiry reminders, and scheduled billing cycles.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Link to="/property-management/setup" className="btn btn-outline btn-sm gap-1">
            <Settings size={14} /> Automation Rules
          </Link>
          <button type="button" onClick={handleRunNow} disabled={running} className="btn btn-primary btn-sm gap-1">
            <Play size={14} /> {running ? "Running..." : "Run Automation Cycle Now"}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
        <table className="table w-full text-xs">
          <thead>
            <tr>
              <th>Run Time</th>
              <th>Job Type</th>
              <th>Trigger</th>
              <th className="text-right">Items Processed</th>
              <th>Summary</th>
              <th>Status</th>
              <th>Triggered By</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-8 text-slate-400">No automation runs logged yet.</td></tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id}>
                  <td className="font-mono">{l.ran_at ? String(l.ran_at).replace("T", " ").slice(0, 19) : "—"}</td>
                  <td className="font-mono font-bold">{l.job_type}</td>
                  <td><span className="badge badge-xs">{l.trigger_mode}</span></td>
                  <td className="text-right font-mono">{l.items_processed}</td>
                  <td>{l.summary}</td>
                  <td><span className="badge badge-success badge-xs">{l.status}</span></td>
                  <td>{l.ran_by}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
