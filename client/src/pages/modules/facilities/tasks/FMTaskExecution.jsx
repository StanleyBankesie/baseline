/**
 * @fileoverview Assigned Task Progress component (FMTaskExecution) for Facilities Management.
 * Ported from Project Management's TaskExecution workspace, tailored for Facilities Management:
 * - Top Command & Filter Bar with Status Filter Tabs (Assigned, In Prog, Done, Blocked, All)
 *   opening a searchable task queue dropdown.
 * - Full-width Execution Workbench with Property, Equipment/Asset & Service Category breadcrumbs,
 *   priority & overdue indicators, CarOdometerGauge, and direct status update.
 * - Interactive Scope Checklist & Deliverables with inline add, toggle, verification notes, and delete.
 * - 2-column execution split for Progress/Hours Update and Reason for Delay Log.
 * - Document Attachments modal & Exceptional-Permission Task Reassignment.
 */

import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import { useAuth } from "@/auth/AuthContext.jsx";
import { usePermission } from "@/auth/PermissionContext.jsx";
import DocumentAttachmentsModal from "@/components/attachments/DocumentAttachmentsModal.jsx";
import CarOdometerGauge from "@/components/CarOdometerGauge.jsx";
import {
  CheckCircle2,
  Plus,
  Trash2,
  Save,
  Clock,
  User,
  Calendar,
  AlertTriangle,
  Loader2,
  ListTodo,
  Paperclip,
  Lock,
  UserCheck,
  X,
  MousePointerClick,
  ArrowLeft,
  MessageSquare,
  ChevronDown,
  Search,
  Layers,
  Building2,
  Wrench,
} from "lucide-react";

export default function FMTaskExecution() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { hasExceptional } = usePermission();
  const [searchParams] = useSearchParams();
  const queryTaskId = searchParams.get("taskId");
  const isSingleTaskMode = Boolean(queryTaskId);

  const handleBack = () => {
    if (selectedTaskId) {
      setSelectedTaskId(null);
      return;
    }
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/facilities");
    }
  };

  const [tasks, setTasks] = useState([]);
  const [selectedTaskId, setSelectedTaskId] = useState(() =>
    queryTaskId ? Number(queryTaskId) : null
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingProgress, setSavingProgress] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showAttach, setShowAttach] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Reassignment state
  const [usersList, setUsersList] = useState([]);
  const [showReassignModal, setShowReassignModal] = useState(false);
  const [reassignUserId, setReassignUserId] = useState("");
  const [reassigning, setReassigning] = useState(false);

  // Scope Checklist & Deliverables state
  const [checklistItems, setChecklistItems] = useState([]);
  const [delayReasons, setDelayReasons] = useState([""]);
  const [taskCompletionPercent, setTaskCompletionPercent] = useState(0);
  const [actualHours, setActualHours] = useState("");
  const [expandedNoteIdx, setExpandedNoteIdx] = useState(null);

  // Inline add deliverable state
  const [showAddDeliverable, setShowAddDeliverable] = useState(false);
  const [newDeliverableText, setNewDeliverableText] = useState("");

  // Exceptional Permission check for task reassignment
  const canReassignTask = Boolean(
    user?.is_super_admin ||
      user?.role === "ADMIN" ||
      user?.role === "SUPER_ADMIN" ||
      user?.id === 1 ||
      hasExceptional("TASK.REASSIGN") ||
      hasExceptional("PM.TASK.REASSIGN") ||
      hasExceptional("TASK.REASSIGN_TASK")
  );

  // Load users for reassignment dropdown
  useEffect(() => {
    api
      .get("/admin/users")
      .then((res) => {
        const u = res?.data?.data?.items || res?.data?.items || res?.data?.users || [];
        setUsersList(Array.isArray(u) ? u : []);
      })
      .catch(() => {});
  }, []);

  const fetchTasks = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/facilities/tasks");
      const items = res.data?.items || res.data?.data || [];

      const currentUserId = user?.id || user?.sub;
      const currentUsername = String(user?.username || "").toLowerCase().trim();
      const currentFullName = String(user?.full_name || user?.name || "").toLowerCase().trim();
      const currentEmail = String(user?.email || "").toLowerCase().trim();
      const currentEmpId = user?.employee_id || user?.employeeId;
      const isAdmin =
        user?.is_super_admin ||
        user?.role === "ADMIN" ||
        user?.role === "SUPER_ADMIN" ||
        user?.id === 1 ||
        user?.is_superuser ||
        Boolean(user?.is_admin) ||
        String(user?.role_name || "").toUpperCase().includes("ADMIN") ||
        String(user?.role || "").toUpperCase().includes("SUPERVISOR");

      let assignedTasks = isAdmin
        ? items
        : items.filter((t) => {
            const taskAssignedId = t.assigned_to_id != null ? String(t.assigned_to_id).trim() : "";
            const taskAssignedName = String(t.assigned_to_name || "").toLowerCase().trim();
            if (currentUserId && taskAssignedId.split(",").map((s) => s.trim()).includes(String(currentUserId))) return true;
            if (currentEmpId && taskAssignedId.split(",").map((s) => s.trim()).includes(String(currentEmpId))) return true;
            if (currentUsername && (taskAssignedName === currentUsername || taskAssignedName.includes(currentUsername))) return true;
            if (currentFullName && (taskAssignedName === currentFullName || taskAssignedName.includes(currentFullName) || currentFullName.includes(taskAssignedName))) return true;
            if (currentEmail && taskAssignedName.includes(currentEmail.split("@")[0])) return true;
            return false;
          });

      if (queryTaskId) {
        const targetId = Number(queryTaskId);
        if (!assignedTasks.find((t) => t.id === targetId)) {
          const fromAll = items.find((t) => t.id === targetId);
          if (fromAll) {
            assignedTasks = [fromAll, ...assignedTasks];
          } else {
            try {
              const singleRes = await api.get(`/facilities/tasks/${targetId}`);
              const singleItem = singleRes.data?.item || singleRes.data?.data || singleRes.data;
              if (singleItem && singleItem.id) {
                assignedTasks = [singleItem, ...assignedTasks];
              }
            } catch {}
          }
        }
      }

      setTasks(assignedTasks);
    } catch {
      toast.error("Failed to load assigned tasks");
    } finally {
      setLoading(false);
    }
  }, [
    user?.id,
    user?.sub,
    user?.username,
    user?.full_name,
    user?.name,
    user?.email,
    user?.employee_id,
    user?.employeeId,
    user?.role,
    user?.is_super_admin,
    user?.is_superuser,
    user?.is_admin,
    user?.role_name,
    queryTaskId,
  ]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const selectedTask = useMemo(() => {
    return tasks.find((t) => t.id === selectedTaskId) || null;
  }, [tasks, selectedTaskId]);

  // Only auto-select a task when explicitly navigated with ?taskId=...
  useEffect(() => {
    if (queryTaskId && tasks.length > 0 && !selectedTaskId) {
      const targetId = Number(queryTaskId);
      const found = tasks.find((t) => t.id === targetId);
      if (found) {
        setSelectedTaskId(targetId);
      }
    }
  }, [queryTaskId, tasks, selectedTaskId]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    }
    if (isDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDropdownOpen]);

  const handleTabClick = (newStatus) => {
    if (statusFilter === newStatus && isDropdownOpen) {
      setIsDropdownOpen(false);
    } else {
      setStatusFilter(newStatus);
      setIsDropdownOpen(true);
    }
  };

  // Overall task stats for summary pills
  const taskStats = useMemo(() => {
    const total = tasks.length;
    const assigned = tasks.filter((t) => ["ASSIGNED", "PENDING"].includes(String(t.status || "").toUpperCase())).length;
    const inProgress = tasks.filter((t) => String(t.status || "").toUpperCase() === "IN_PROGRESS").length;
    const completed = tasks.filter(
      (t) => Number(t.completion_percent || 0) >= 100 || String(t.status || "").toUpperCase() === "COMPLETED"
    ).length;
    const blocked = tasks.filter((t) => String(t.status || "").toUpperCase() === "BLOCKED").length;
    return { total, assigned, inProgress, completed, blocked };
  }, [tasks]);

  // Filtered tasks list
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const q = searchTerm.toLowerCase();
      const matchesSearch =
        !q ||
        (t.task_no || "").toLowerCase().includes(q) ||
        (t.task_title || "").toLowerCase().includes(q) ||
        (t.property_name || "").toLowerCase().includes(q) ||
        (t.equipment_name || "").toLowerCase().includes(q);
      const st = String(t.status || "").toUpperCase();
      const matchesStatus =
        statusFilter === "ALL" ||
        st === statusFilter ||
        (statusFilter === "ASSIGNED" && (st === "ASSIGNED" || st === "PENDING"));
      return matchesSearch && matchesStatus;
    });
  }, [tasks, searchTerm, statusFilter]);

  // Check if Reason for Delay Log is required (Overdue or Due tasks)
  const isDelayReasonRequired = useMemo(() => {
    if (!selectedTask) return false;
    const status = String(selectedTask.status || "").toUpperCase();
    if (status === "COMPLETED") return false;
    if (status === "BLOCKED") return true;
    const dueStatus = String(selectedTask.due_status || "").toUpperCase();
    const dueLabel = String(selectedTask.due_label || "").toUpperCase();
    if (dueStatus.includes("OVERDUE") || dueStatus.includes("DUE_TODAY") || dueLabel.includes("OVERDUE") || dueLabel.includes("DUE")) {
      return true;
    }
    if (selectedTask.end_date) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const dueDate = new Date(String(selectedTask.end_date).split("T")[0]);
      if (dueDate <= today) return true;
    }
    return false;
  }, [selectedTask]);

  // Initialize Scope Checklist/Deliverables Items & delay reasons for selectedTask
  useEffect(() => {
    if (!selectedTask) {
      setChecklistItems([]);
      setDelayReasons([""]);
      setTaskCompletionPercent(0);
      setActualHours("");
      return;
    }

    let parsedChecklist = [];
    const rawSource = selectedTask.checklist_data || selectedTask.task_description;
    if (rawSource) {
      try {
        const raw = typeof rawSource === "string" ? rawSource.trim() : JSON.stringify(rawSource);
        if (raw.startsWith("[") && raw.endsWith("]")) {
          const jsonArr = JSON.parse(raw);
          if (Array.isArray(jsonArr)) {
            parsedChecklist = jsonArr.map((item, idx) => {
              if (typeof item === "object" && item !== null) {
                return {
                  id: item.id || idx + 1,
                  text: item.text || item.item_text || item.label || "",
                  completed: Boolean(item.completed || item.checked),
                  note: item.note || "",
                };
              }
              return { id: idx + 1, text: String(item), completed: false, note: "" };
            });
          }
        } else if (raw) {
          parsedChecklist = raw
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s, idx) => ({ id: idx + 1, text: s, completed: false, note: "" }));
        }
      } catch {
        parsedChecklist = [{ id: 1, text: String(rawSource), completed: false, note: "" }];
      }
    }

    setChecklistItems(parsedChecklist);

    const completedCount = parsedChecklist.filter((i) => Boolean(i.completed)).length;
    const totalCount = parsedChecklist.length;
    const calcPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
    const dbPct = Number(selectedTask.completion_percent || 0);
    setTaskCompletionPercent(dbPct > 0 ? dbPct : calcPct);
    setActualHours(selectedTask.actual_hours != null ? String(selectedTask.actual_hours) : "");

    let parsedDelays = [""];
    if (selectedTask.reason_for_delay) {
      try {
        const raw = String(selectedTask.reason_for_delay).trim();
        if (raw.startsWith("[") && raw.endsWith("]")) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr) && arr.length > 0) parsedDelays = arr.map(String);
        } else if (raw) {
          parsedDelays = raw.split("\n").map((s) => s.trim()).filter(Boolean);
        }
      } catch {
        parsedDelays = [selectedTask.reason_for_delay];
      }
    }
    if (parsedDelays.length === 0) parsedDelays = [""];
    setDelayReasons(parsedDelays);

    setExpandedNoteIdx(null);
    setShowAddDeliverable(false);
    setNewDeliverableText("");
  }, [selectedTask]);

  const handleUpdateStatus = async (newStatus) => {
    if (!selectedTask) return;
    const nextPct = newStatus === "COMPLETED" ? 100 : taskCompletionPercent;
    setTaskCompletionPercent(nextPct);
    setTasks((prev) =>
      prev.map((t) =>
        t.id === selectedTask.id ? { ...t, status: newStatus, completion_percent: nextPct } : t
      )
    );
    try {
      await api.put(`/facilities/tasks/${selectedTask.id}`, {
        status: newStatus,
        completion_percent: nextPct,
      });
      toast.success(`Task status updated to ${newStatus.replace("_", " ")}`);
    } catch {
      toast.error("Failed to update status");
    }
  };

  // Toggle item completion in checklist
  const handleToggleChecklist = async (index) => {
    if (!selectedTask) return;
    const updatedChecklist = checklistItems.map((item, i) =>
      i === index ? { ...item, completed: !item.completed } : item
    );
    setChecklistItems(updatedChecklist);

    const completedCount = updatedChecklist.filter((i) => Boolean(i.completed)).length;
    const totalCount = updatedChecklist.length;
    const newPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    setTaskCompletionPercent(newPercent);
    const newStatus = newPercent >= 100 ? "COMPLETED" : newPercent > 0 ? "IN_PROGRESS" : "ASSIGNED";
    const jsonChecklist = JSON.stringify(updatedChecklist);

    setTasks((prev) =>
      prev.map((t) =>
        t.id === selectedTask.id
          ? { ...t, completion_percent: newPercent, status: newStatus, checklist_data: jsonChecklist }
          : t
      )
    );

    try {
      await api.put(`/facilities/tasks/${selectedTask.id}`, {
        checklist_data: jsonChecklist,
        completion_percent: newPercent,
        status: newStatus,
      });
      toast.success(`Checklist updated (${completedCount}/${totalCount} - ${newPercent}%)`);
    } catch {
      toast.error("Failed to save checklist update");
    }
  };

  // Add new deliverable item inline
  const handleAddChecklistItem = async () => {
    if (!newDeliverableText.trim() || !selectedTask) return;
    const newItem = {
      id: Date.now(),
      text: newDeliverableText.trim(),
      completed: false,
      note: "",
    };
    const updated = [...checklistItems, newItem];
    setChecklistItems(updated);
    setNewDeliverableText("");
    setShowAddDeliverable(false);

    const completedCount = updated.filter((i) => Boolean(i.completed)).length;
    const totalCount = updated.length;
    const newPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
    setTaskCompletionPercent(newPercent);
    const jsonChecklist = JSON.stringify(updated);

    try {
      await api.put(`/facilities/tasks/${selectedTask.id}`, {
        checklist_data: jsonChecklist,
        completion_percent: newPercent,
      });
      setTasks((prev) =>
        prev.map((t) =>
          t.id === selectedTask.id
            ? { ...t, checklist_data: jsonChecklist, completion_percent: newPercent }
            : t
        )
      );
      toast.success("New checklist item added");
    } catch {
      toast.error("Failed to add checklist item");
    }
  };

  // Delete a deliverable item
  const handleDeleteChecklistItem = async (index, e) => {
    e?.stopPropagation?.();
    if (!selectedTask) return;
    const updated = checklistItems.filter((_, i) => i !== index);
    setChecklistItems(updated);

    const completedCount = updated.filter((i) => Boolean(i.completed)).length;
    const totalCount = updated.length;
    const newPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
    setTaskCompletionPercent(newPercent);
    const jsonChecklist = JSON.stringify(updated);

    try {
      await api.put(`/facilities/tasks/${selectedTask.id}`, {
        checklist_data: jsonChecklist,
        completion_percent: newPercent,
      });
      setTasks((prev) =>
        prev.map((t) =>
          t.id === selectedTask.id
            ? { ...t, checklist_data: jsonChecklist, completion_percent: newPercent }
            : t
        )
      );
      toast.success("Checklist item removed");
    } catch {
      toast.error("Failed to remove checklist item");
    }
  };

  const handleNoteChange = (index, value) => {
    setChecklistItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, note: value } : item))
    );
  };

  const handleSaveChecklistNote = async (index) => {
    if (!selectedTask) return;
    const jsonChecklist = JSON.stringify(checklistItems);
    try {
      await api.put(`/facilities/tasks/${selectedTask.id}`, {
        checklist_data: jsonChecklist,
      });
      setTasks((prev) =>
        prev.map((t) =>
          t.id === selectedTask.id ? { ...t, checklist_data: jsonChecklist } : t
        )
      );
      toast.success("Checklist comment saved");
    } catch {
      toast.error("Failed to save comment");
    }
  };

  // Save manual Progress % & Actual Hours
  const handleSaveProgress = async () => {
    if (!selectedTask) return;
    const pct = Number(taskCompletionPercent || 0);
    const nextStatus = pct >= 100 ? "COMPLETED" : pct > 0 && selectedTask.status === "ASSIGNED" ? "IN_PROGRESS" : selectedTask.status;
    setSavingProgress(true);
    try {
      await api.put(`/facilities/tasks/${selectedTask.id}`, {
        completion_percent: pct,
        status: nextStatus,
        actual_hours: actualHours !== "" ? Number(actualHours) : null,
      });
      setTasks((prev) =>
        prev.map((t) =>
          t.id === selectedTask.id
            ? { ...t, completion_percent: pct, status: nextStatus, actual_hours: actualHours !== "" ? Number(actualHours) : t.actual_hours }
            : t
        )
      );
      toast.success("Task progress saved");
    } catch {
      toast.error("Failed to save progress");
    } finally {
      setSavingProgress(false);
    }
  };

  // Delay reasons handlers
  const handleDelayChange = (index, value) => {
    const updated = [...delayReasons];
    updated[index] = value;
    setDelayReasons(updated);
  };

  const handleAddDelayReason = () => {
    setDelayReasons((prev) => [...prev, ""]);
  };

  const handleRemoveDelayReason = (index) => {
    if (delayReasons.length <= 1) {
      setDelayReasons([""]);
    } else {
      setDelayReasons((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const handleSaveDelays = async () => {
    if (!selectedTask) return;
    const cleanDelays = delayReasons.map((d) => d.trim()).filter(Boolean);
    if (isDelayReasonRequired && cleanDelays.length === 0) {
      toast.error("Reason for Delay Log is required for overdue/due tasks.");
      return;
    }

    setSaving(true);
    try {
      const jsonDelays = cleanDelays.length > 0 ? JSON.stringify(cleanDelays) : null;
      await api.put(`/facilities/tasks/${selectedTask.id}`, {
        reason_for_delay: jsonDelays,
      });
      setTasks((prev) =>
        prev.map((t) =>
          t.id === selectedTask.id ? { ...t, reason_for_delay: jsonDelays } : t
        )
      );
      toast.success("Reason for delay updated successfully");
    } catch {
      toast.error("Failed to save reason for delay");
    } finally {
      setSaving(false);
    }
  };

  // Task reassignment
  const handleReassignTask = async (e) => {
    e?.preventDefault?.();
    if (!canReassignTask) {
      toast.error("Exceptional Permission (TASK.REASSIGN) is required to reassign tasks.");
      return;
    }
    if (!selectedTask || !reassignUserId) {
      toast.error("Please select a target user for task reassignment.");
      return;
    }

    const selectedUser = usersList.find((u) => String(u.id) === String(reassignUserId));
    const newAssignedName =
      selectedUser?.full_name ||
      selectedUser?.username ||
      selectedUser?.name ||
      `User #${reassignUserId}`;

    setReassigning(true);
    try {
      await api.put(`/facilities/tasks/${selectedTask.id}`, {
        assigned_to_id: reassignUserId,
        assigned_to_name: newAssignedName,
      });
      toast.success(`Task reassigned to ${newAssignedName}`);
      setShowReassignModal(false);
      setReassignUserId("");
      fetchTasks();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to reassign task");
    } finally {
      setReassigning(false);
    }
  };

  return (
    <div className="space-y-4 max-w-7xl mx-auto px-2 sm:px-4 pb-12">
      {/* ── Task Execution Command & Filter Bar ── */}
      <div className="relative w-full" ref={dropdownRef}>
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-smoky p-3 sm:p-3.5">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Left: Back button, Icon & Title */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={handleBack}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-2xs shrink-0 cursor-pointer"
                title="Go back to previous page"
              >
                <ArrowLeft size={16} />
              </button>
              <div className="w-9 h-9 rounded-xl bg-[#0E3646] text-white flex items-center justify-center shrink-0 shadow-sm">
                <ListTodo size={18} />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-none whitespace-nowrap">
                  Assigned Task Progress
                </h1>
              </div>
            </div>

            {/* Right: Status Filter Tabs & Task Master */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden p-1 bg-slate-100 dark:bg-slate-800/60 rounded-xl">
                {[
                  { id: "ASSIGNED", label: "Assigned", count: taskStats.assigned },
                  { id: "IN_PROGRESS", label: "In Prog", count: taskStats.inProgress },
                  { id: "COMPLETED", label: "Done", count: taskStats.completed },
                  { id: "BLOCKED", label: "Blocked", count: taskStats.blocked },
                  { id: "ALL", label: "All", count: taskStats.total },
                ].map((tab) => {
                  const isActive = statusFilter === tab.id;
                  const isOpen = isDropdownOpen && isActive;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleTabClick(tab.id)}
                      className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 cursor-pointer ${
                        isActive
                          ? "bg-white dark:bg-slate-900 text-brand-900 dark:text-brand-200 shadow-2xs ring-1 ring-slate-200/80 dark:ring-slate-700"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                      }`}
                      title={`Click to view ${tab.label} tasks dropdown`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                          isActive
                            ? "bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 border border-brand-200/60 dark:border-brand-800/60"
                            : "bg-slate-200/60 dark:bg-slate-700/50 text-slate-500"
                        }`}
                      >
                        {tab.count}
                      </span>
                      <ChevronDown
                        size={12}
                        className={`transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-brand-600" : "text-slate-400"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              {isSingleTaskMode && (
                <Link
                  to="/facilities/tasks/execution"
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 transition shadow-smoky-card flex items-center gap-1.5 shrink-0"
                >
                  <Layers size={13} />
                  <span>All Tasks</span>
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* ── Dropdown Task Queue (Shown when clicking any status tab) ── */}
        {isDropdownOpen && (
          <div className="absolute left-0 right-0 top-full mt-2 z-30 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder={`Search ${statusFilter.toLowerCase().replace("_", " ")} tasks by title, property, or equipment...`}
                  className="w-full pl-9 pr-8 text-xs h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-brand-500"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  autoFocus
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsDropdownOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition"
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-3 max-h-[380px] overflow-y-auto">
              {loading ? (
                <div className="p-8 text-center text-slate-400 text-xs">Loading tasks...</div>
              ) : filteredTasks.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {filteredTasks.map((t) => {
                    const isSel = t.id === selectedTaskId;
                    const pct = Number(t.completion_percent || 0);
                    const isComplete = pct >= 100 || t.status === "COMPLETED";
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setSelectedTaskId(t.id);
                          setIsDropdownOpen(false);
                        }}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer group space-y-2 ${
                          isSel
                            ? "bg-brand-50/60 dark:bg-brand-950/30 border-brand-500 ring-1 ring-brand-500/30"
                            : "bg-white dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 hover:border-brand-400 hover:bg-slate-50/80"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate">
                            {t.task_no || `TASK-${t.id}`}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                              isComplete
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                                : pct > 0
                                  ? "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300"
                                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                            }`}
                          >
                            {pct}%
                          </span>
                        </div>
                        <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate group-hover:text-brand-600">
                          {t.task_title}
                        </h4>
                        <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                          <span className="truncate">{t.property_name || "—"}</span>
                          <span className="font-semibold uppercase shrink-0">{t.priority || "MEDIUM"}</span>
                        </div>
                        <div className="w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${isComplete ? "bg-emerald-500" : "bg-[#0E3646]"}`}
                            style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 text-center text-slate-400 text-xs">
                  No {statusFilter.toLowerCase().replace("_", " ")} tasks found.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Main Execution Workbench (Full Width) ── */}
      <div className="w-full space-y-4">
        {selectedTask ? (
          <>
            {/* ── Task Command Center Banner ── */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-smoky p-5 space-y-4">
              {/* Meta Breadcrumb Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-brand-50 text-brand-900 dark:bg-brand-950/60 dark:text-brand-300 border border-brand-200/60 dark:border-brand-800/50 inline-flex items-center gap-1.5">
                    <Building2 size={13} className="text-brand-600 dark:text-brand-400 shrink-0" />
                    <span className="truncate max-w-[220px]">{selectedTask.property_name || "Facility Site"}</span>
                  </span>
                  {selectedTask.equipment_name && (
                    <span className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60 inline-flex items-center gap-1.5 truncate max-w-[240px]">
                      <Wrench size={12} className="shrink-0" />
                      {selectedTask.equipment_name}
                    </span>
                  )}
                  {selectedTask.service_category && (
                    <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                      {String(selectedTask.service_category).replace(/_/g, " ")}
                    </span>
                  )}
                  {selectedTask.task_no && (
                    <span className="font-mono px-2 py-1 rounded-lg text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      {selectedTask.task_no}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase border ${
                      String(selectedTask.priority || "").toUpperCase() === "CRITICAL" ||
                      String(selectedTask.priority || "").toUpperCase() === "HIGH"
                        ? "bg-rose-50 text-rose-700 border-rose-200/80"
                        : String(selectedTask.priority || "").toUpperCase() === "MEDIUM"
                          ? "bg-amber-50 text-amber-700 border-amber-200/80"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                    }`}
                  >
                    {selectedTask.priority || "MEDIUM"}
                  </span>
                  {isDelayReasonRequired && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1 animate-pulse">
                      <AlertTriangle size={12} /> Overdue / Due
                    </span>
                  )}
                </div>
              </div>

              {/* Main Task Title & Progress Gauge */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 space-y-2 flex-1">
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-snug">
                    {selectedTask.task_title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-600 dark:text-slate-400 pt-1">
                    {/* Target Schedule Window */}
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60">
                      <Calendar size={13} className="text-sky-500" />
                      <span className="font-semibold text-slate-500">Target:</span>
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {selectedTask.start_date ? new Date(String(selectedTask.start_date).split("T")[0]).toLocaleDateString() : "—"} → {selectedTask.end_date ? new Date(String(selectedTask.end_date).split("T")[0]).toLocaleDateString() : "—"}
                      </span>
                    </div>

                    {/* Assignee + Reassign */}
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60">
                      <User size={13} className="text-slate-400" />
                      <span className="font-semibold text-slate-500">Assignee:</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {selectedTask.assigned_to_name || "Unassigned"}
                      </span>
                      {canReassignTask && (
                        <button
                          type="button"
                          onClick={() => setShowReassignModal(true)}
                          className="ml-1 px-2 py-0.5 rounded text-[11px] font-bold border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-900 hover:text-white transition-colors inline-flex items-center gap-1"
                        >
                          <UserCheck size={11} /> Reassign
                        </button>
                      )}
                    </div>

                    {/* Quick Status Dropdown */}
                    <div className="flex items-center gap-1.5 ml-auto">
                      <span className="text-slate-400 font-medium">Status:</span>
                      <select
                        value={selectedTask.status || "ASSIGNED"}
                        onChange={(e) => handleUpdateStatus(e.target.value)}
                        className="text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 px-2.5 py-1 cursor-pointer focus:ring-1 focus:ring-brand-500"
                      >
                        <option value="ASSIGNED">ASSIGNED</option>
                        <option value="PENDING">PENDING</option>
                        <option value="IN_PROGRESS">IN PROGRESS</option>
                        <option value="COMPLETED">COMPLETED</option>
                        <option value="BLOCKED">BLOCKED</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 bg-gradient-to-b from-slate-900 to-slate-950 p-3 sm:p-3.5 rounded-2xl border border-slate-800 shadow-xl flex flex-col items-center w-full md:w-auto">
                  <CarOdometerGauge value={taskCompletionPercent} label="TASK COMPLETION GAUGE" size="md" />
                </div>
              </div>

              {/* Indicators Row */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold border ${
                    checklistItems.length > 0
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800/60"
                      : "bg-slate-50 text-slate-500 border-slate-200/80 dark:bg-slate-800/40 dark:text-slate-400 dark:border-slate-700"
                  }`}
                >
                  <CheckCircle2 size={13} className={checklistItems.length > 0 ? "text-emerald-600" : "text-slate-400"} />
                  <span>
                    {checklistItems.length > 0
                      ? `${checklistItems.length} Deliverable Item${checklistItems.length > 1 ? "s" : ""} Added (${checklistItems.filter((i) => i.completed).length} completed)`
                      : "No deliverable items added"}
                  </span>
                </div>

                {(() => {
                  const commentsCount = checklistItems.filter((i) => i.note && i.note.trim()).length;
                  return (
                    <div
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold border ${
                        commentsCount > 0
                          ? "bg-blue-50 text-blue-800 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-200 dark:border-blue-800/60"
                          : "bg-slate-50 text-slate-500 border-slate-200/80 dark:bg-slate-800/40 dark:text-slate-400 dark:border-slate-700"
                      }`}
                    >
                      <MessageSquare size={13} className={commentsCount > 0 ? "text-blue-600" : "text-slate-400"} />
                      <span>
                        {commentsCount > 0
                          ? `${commentsCount} Checklist Comment${commentsCount > 1 ? "s" : ""} Entered`
                          : "No comments entered on checklist"}
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* Action Toolbar */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setShowAttach(true)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-all flex items-center gap-1.5 shadow-smoky-card cursor-pointer"
                >
                  <Paperclip size={13} /> Add Attachment
                </button>
              </div>
            </div>

            {/* ── Scope Checklist & Deliverables Card ── */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-smoky p-5 space-y-3.5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800/80">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-200/60 dark:border-emerald-800/60 shadow-2xs">
                    <CheckCircle2 size={16} />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-none">
                    Scope Checklist &amp; Deliverables
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                    {checklistItems.filter((i) => i.completed).length} / {checklistItems.length} Done ({taskCompletionPercent}%)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddDeliverable(!showAddDeliverable)}
                    className="px-2.5 py-1 rounded-xl text-xs font-semibold text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/50 hover:bg-brand-100 border border-brand-200/60 dark:border-brand-800/60 flex items-center gap-1 transition-all cursor-pointer"
                  >
                    <Plus size={13} /> Add Item
                  </button>
                </div>
              </div>

              {showAddDeliverable && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Enter new checklist item or work step..."
                    className="input flex-1 h-8 text-xs rounded-lg border-slate-200 dark:border-slate-700"
                    value={newDeliverableText}
                    onChange={(e) => setNewDeliverableText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleAddChecklistItem();
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleAddChecklistItem}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0E3646] text-white hover:bg-[#164356] transition shrink-0 cursor-pointer"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddDeliverable(false);
                      setNewDeliverableText("");
                    }}
                    className="p-1 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {checklistItems.length > 0 ? (
                  checklistItems.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      className={`p-3 rounded-xl border transition-all ${
                        item.completed
                          ? "bg-emerald-50/40 border-emerald-200/80 dark:bg-emerald-950/20 dark:border-emerald-800/50"
                          : "bg-slate-50/50 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-700/60 hover:bg-white dark:hover:bg-slate-800"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div
                          onClick={() => handleToggleChecklist(idx)}
                          className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer"
                        >
                          <button
                            type="button"
                            className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold transition-all ${
                              item.completed
                                ? "bg-emerald-500 text-white shadow-2xs"
                                : "border-2 border-slate-300 dark:border-slate-600 hover:border-emerald-500 text-transparent"
                            }`}
                          >
                            ✓
                          </button>
                          <span className="text-[11px] font-bold text-slate-400 shrink-0">#{idx + 1}</span>
                          <span
                            className={`text-xs sm:text-sm font-medium truncate ${
                              item.completed
                                ? "line-through text-slate-400 dark:text-slate-500"
                                : "text-slate-800 dark:text-slate-100"
                            }`}
                          >
                            {item.text}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase shrink-0 border ${
                              item.completed
                                ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                                : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                            }`}
                          >
                            {item.completed ? "COMPLETED" : "PENDING"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setExpandedNoteIdx(expandedNoteIdx === idx ? null : idx)}
                            className={`p-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                              item.note || expandedNoteIdx === idx
                                ? "text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/50"
                                : "text-slate-400 hover:text-slate-600"
                            }`}
                            title={item.note ? `Note: ${item.note}` : "Add item note"}
                          >
                            <MessageSquare size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteChecklistItem(idx, e)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                            title="Delete item"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {expandedNoteIdx === idx && (
                        <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="Item specification or verification note..."
                            value={item.note || ""}
                            onChange={(e) => handleNoteChange(idx, e.target.value)}
                            onBlur={() => handleSaveChecklistNote(idx)}
                            className="input flex-1 h-7 text-xs rounded-lg border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveChecklistNote(idx)}
                            className="px-2 py-1 rounded text-[11px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-brand-600 hover:text-white transition cursor-pointer"
                          >
                            Save
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="text-center py-6 text-slate-400 text-xs italic">
                    No scope checklist items defined. Click &quot;+ Add Item&quot; above to add deliverables.
                  </div>
                )}
              </div>
            </div>

            {/* ── Bottom Execution Records Split (2 Columns) ── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
              {/* Column 1: Progress & Actual Hours */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-smoky p-4 sm:p-5 flex flex-col justify-between h-full">
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800/80">
                    <div>
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-none">
                        Progress &amp; Effort Update
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Adjust completion % and log actual hours worked
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleSaveProgress}
                      disabled={savingProgress}
                      className="px-3 py-1 rounded-xl text-xs font-semibold bg-[#0E3646] hover:bg-[#164356] text-white transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                    >
                      {savingProgress ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                      <span>{savingProgress ? "Saving..." : "Save Progress"}</span>
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="flex justify-between font-semibold mb-1">
                        <span>Completion Percentage</span>
                        <span className="font-mono font-bold text-emerald-600">{taskCompletionPercent}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={taskCompletionPercent}
                        onChange={(e) => setTaskCompletionPercent(Number(e.target.value))}
                        className="w-full accent-emerald-600"
                      />
                      <div className="flex gap-1.5 mt-1.5">
                        {[0, 25, 50, 75, 100].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setTaskCompletionPercent(pct)}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              taskCompletionPercent === pct
                                ? "bg-emerald-600 text-white border-emerald-600"
                                : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold mb-1">Actual Hours Spent</label>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={actualHours}
                        onChange={(e) => setActualHours(e.target.value)}
                        placeholder={selectedTask.estimated_hours ? `Estimated: ${selectedTask.estimated_hours} hrs` : "e.g. 2.5"}
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Column 2: Reason for Delay Log */}
              <div
                className={`bg-white dark:bg-slate-900 border rounded-2xl shadow-smoky p-4 sm:p-5 flex flex-col justify-between h-full ${
                  isDelayReasonRequired
                    ? "border-rose-300 dark:border-rose-800"
                    : "border-slate-200/90 dark:border-slate-800"
                }`}
              >
                <div className="space-y-3 flex-1">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800/80">
                    <div className="flex items-center gap-2">
                      <AlertTriangle size={15} className={isDelayReasonRequired ? "text-rose-500" : "text-amber-500"} />
                      <div>
                        <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-none">
                          Reason for Delay Log {isDelayReasonRequired && <span className="text-rose-500">*</span>}
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Record site blockers, parts delays, or access issues
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleAddDelayReason}
                        className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                      >
                        <Plus size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveDelays}
                        disabled={saving}
                        className="px-3 py-1 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-brand-600 hover:text-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 transition-all flex items-center gap-1"
                      >
                        {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                        <span>Save Log</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 max-h-[140px] overflow-y-auto pr-1">
                    {delayReasons.map((reason, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={reason}
                          onChange={(e) => handleDelayChange(idx, e.target.value)}
                          placeholder="Describe delay or blocker..."
                          className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs"
                        />
                        {delayReasons.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveDelayReason(idx)}
                            className="p-1.5 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 animate-pulse"
              >
                <div className="h-4 w-20 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-5 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="h-3 w-1/2 bg-slate-100 dark:bg-slate-800 rounded" />
                <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full" />
              </div>
            ))}
          </div>
        ) : filteredTasks.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {filteredTasks.map((t) => {
              const pct = Number(t.completion_percent || 0);
              const st = String(t.status || "ASSIGNED").toUpperCase();
              const isComplete = pct >= 100 || st === "COMPLETED";
              const pri = String(t.priority || "MEDIUM").toUpperCase();
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTaskId(t.id)}
                  className="text-left bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 hover:border-brand-500 hover:shadow-sm rounded-xl p-3 transition-all space-y-2 group cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 truncate">
                      {t.task_no || `TASK-${t.id}`}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                        isComplete
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : st === "IN_PROGRESS"
                            ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            : st === "BLOCKED"
                              ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                              : "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                      }`}
                    >
                      {st.replace("_", " ")}
                    </span>
                  </div>

                  <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate group-hover:text-brand-700 dark:group-hover:text-brand-300">
                    {t.task_title}
                  </h3>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="truncate">{t.property_name || "Facility Site"}</span>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-200 shrink-0">{pct}%</span>
                  </div>

                  <div className="w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isComplete ? "bg-emerald-500" : "bg-[#0E3646] dark:bg-brand-500"}`}
                      style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className={pri === "CRITICAL" || pri === "HIGH" ? "text-rose-600 font-semibold" : ""}>{pri}</span>
                    {t.end_date && <span className="font-mono">{String(t.end_date).slice(0, 10)}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 sm:p-14 text-center space-y-4">
            <svg viewBox="0 0 120 84" className="w-28 h-20 mx-auto" fill="none" aria-hidden="true">
              <rect x="26" y="10" width="68" height="64" rx="10" className="fill-slate-50 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="2" />
              <rect x="44" y="4" width="32" height="12" rx="4" className="fill-brand-100 dark:fill-brand-900 stroke-brand-500" strokeWidth="1.5" />
              <circle cx="44" cy="34" r="5" className="fill-emerald-100 stroke-emerald-500" strokeWidth="1.5" />
              <line x1="54" y1="34" x2="80" y2="34" className="stroke-slate-300 dark:stroke-slate-600" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="44" cy="52" r="5" className="fill-emerald-100 stroke-emerald-500" strokeWidth="1.5" />
              <line x1="54" y1="52" x2="74" y2="52" className="stroke-slate-300 dark:stroke-slate-600" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {tasks.length === 0 ? "You're All Caught Up" : `No ${statusFilter.toLowerCase().replace("_", " ")} tasks`}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {tasks.length === 0
                  ? "You currently have no assigned tasks in your queue. Once a supervisor assigns a service task to you, it will appear here."
                  : "Try switching to another status tab above or clearing your search filter."}
              </p>
            </div>
            {tasks.length > 0 && statusFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("ALL");
                  setSearchTerm("");
                }}
                className="btn btn-primary text-xs px-4 py-2"
              >
                Show All Tasks ({tasks.length})
              </button>
            )}
          </div>
        )}
      </div>

      {/* Attachments Modal */}
      {showAttach && selectedTask && (
        <DocumentAttachmentsModal
          open={showAttach}
          onClose={() => setShowAttach(false)}
          docType="FM_TASK"
          docId={selectedTask.id}
        />
      )}

      {/* Reassign Modal */}
      {showReassignModal && selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Lock size={15} className="text-brand-600" />
                Reassign Task
              </h3>
              <button type="button" onClick={() => setShowReassignModal(false)} className="text-slate-400 hover:text-slate-600">
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Select New Assignee</label>
              <select
                value={reassignUserId}
                onChange={(e) => setReassignUserId(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs"
              >
                <option value="">-- Choose User --</option>
                {usersList.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name || u.username || u.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowReassignModal(false)} className="btn btn-secondary text-xs px-4 py-2">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReassignTask}
                disabled={reassigning}
                className="btn btn-primary text-xs px-4 py-2"
              >
                {reassigning ? "Reassigning..." : "Confirm Reassign"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
