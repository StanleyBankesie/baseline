import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  RefreshCw,
  Search,
  Sparkles,
  Wrench,
  Building2,
  User,
  Plus,
  X,
  ArrowRight,
  Layers,
  TicketCheck,
  GripVertical,
  UserCheck,
  CheckSquare,
} from "lucide-react";
import { api } from "../../../../api/client.js";
import { toast } from "react-toastify";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

const PRIORITY_BADGE = {
  EMERGENCY: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-800",
  CRITICAL: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-800",
  URGENT: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-800",
  HIGH: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  MEDIUM: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800",
  LOW: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700",
};

const HARD_CATEGORIES = [
  { value: "HVAC_AIR_CONDITIONING", label: "HVAC & Air Conditioning" },
  { value: "ELECTRICAL", label: "Electrical & Power Systems" },
  { value: "PLUMBING", label: "Plumbing & Water Systems" },
  { value: "GENERATOR_POWER", label: "Generators & Backup Power" },
  { value: "FIRE_SAFETY_SYSTEMS", label: "Fire Safety & Suppression" },
  { value: "ELEVATORS_LIFTS", label: "Elevators & Lifts" },
  { value: "BUILDING_FABRIC", label: "Building Fabric & Civil" },
  { value: "GENERAL_ENGINEERING", label: "General Engineering" },
];

const SOFT_DEFAULT_CATEGORIES = [
  { value: "JANITORIAL", label: "Janitorial & Cleaning" },
  { value: "SECURITY_PATROL", label: "Security Patrol" },
  { value: "PEST_CONTROL", label: "Pest Control" },
  { value: "WASTE_MANAGEMENT", label: "Waste Management" },
  { value: "LANDSCAPING", label: "Landscaping & Grounds" },
  { value: "CONCIERGE_FRONTDESK", label: "Concierge & Front Desk" },
  { value: "GENERAL_FACILITIES", label: "General Site Operation" },
];

const todayStr = () => new Date().toISOString().slice(0, 10);

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function buildInitialAssignmentForm(ticket = null, person = null, defaultType = "SOFT") {
  return {
    service_type: defaultType,
    source_ticket_id: ticket?.id || null,
    source_ticket_no: ticket?.ticket_no || "",
    assignee_key: person?.key || "",
    assignee_name: person?.name || "",
    assignee_user_id: person?.user_id || "",
    assignee_personnel_id: person?.personnel_id || "",
    property_id: ticket?.property_id ? String(ticket.property_id) : "",
    priority: ticket?.priority ? String(ticket.priority).toUpperCase() : "MEDIUM",
    // Soft fields
    soft_category: ticket?.service_line || "",
    title: ticket ? (ticket.subject || `Service Request #${ticket.ticket_no}`) : "",
    shift: "MORNING",
    scheduled_date: todayStr(),
    // Hard fields
    hard_category: "GENERAL_ENGINEERING",
    equipment_id: "",
    equipment_name: "",
    task_title: ticket ? `${ticket.subject || `Service Request #${ticket.ticket_no}`}` : "",
    start_date: todayStr(),
    end_date: todayStr(),
    estimated_hours: 2,
    // Checklist & Shared instructions
    checklist_template_id: "",
    checklist_items: [],
    description: ticket
      ? `[Ticket #${ticket.ticket_no}] ${ticket.subject || ""}${ticket.description ? ` — ${ticket.description}` : ""}`.trim()
      : "",
  };
}

export default function FMServiceDispatchKanbanPage() {
  const navigate = useNavigate();

  // Board data
  const [tickets, setTickets] = useState([]);
  const [softTasks, setSoftTasks] = useState([]);
  const [hardTasks, setHardTasks] = useState([]);
  const [sessionAssignedTasks, setSessionAssignedTasks] = useState([]);
  const [activeSection, setActiveSection] = useState("KANBAN");
  const [tableServiceFilter, setTableServiceFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);

  // Reference data
  const [properties, setProperties] = useState([]);
  const [users, setUsers] = useState([]);
  const [setupPersonnel, setSetupPersonnel] = useState([]);
  const [setupCategories, setSetupCategories] = useState([]);
  const [setupShifts, setSetupShifts] = useState([]);
  const [equipmentList, setEquipmentList] = useState([]);
  const [checklists, setChecklists] = useState([]);

  // Filters & Drag state
  const [searchTerm, setSearchTerm] = useState("");
  const [propertyFilter, setPropertyFilter] = useState("");
  const [personFilter, setPersonFilter] = useState("");
  const [draggedTicket, setDraggedTicket] = useState(null);
  const [dragOverPersonKey, setDragOverPersonKey] = useState("");

  // Unified Assignment Modal
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState(() => buildInitialAssignmentForm());
  const [submitting, setSubmitting] = useState(false);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, sRes, hRes] = await Promise.all([
        api.get("/facilities/helpdesk/tickets").catch(() => ({ data: { data: [] } })),
        api.get("/facilities/soft-tasks").catch(() => ({ data: { data: [] } })),
        api.get("/facilities/tasks").catch(() => ({ data: { data: [] } })),
      ]);
      setTickets(tRes.data?.data || []);
      setSoftTasks(sRes.data?.data || []);
      setHardTasks(hRes.data?.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReferences = useCallback(async () => {
    const [pRes, uRes, persRes, catRes, shiftRes, eqRes, chkRes] = await Promise.all([
      api.get("/facilities/properties").catch(() => ({ data: { data: [] } })),
      api.get("/admin/users").catch(() => ({ data: [] })),
      api.get("/facilities/setup/personnel").catch(() => ({ data: { data: [] } })),
      api.get("/facilities/setup/categories").catch(() => ({ data: { data: [] } })),
      api.get("/facilities/setup/shifts").catch(() => ({ data: { data: [] } })),
      api.get("/maintenance/equipment").catch(() => ({ data: { items: [] } })),
      api.get("/facilities/checklists/templates").catch(() => ({ data: { data: [] } })),
    ]);

    setProperties(pRes.data?.data || []);
    const rawU = uRes.data;
    const uList =
      rawU?.data?.items ||
      rawU?.items ||
      rawU?.users ||
      (Array.isArray(rawU?.data) ? rawU.data : []) ||
      (Array.isArray(rawU) ? rawU : []);
    setUsers(Array.isArray(uList) ? uList : []);
    setSetupPersonnel(persRes.data?.data || []);
    setSetupCategories(catRes.data?.data || []);
    setSetupShifts(shiftRes.data?.data || []);
    setEquipmentList(eqRes.data?.items || eqRes.data?.data || []);
    setChecklists(chkRes.data?.data || []);
  }, []);

  useEffect(() => {
    loadBoard();
    loadReferences();
  }, [loadBoard, loadReferences]);

  // Build unified list of individuals (Service Personnel + System Users)
  const individuals = useMemo(() => {
    const map = new Map();
    setupPersonnel.forEach((p) => {
      const name = (p.name || "").trim();
      if (!name) return;
      const key = p.employee_id ? `user:${p.employee_id}` : `pers:${p.id}`;
      map.set(key, {
        key,
        name,
        role: p.category || "Service Personnel",
        user_id: p.employee_id ? String(p.employee_id) : "",
        personnel_id: String(p.id),
      });
    });
    users.forEach((u) => {
      const key = `user:${u.id}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: u.full_name || u.username || u.name || `User #${u.id}`,
          role: u.role_name || "Technician / Staff",
          user_id: String(u.id),
          personnel_id: "",
        });
      }
    });
    const list = Array.from(map.values());
    if (!personFilter.trim()) return list;
    const q = personFilter.trim().toLowerCase();
    return list.filter((p) => `${p.name} ${p.role}`.toLowerCase().includes(q));
  }, [setupPersonnel, users, personFilter]);

  const matchesFilters = useCallback(
    (item, textFields = []) => {
      if (propertyFilter && String(item.property_id || "") !== String(propertyFilter)) {
        return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const hay = textFields.filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    },
    [propertyFilter, searchTerm]
  );

  const approvedTickets = useMemo(() => {
    return tickets.filter(
      (t) =>
        String(t.status || "").toUpperCase() === "APPROVED" &&
        !t.work_order_id &&
        !t.assigned_to_user_id &&
        !t.assigned_to_name &&
        matchesFilters(t, [t.ticket_no, t.subject, t.description, t.property_name, t.service_line, t.requester_name])
    );
  }, [tickets, matchesFilters]);

  // Group only newly dispatched tasks in this session by individual
  const tasksByPersonKey = useMemo(() => {
    const grouped = {};
    individuals.forEach((ind) => {
      grouped[ind.key] = [];
    });

    sessionAssignedTasks.forEach((t) => {
      if (!matchesFilters(t, [t._title, t._desc, t.property_name, t.assigned_to_name])) return;
      if (t.assignee_key && grouped[t.assignee_key]) {
        grouped[t.assignee_key].push(t);
      }
    });

    return grouped;
  }, [individuals, sessionAssignedTasks, matchesFilters]);

  const allAssignedTasks = useMemo(() => {
    const soft = softTasks.map((t) => ({
      id: `soft-${t.id}`,
      kind: "SOFT",
      title: t.task_category?.replace(/_/g, " ") || "Soft Service Task",
      subtitle: t.description || "",
      assignee: t.assigned_to_name || "Unassigned",
      property_id: t.property_id,
      property_name: t.property_name || "—",
      priority: t.priority || "MEDIUM",
      schedule: t.scheduled_date ? String(t.scheduled_date).slice(0, 10) : "—",
      status: t.status || "ASSIGNED",
    }));
    const hard = hardTasks.map((t) => ({
      id: `hard-${t.id}`,
      kind: "HARD",
      title: t.task_title || "Hard Service Work Order",
      subtitle: t.equipment_name ? `${t.equipment_name}${t.task_description ? ` • ${t.task_description}` : ""}` : (t.task_description || ""),
      assignee: t.assigned_to_name || "Unassigned",
      property_id: t.property_id,
      property_name: t.property_name || "—",
      priority: t.priority || "MEDIUM",
      schedule: t.end_date ? String(t.end_date).slice(0, 10) : (t.start_date ? String(t.start_date).slice(0, 10) : "—"),
      status: t.status || "ASSIGNED",
    }));

    return [...soft, ...hard].filter((row) => {
      if (tableServiceFilter !== "ALL" && row.kind !== tableServiceFilter) return false;
      return matchesFilters(row, [row.title, row.subtitle, row.assignee, row.property_name, row.status]);
    });
  }, [softTasks, hardTasks, tableServiceFilter, matchesFilters]);

  const openAssignModal = (ticket = null, person = null, serviceType = "SOFT") => {
    setAssignForm(buildInitialAssignmentForm(ticket, person, serviceType));
    setShowAssignModal(true);
  };

  const handleDropOnPerson = (person) => {
    setDragOverPersonKey("");
    if (!draggedTicket) return;
    openAssignModal(draggedTicket, person, "SOFT");
    setDraggedTicket(null);
  };

  const handleSelectAssignee = (key) => {
    const person = individuals.find((p) => p.key === key);
    setAssignForm((prev) => ({
      ...prev,
      assignee_key: key,
      assignee_name: person?.name || "",
      assignee_user_id: person?.user_id || "",
      assignee_personnel_id: person?.personnel_id || "",
    }));
  };

  const handleSelectEquipment = (eqId) => {
    const eq = equipmentList.find((x) => String(x.id) === String(eqId));
    if (!eq) {
      setAssignForm((p) => ({ ...p, equipment_id: "", equipment_name: "" }));
      return;
    }
    setAssignForm((p) => ({
      ...p,
      equipment_id: String(eq.id),
      equipment_name: eq.equipment_name || "",
      property_id: eq.property_id ? String(eq.property_id) : p.property_id,
      task_title: p.task_title || `Service: ${eq.equipment_name}`,
    }));
  };

  const handleSubmitAssignment = async (e) => {
    e.preventDefault();
    if (!assignForm.assignee_key || !assignForm.assignee_name) {
      toast.warn("Please select an individual to assign this service to.");
      return;
    }
    if (!assignForm.property_id) {
      toast.warn("Please select a property.");
      return;
    }

    setSubmitting(true);
    try {
      const rawChecklist = (assignForm.checklist_items || [])
        .map((item) => String(item || "").trim())
        .filter(Boolean);

      const descText = assignForm.description?.trim() || "";
      const fallbackTitle =
        assignForm.service_type === "SOFT"
          ? assignForm.title?.trim() || assignForm.soft_category?.replace(/_/g, " ") || "Daily Soft Service Task"
          : assignForm.task_title?.trim() || "Hard Service Work Order";

      const scopeItems = [...rawChecklist];
      if (scopeItems.length === 0) {
        if (descText) scopeItems.push(descText);
        else if (fallbackTitle) scopeItems.push(fallbackTitle);
      }

      const checklistPayload = scopeItems.map((s) => ({
        item_text: s,
        text: s,
        completed: false,
        checked: false,
        notes: "",
      }));

      if (assignForm.service_type === "SOFT") {
        if (!assignForm.soft_category) {
          toast.warn("Please select a Soft Service category.");
          setSubmitting(false);
          return;
        }
        const assigneeObj = {
          name: assignForm.assignee_name,
          user_id: assignForm.assignee_user_id || null,
          personnel_id: assignForm.assignee_personnel_id || null,
        };
        const res = await api.post("/facilities/soft-tasks", {
          property_id: assignForm.property_id,
          task_category: assignForm.soft_category,
          title: fallbackTitle,
          priority: assignForm.priority || "MEDIUM",
          shift: assignForm.shift || "MORNING",
          description: descText || scopeItems.map((it, idx) => `${idx + 1}. ${it}`).join("\n"),
          assignees: [assigneeObj],
          assigned_to_name: assignForm.assignee_name,
          assigned_to_user_id: assignForm.assignee_user_id || null,
          checklist_template_id: assignForm.checklist_template_id || null,
          status: "ASSIGNED",
          scheduled_dates: [assignForm.scheduled_date || todayStr()],
          scheduled_date: assignForm.scheduled_date || todayStr(),
          checklist_data: checklistPayload,
        });
        const createdId = res.data?.data?.id || res.data?.id || null;
        if (assignForm.source_ticket_id) {
          await api.put(`/facilities/helpdesk/tickets/${assignForm.source_ticket_id}`, {
            status: "ASSIGNED",
            assigned_to_name: assignForm.assignee_name,
            assigned_to_user_id: assignForm.assignee_user_id || null,
            ...(createdId ? { work_order_id: createdId } : {}),
          }).catch(() => {});
        }
        const propName = properties.find((p) => String(p.id) === String(assignForm.property_id))?.property_name || "";
        setSessionAssignedTasks((prev) => [
          {
            id: createdId || Date.now(),
            assignee_key: assignForm.assignee_key,
            assigned_to_name: assignForm.assignee_name,
            property_id: assignForm.property_id,
            property_name: propName,
            priority: assignForm.priority || "MEDIUM",
            status: "ASSIGNED",
            _kind: "SOFT",
            _title: fallbackTitle,
            _desc: assignForm.description,
            _date: assignForm.scheduled_date || todayStr(),
          },
          ...prev,
        ]);
        toast.success(`Soft Service task assigned to ${assignForm.assignee_name}!`);
      } else {
        if (!assignForm.equipment_id) {
          toast.warn("Please select an Asset / Equipment.");
          setSubmitting(false);
          return;
        }
        if (!assignForm.task_title.trim()) {
          toast.warn("Please enter a Task Title for the Hard Service work order.");
          setSubmitting(false);
          return;
        }
        const desc = descText || assignForm.task_title.trim();
        const res = await api.post("/facilities/tasks", {
          property_id: assignForm.property_id || null,
          equipment_id: assignForm.equipment_id ? Number(assignForm.equipment_id) : null,
          equipment_name: assignForm.equipment_name || null,
          service_category: assignForm.hard_category,
          task_title: assignForm.task_title.trim(),
          task_description: desc,
          checklist_data: checklistPayload,
          assigned_to_id: assignForm.assignee_user_id || null,
          assigned_to_name: assignForm.assignee_name,
          priority: assignForm.priority || "MEDIUM",
          status: "ASSIGNED",
          start_date: assignForm.start_date || null,
          end_date: assignForm.end_date || null,
          estimated_hours: assignForm.estimated_hours || 2,
        });
        const createdId = res.data?.data?.id || res.data?.id || null;
        if (assignForm.source_ticket_id) {
          await api.put(`/facilities/helpdesk/tickets/${assignForm.source_ticket_id}`, {
            status: "ASSIGNED",
            assigned_to_name: assignForm.assignee_name,
            assigned_to_user_id: assignForm.assignee_user_id || null,
            ...(createdId ? { work_order_id: createdId } : {}),
          }).catch(() => {});
        }
        const propName = properties.find((p) => String(p.id) === String(assignForm.property_id))?.property_name || "";
        setSessionAssignedTasks((prev) => [
          {
            id: createdId || Date.now(),
            assignee_key: assignForm.assignee_key,
            assigned_to_name: assignForm.assignee_name,
            property_id: assignForm.property_id,
            property_name: propName,
            priority: assignForm.priority || "MEDIUM",
            status: "ASSIGNED",
            _kind: "HARD",
            _title: assignForm.task_title.trim(),
            _desc: desc,
            _date: assignForm.end_date || assignForm.start_date || todayStr(),
          },
          ...prev,
        ]);
        toast.success(`Hard Service work order assigned to ${assignForm.assignee_name}!`);
      }

      setShowAssignModal(false);
      await loadBoard();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to assign service");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-[1600px] mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <ArrowLeft size={14} /> Back
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Service Dispatch and Assignment
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Drag an approved helpdesk ticket onto any individual column to specify the service type (Soft or Hard) and work details.
            </p>
          </div>
        </div>
      </div>

      {/* Section Switcher */}
      <div className="flex items-center justify-start">
        <div className="inline-flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
          {[
            { key: "KANBAN", label: "Dispatch Kanban" },
            { key: "ASSIGNED_TASKS", label: `All Assigned Tasks (${allAssignedTasks.length})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveSection(tab.key)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                activeSection === tab.key
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Kanban Workspace: Approved Tickets (Left) + Individual Assignee Columns (Horizontal Board) */}
      {activeSection === "KANBAN" && (
      <div className="flex flex-col lg:flex-row gap-4 items-stretch">
        {/* Left Column: Approved Tickets */}
        <div className="w-full lg:w-80 shrink-0 bg-slate-50/90 dark:bg-slate-900/80 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[76vh]">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-emerald-50/80 dark:bg-emerald-950/40 rounded-t-2xl">
            <div className="flex items-center gap-2">
              <TicketCheck size={16} className="text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-200">
                Approved Tickets
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-600 text-white">
              {approvedTickets.length}
            </span>
          </div>

          <div className="p-3 space-y-3 overflow-y-auto flex-1">
            {loading ? (
              <p className="text-xs text-slate-400 text-center py-8">Loading approved tickets...</p>
            ) : approvedTickets.length === 0 ? (
              <div className="text-center py-8 px-3">
                <p className="text-xs text-slate-400 italic">No approved helpdesk tickets waiting for dispatch.</p>
                <Link to="/facilities/helpdesk" className="text-[11px] text-emerald-600 hover:underline mt-1 inline-block">
                  Open FM Helpdesk →
                </Link>
              </div>
            ) : (
              approvedTickets.map((t) => (
                <div
                  key={t.id}
                  draggable
                  onDragStart={() => setDraggedTicket(t)}
                  onDragEnd={() => {
                    setDraggedTicket(null);
                    setDragOverPersonKey("");
                  }}
                  className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all cursor-grab active:cursor-grabbing space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <GripVertical size={13} className="text-slate-300" />
                      <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                        #{t.ticket_no}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        PRIORITY_BADGE[String(t.priority || "MEDIUM").toUpperCase()] || PRIORITY_BADGE.MEDIUM
                      }`}
                    >
                      {t.priority || "MEDIUM"}
                    </span>
                  </div>

                  <h4 className="text-xs font-bold text-slate-800 dark:text-white line-clamp-2">
                    {t.subject || t.description || "Approved Service Request"}
                  </h4>
                  {t.property_name && (
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Building2 size={11} /> {t.property_name}
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400">Drag to user or</span>
                    <button
                      type="button"
                      onClick={() => openAssignModal(t, null, "SOFT")}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold"
                    >
                      Assign →
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Area: Horizontal Scrollable Individual Columns */}
        <div className="flex-1 overflow-x-auto pb-2">
          <div className="flex gap-4 items-stretch min-h-[60vh]">
            {individuals.length === 0 ? (
              <div className="flex-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-center p-10 text-xs text-slate-400">
                No individuals found matching your filter.
              </div>
            ) : (
              individuals.map((person) => {
                const personTasks = tasksByPersonKey[person.key] || [];
                const isOver = dragOverPersonKey === person.key;
                return (
                  <div
                    key={person.key}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverPersonKey(person.key);
                    }}
                    onDragLeave={() => setDragOverPersonKey("")}
                    onDrop={() => handleDropOnPerson(person)}
                    className={`w-72 shrink-0 rounded-2xl border transition-all flex flex-col max-h-[76vh] ${
                      isOver
                        ? "border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20"
                        : "border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60"
                    }`}
                  >
                    {/* Individual Column Header */}
                    <div className="px-3.5 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-t-2xl flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-brand-100 dark:bg-brand-900/40 text-brand-800 dark:text-brand-300 flex items-center justify-center text-xs font-bold shrink-0">
                          {getInitials(person.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {person.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {person.role}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {personTasks.length}
                      </span>
                    </div>

                    {/* Tasks List */}
                    <div className="p-3 space-y-2.5 overflow-y-auto flex-1">
                      {isOver && (
                        <div className="p-3 rounded-xl border-2 border-dashed border-emerald-400 text-emerald-700 dark:text-emerald-300 text-xs font-semibold text-center bg-emerald-50/70 dark:bg-emerald-950/30">
                          Drop to assign to {person.name}
                        </div>
                      )}

                      {!isOver && personTasks.length === 0 && (
                        <div className="h-full min-h-[180px] rounded-xl border border-dashed border-slate-200 dark:border-slate-700/80 bg-white/50 dark:bg-slate-900/40 flex flex-col items-center justify-center p-4 text-center gap-2.5">
                          <svg viewBox="0 0 96 44" className="w-24 h-11 opacity-85" fill="none" aria-hidden="true">
                            <rect x="2" y="8" width="32" height="24" rx="5" className="fill-emerald-50 dark:fill-emerald-950/60 stroke-emerald-500" strokeWidth="1.5" />
                            <line x1="8" y1="16" x2="26" y2="16" className="stroke-emerald-600" strokeWidth="2" strokeLinecap="round" />
                            <line x1="8" y1="22" x2="20" y2="22" className="stroke-emerald-400" strokeWidth="1.5" strokeLinecap="round" />
                            <path d="M36 18 C46 8, 54 8, 62 17" className="stroke-slate-400" strokeWidth="1.5" strokeDasharray="3 2" strokeLinecap="round" />
                            <path d="M58 17 L63 18 L62 13" className="stroke-slate-400" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            <rect x="66" y="6" width="28" height="32" rx="6" className="fill-slate-100 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600" strokeWidth="1.5" />
                            <circle cx="80" cy="17" r="5" className="fill-brand-600/20 stroke-brand-700 dark:stroke-brand-400" strokeWidth="1.5" />
                            <path d="M72 30 C72 26, 88 26, 88 30" className="stroke-brand-700 dark:stroke-brand-400" strokeWidth="1.5" strokeLinecap="round" />
                          </svg>
                          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-snug">
                            Drag a ticket here to assign to <span className="font-semibold text-slate-700 dark:text-slate-200">{person.name.split(" ")[0]}</span>
                          </p>
                        </div>
                      )}

                      {personTasks.map((t) => (
                          <div
                            key={`${t._kind}-${t.id}`}
                            className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  t._kind === "SOFT"
                                    ? "bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300 border border-teal-200 dark:border-teal-800"
                                    : "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                                }`}
                              >
                                {t._kind === "SOFT" ? "Soft Service" : "Hard Service"}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                  PRIORITY_BADGE[String(t.priority || "MEDIUM").toUpperCase()] || PRIORITY_BADGE.MEDIUM
                                }`}
                              >
                                {t.priority || "MEDIUM"}
                              </span>
                            </div>
                            <h4 className="text-xs font-bold text-slate-800 dark:text-white line-clamp-2">
                              {t._title}
                            </h4>
                            {t._desc && (
                              <p className="text-[11px] text-slate-500 line-clamp-2">{t._desc}</p>
                            )}
                            <div className="text-[10px] text-slate-400 flex items-center justify-between pt-1">
                              <span className="truncate">{t.property_name || "—"}</span>
                              <span className="font-mono">{t._date ? String(t._date).slice(0, 10) : t.status}</span>
                            </div>
                          </div>
                        ))}
                    </div>

                    {/* Quick Add Footer */}
                    <div className="p-2 border-t border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => openAssignModal(null, person, "SOFT")}
                        className="w-full py-1.5 rounded-xl text-[11px] font-semibold text-slate-500 hover:text-emerald-700 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 transition-colors flex items-center justify-center gap-1"
                      >
                        <Plus size={12} /> Assign to {person.name.split(" ")[0]}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
      )}

      {/* ── SECTION: All Assigned Tasks Table ── */}
      {activeSection === "ASSIGNED_TASKS" && (
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              All Assigned Tasks ({allAssignedTasks.length})
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Complete register of Soft &amp; Hard service tasks and their assigned individuals
            </p>
          </div>
          <div className="flex items-center gap-2">
            {["ALL", "SOFT", "HARD"].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTableServiceFilter(k)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  tableServiceFilter === k
                    ? "bg-brand-900 text-white dark:bg-brand-700"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {k === "ALL" ? "All Services" : k === "SOFT" ? "Soft Services" : "Hard Services"}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Property Filter Bar */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative flex-1 w-full">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search tasks, assignees, properties..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
            />
          </div>
          <select
            value={propertyFilter}
            onChange={(e) => setPropertyFilter(e.target.value)}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs w-full sm:w-52"
          >
            <option value="">All Properties</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>{p.property_name}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-bold uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Service Type</th>
                <th className="px-3 py-3">Task / Scope</th>
                <th className="px-3 py-3">Assigned To</th>
                <th className="px-3 py-3">Property</th>
                <th className="px-3 py-3">Priority</th>
                <th className="px-3 py-3">Scheduled / Due</th>
                <th className="px-3 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400 italic">
                    Loading assigned tasks...
                  </td>
                </tr>
              ) : allAssignedTasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400 italic">
                    No assigned tasks found matching the selected filters.
                  </td>
                </tr>
              ) : (
                allAssignedTasks.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          row.kind === "SOFT"
                            ? "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950 dark:text-teal-300 dark:border-teal-800"
                            : "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800"
                        }`}
                      >
                        {row.kind === "SOFT" ? "Soft Service" : "Hard Service"}
                      </span>
                    </td>
                    <td className="px-3 py-3 max-w-xs">
                      <div className="font-bold text-slate-800 dark:text-white truncate">{row.title}</div>
                      {row.subtitle && (
                        <div className="text-[11px] text-slate-400 truncate" title={row.subtitle}>
                          {row.subtitle}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-brand-100 dark:bg-brand-900/40 text-brand-800 dark:text-brand-300 flex items-center justify-center text-[10px] font-bold shrink-0">
                          {getInitials(row.assignee)}
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{row.assignee}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{row.property_name}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          PRIORITY_BADGE[String(row.priority || "MEDIUM").toUpperCase()] || PRIORITY_BADGE.MEDIUM
                        }`}
                      >
                        {row.priority}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-500">{row.schedule}</td>
                    <td className="px-3 py-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* ── MODAL: Unified Service Assignment (opens automatically on drop) ── */}
      {showAssignModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex justify-center items-start p-4 sm:p-6 md:p-10 animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-auto sm:my-8">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-850">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-brand-50 dark:bg-brand-900/30 text-brand-900 dark:text-brand-400 rounded-xl border border-brand-200/50 dark:border-brand-800/50">
                  <UserCheck size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Assign Service Details</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {assignForm.source_ticket_no
                      ? `Ticket #${assignForm.source_ticket_no} → ${assignForm.assignee_name || "Select Individual"}`
                      : `Dispatch work to ${assignForm.assignee_name || "an individual"}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitAssignment} className="p-6 space-y-4 text-xs">
              {/* Step 1: Identify Which Service Type */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  1. Identify Service Type <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAssignForm((p) => ({ ...p, service_type: "SOFT" }))}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                      assignForm.service_type === "SOFT"
                        ? "border-teal-500 bg-teal-50/80 dark:bg-teal-950/40 ring-2 ring-teal-500/20"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Sparkles size={16} className="text-teal-600 shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">Soft Services</div>
                      <div className="text-[10px] text-slate-500">Cleaning, security, pest, grounds</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAssignForm((p) => ({ ...p, service_type: "HARD" }))}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                      assignForm.service_type === "HARD"
                        ? "border-blue-500 bg-blue-50/80 dark:bg-blue-950/40 ring-2 ring-blue-500/20"
                        : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Wrench size={16} className="text-blue-600 shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">Hard Services</div>
                      <div className="text-[10px] text-slate-500">HVAC, electrical, plumbing, lifts</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Assignee & Property */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Assigned Individual *</label>
                  <select
                    required
                    value={assignForm.assignee_key}
                    onChange={(e) => handleSelectAssignee(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                  >
                    <option value="">-- Select Individual --</option>
                    {individuals.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.name} ({p.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Property *</label>
                  <select
                    required
                    value={assignForm.property_id}
                    onChange={(e) => setAssignForm((p) => ({ ...p, property_id: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                  >
                    <option value="">-- Choose Property --</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>{p.property_name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dynamic Service Fields */}
              {assignForm.service_type === "SOFT" ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Soft Service Category *</label>
                      <select
                        required
                        value={assignForm.soft_category}
                        onChange={(e) => setAssignForm((p) => ({ ...p, soft_category: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                      >
                        <option value="">-- Choose Category --</option>
                        {setupCategories.length > 0
                          ? setupCategories.map((c) => (
                              <option key={c.id} value={c.category_code || c.category_name}>
                                {c.category_name}
                              </option>
                            ))
                          : SOFT_DEFAULT_CATEGORIES.map((c) => (
                              <option key={c.value} value={c.value}>{c.label}</option>
                            ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Shift</label>
                      <select
                        value={assignForm.shift}
                        onChange={(e) => setAssignForm((p) => ({ ...p, shift: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                      >
                        {setupShifts.length > 0 ? (
                          setupShifts.map((s) => (
                            <option key={s.id} value={s.code || s.name.toUpperCase().replace(/\s+/g, "_")}>
                              {s.name}
                            </option>
                          ))
                        ) : (
                          <>
                            <option value="MORNING">Morning</option>
                            <option value="AFTERNOON">Afternoon</option>
                            <option value="NIGHT">Night</option>
                            <option value="ALL_DAY">Full Day</option>
                          </>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Scheduled Date</label>
                      <AntDateTimeInput
                        type="date"
                        value={assignForm.scheduled_date}
                        onChange={(e) => setAssignForm((p) => ({ ...p, scheduled_date: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Task Title</label>
                    <input
                      type="text"
                      value={assignForm.title}
                      onChange={(e) => setAssignForm((p) => ({ ...p, title: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                      placeholder="e.g. Ground Floor AC & Lobby Cleaning"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Hard Service Category *</label>
                      <select
                        required
                        value={assignForm.hard_category}
                        onChange={(e) => setAssignForm((p) => ({ ...p, hard_category: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                      >
                        {HARD_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">
                        Asset / Equipment <span className="text-rose-500">*</span>
                      </label>
                      <select
                        required
                        value={assignForm.equipment_id}
                        onChange={(e) => handleSelectEquipment(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                      >
                        <option value="">-- Choose Equipment --</option>
                        {equipmentList.map((eq) => (
                          <option key={eq.id} value={String(eq.id)}>
                            {eq.equipment_code ? `[${eq.equipment_code}] ` : ""}{eq.equipment_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1">Work Order Title *</label>
                    <input
                      type="text"
                      required
                      value={assignForm.task_title}
                      onChange={(e) => setAssignForm((p) => ({ ...p, task_title: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                      placeholder="e.g. HVAC Chiller Repair — Tower A"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Start Date</label>
                      <AntDateTimeInput
                        type="date"
                        value={assignForm.start_date}
                        onChange={(e) => setAssignForm((p) => ({ ...p, start_date: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Due Date</label>
                      <AntDateTimeInput
                        type="date"
                        value={assignForm.end_date}
                        onChange={(e) => setAssignForm((p) => ({ ...p, end_date: e.target.value }))}
                        className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Estimated Hours</label>
                      <input
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={assignForm.estimated_hours}
                        onChange={(e) => setAssignForm((p) => ({ ...p, estimated_hours: Number(e.target.value) }))}
                        className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Checklist Template & Task Checklists */}
              <div className="space-y-3 p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block font-semibold mb-1 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <CheckSquare size={13} className="text-emerald-600 dark:text-emerald-400" />
                      Checklist Template (Populates Task Checklist)
                    </span>
                    {assignForm.checklist_template_id && (
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                        ✓ Checkpoints Loaded
                      </span>
                    )}
                  </label>
                  <select
                    value={assignForm.checklist_template_id}
                    onChange={(e) => {
                      const tplId = e.target.value;
                      const selTpl = checklists.find((c) => String(c.id) === String(tplId));
                      if (selTpl) {
                        const items = (selTpl.items || []).map((it) => it.item_text).filter(Boolean);
                        setAssignForm((prev) => ({
                          ...prev,
                          checklist_template_id: tplId,
                          title: !prev.title?.trim() ? selTpl.template_name : prev.title,
                          task_title: !prev.task_title?.trim() ? selTpl.template_name : prev.task_title,
                          checklist_items: items.length > 0 ? items : [selTpl.template_name],
                          description: !prev.description?.trim() && items.length > 0
                            ? items.map((it, idx) => `${idx + 1}. ${it}`).join("\n")
                            : prev.description,
                        }));
                      } else {
                        setAssignForm((prev) => ({
                          ...prev,
                          checklist_template_id: "",
                        }));
                      }
                    }}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs"
                  >
                    <option value="">-- None / Custom Manual Checklist --</option>
                    {checklists.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        📋 {tpl.template_name} ({tpl.service_line?.replace(/_/g, " ")}) — {tpl.items?.length || tpl.item_count || 0} checks
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block font-semibold text-slate-700 dark:text-slate-200">
                      Task / Scope Checklist Items
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setAssignForm((prev) => ({
                          ...prev,
                          checklist_items: [...(prev.checklist_items || []), ""],
                        }))
                      }
                      className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                      <Plus size={12} /> Add Checklist Item
                    </button>
                  </div>
                  {(assignForm.checklist_items || []).length === 0 ? (
                    <p className="text-[11px] text-slate-400 italic">
                      No checklist items added yet. Select a template above or click &quot;+ Add Checklist Item&quot; to define actionable checkpoints.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {assignForm.checklist_items.map((item, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="text-[11px] font-mono text-slate-400 w-5 text-right shrink-0">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            value={item}
                            onChange={(e) => {
                              const updated = [...assignForm.checklist_items];
                              updated[idx] = e.target.value;
                              setAssignForm((prev) => ({ ...prev, checklist_items: updated }));
                            }}
                            placeholder={`Checklist item #${idx + 1}`}
                            className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setAssignForm((prev) => ({
                                ...prev,
                                checklist_items: prev.checklist_items.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-slate-400 hover:text-rose-500 p-1"
                            title="Remove item"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Priority & Work Instructions */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Priority</label>
                  <select
                    value={assignForm.priority}
                    onChange={(e) => setAssignForm((p) => ({ ...p, priority: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Work Details / Instructions *</label>
                  <textarea
                    rows={2}
                    required
                    value={assignForm.description}
                    onChange={(e) => setAssignForm((p) => ({ ...p, description: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border rounded-xl p-2.5"
                    placeholder="Provide work scope, location, and instructions for the assignee..."
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setShowAssignModal(false)} className="btn btn-secondary px-4 py-2 text-xs">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-primary px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <ArrowRight size={14} />
                  {submitting ? "Assigning..." : `Assign ${assignForm.service_type === "SOFT" ? "Soft" : "Hard"} Service`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
