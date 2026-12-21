/**
 * @fileoverview FacilitiesHome component.
 * Dedicated module for Facilities Management — full 18-area implementation:
 * Properties, Onboarding, Contracts, SLAs, Helpdesk, Soft Services, Hard Services,
 * Inspections, Utilities, Security, HSE, Workforce, Space, Subcontractors,
 * Compliance, Billing, Budgeting, Sustainability, Reports.
 */

import React from "react";
import { Route, Routes, Link, Navigate } from "react-router-dom";
import ModuleDashboard from "../../../components/ModuleDashboard.jsx";
import ModuleLayout from "../../../components/ModuleLayout.jsx";
import { api } from "../../../api/client.js";
import { moduleCardAnalytics } from "../../../data/moduleCardAnalytics.js";
import { usePermission } from "../../../auth/PermissionContext.jsx";

// ─────── Core FM pages (under maintenance/ because they were built there) ───────
import FacilitiesOperationsDashboard from "../maintenance/operations-dashboard/FacilitiesOperationsDashboard.jsx";
import EquipmentList from "../maintenance/equipment/EquipmentList.jsx";
import EquipmentForm from "../maintenance/equipment/EquipmentForm.jsx";
import FieldTechnicianJobCard from "../maintenance/field-service/FieldTechnicianJobCard.jsx";
import ChecklistTemplatesList from "../maintenance/checklists/ChecklistTemplatesList.jsx";
import SoftServicesPage from "../maintenance/soft-services/SoftServicesPage.jsx";
import FMSLAComplianceReport from "../maintenance/reports/FMSLAComplianceReport.jsx";
import FMPropertyCostReport from "../maintenance/reports/FMPropertyCostReport.jsx";
import FMSoftServicesReport from "../maintenance/reports/FMSoftServicesReport.jsx";
import FMInspectionChecklistReport from "../maintenance/reports/FMInspectionChecklistReport.jsx";
import FMDailyAssignedRunsReport from "./reports/FMDailyAssignedRunsReport.jsx";
import UtilitiesEnergyPage from "../maintenance/utilities-energy/UtilitiesEnergyPage.jsx";
import ContractorVendorManagementPage from "../maintenance/contractors-vendors/ContractorVendorManagementPage.jsx";
import FacilitiesBudgetingFinancePage from "../maintenance/budgeting-finance/FacilitiesBudgetingFinancePage.jsx";
import WorkOrderExpensesPage from "../maintenance/expenses/WorkOrderExpensesPage.jsx";

// ─────── Setup ───────
import FacilitiesSetupPage from "./FacilitiesSetupPage.jsx";

// ─────── NEW EXPANSION PAGES ───────
import FMHelpdeskPage from "./helpdesk/FMHelpdeskPage.jsx";
import FMServiceDispatchKanbanPage from "./dispatch/FMServiceDispatchKanbanPage.jsx";
import HardServicesPage from "./hard-services/HardServicesPage.jsx";
import SecurityAccessPage from "./security/SecurityAccessPage.jsx";
import FMInspectionsPage from "./inspections/FMInspectionsPage.jsx";
import FMWorkforceRosterPage from "./workforce/FMWorkforceRosterPage.jsx";

// ─────── TASKS & MATERIALS ───────
import FMTaskList from "./tasks/FMTaskList.jsx";
import FMTaskForm from "./tasks/FMTaskForm.jsx";
import FMTaskExecution from "./tasks/FMTaskExecution.jsx";
import FMPurchaseRequisitionList from "./purchase-requisitions/FMPurchaseRequisitionList.jsx";
import FMPurchaseRequisitionForm from "./purchase-requisitions/FMPurchaseRequisitionForm.jsx";
import FMMaterialRequisitionList from "./material-requisition/FMMaterialRequisitionList.jsx";
import FMMaterialRequisitionForm from "./material-requisition/FMMaterialRequisitionForm.jsx";
import FMMaterialReceiptList from "./material-receipt/FMMaterialReceiptList.jsx";
import FMMaterialReceiptForm from "./material-receipt/FMMaterialReceiptForm.jsx";
import FMMaterialUtilizationList from "./material-utilization/FMMaterialUtilizationList.jsx";
import FMMaterialUtilizationForm from "./material-utilization/FMMaterialUtilizationForm.jsx";

const ActionButton = ({ label, path, type, featureKey, action }) => {
  const { canPerformAction } = usePermission();
  const hasPermission = featureKey ? canPerformAction(featureKey, action) : true;
  if (!hasPermission) return null;
  const baseClasses = type === "primary" ? "btn btn-primary btn-sm" : "btn btn-outline btn-sm";
  return <Link to={path} className={baseClasses}>{label}</Link>;
};

const buildFeature = (title, path, description, icon) => {
  const isReport = path.includes("/reports");
  const featureKey = `facilities:${path.split("/").pop()}`;
  return {
    title,
    path,
    description,
    icon,
    actions: [
      <ActionButton key="view" label="View" path={path} type="outline" featureKey={featureKey} action="view" />,
      !isReport ? <ActionButton key="action" label="Open" path={path} type="primary" featureKey={featureKey} action="create" /> : null,
    ].filter(Boolean),
  };
};

export const facilitiesSections = [
  {
    title: "Assets & Operations Setup",
    icon: "🏢",
    items: [
      buildFeature("Equipment & Assets", "/facilities/equipment", "Register and manage enterprise equipment, assets, telemetry meters, and specifications", "🚜"),
      buildFeature("Operations Setup", "/facilities/setup", "Configure shifts, supervisors, service personnel, categories", "⚙️"),
    ],
  },
  {
    title: "Operations & Helpdesk",
    icon: "🎧",
    items: [
      buildFeature("Helpdesk & Service Requests", "/facilities/helpdesk", "Central ticketing, SLA enforcement, requester management", "🎧"),
      buildFeature("Service Dispatch and Assignment", "/facilities/service-dispatch", "Drag and assign approved helpdesk tickets to individuals as Soft or Hard Service tasks", "🗂️"),
      buildFeature("Soft Services & Site Ops", "/facilities/soft-services", "Daily supervisor tasks, janitorial, security, pest control", "🧹"),
      buildFeature("Hard Services & Technical", "/facilities/hard-services", "HVAC, Generators, Elevators, Fire Systems, Building Engineering", "⚙️"),
    ],
  },
  {
    title: "Tasks & Materials Management",
    icon: "📋",
    items: [
      buildFeature("FM Task Assignment", "/facilities/tasks", "FM task allocation, work order scope & assignee management", "📝"),
      buildFeature("Assigned Task Progress", "/facilities/tasks/execution", "Update progress, checklist milestones, actual hours, and completion status for assigned tasks", "⚡"),
      buildFeature("FM Purchase Requisitions", "/facilities/purchase-requisitions", "Requisition materials for facilities maintenance & procurement", "🛒"),
      buildFeature("FM Material Requisitions", "/facilities/material-requisitions", "Store material requests for facility sites with approval", "📦"),
      buildFeature("FM Materials Receipt", "/facilities/material-receipts", "Receive materials issued from inventory stores for facilities", "📥"),
      buildFeature("FM Material Utilization", "/facilities/material-utilizations", "Track material consumption against properties and work orders", "📊"),
    ],
  },
  {
    title: "Inspections & Checklists",
    icon: "📋",
    items: [
      buildFeature("Inspection Runs & Daily Audit", "/facilities/inspections", "Schedule site inspections, audit daily assigned runs, and track compliance", "📋"),
    ],
  },
  {
    title: "Utilities & Energy Management",
    icon: "⚡",
    items: [
      buildFeature("Utilities & Energy Management", "/facilities/utilities-energy", "Electricity, water, generator runtime & fuel tracking", "⚡"),
    ],
  },
  {
    title: "Security & Workforce",
    icon: "🔐",
    items: [
      buildFeature("Security & Access Management", "/facilities/security", "Visitor log, key register, access zone management", "🔐"),
      buildFeature("Workforce Roster & Deployment", "/facilities/workforce", "Employee site assignments, shift roster, attendance tracking", "👥"),
    ],
  },
  {
    title: "Subcontractors, Finance & Reports",
    icon: "📊",
    items: [
      buildFeature("Contractors & Supplier Contracts", "/facilities/contractors-vendors", "Supplier service agreements, SLA targets, covered properties & assets", "🤝"),
      buildFeature("Budgeting & Financial Management", "/facilities/budgeting-finance", "Maintenance budgets, variance analysis, cost per m²", "💰"),
      buildFeature("Work Order Expenses", "/facilities/work-order-expenses", "Link expenses, contractor charges, and direct costs to work orders", "🧾"),
      buildFeature("FM SLA Compliance Report", "/facilities/reports/sla-compliance", "Response & resolution SLA benchmarks", "🛡️"),
      buildFeature("Property Maintenance Costs", "/facilities/reports/property-costs", "Portfolio maintenance cost and expense allocation", "💵"),
      buildFeature("Soft Services Audit Report", "/facilities/reports/soft-services", "Janitorial, security, pest, and waste audits", "✨"),
      buildFeature("Inspection Audit Report", "/facilities/reports/checklist-inspections", "PPM inspection checklist compliance", "📋"),
    ],
  },
];

function FacilitiesLanding() {
  const [stats, setStats] = React.useState([
    { rbac_key: "total-properties", value: "—", label: "Managed Properties", change: "Loading…", changeType: "neutral", path: "/property-management/properties", actions: [{ label: "View", path: "/property-management/properties", type: "outline" }] },
    { rbac_key: "active-contracts", value: "—", label: "Active FM Contracts", change: "Loading…", changeType: "neutral", path: "/property-management/contracts", actions: [{ label: "View", path: "/property-management/contracts", type: "outline" }] },
    { rbac_key: "open-tickets", value: "—", label: "Open Helpdesk Tickets", change: "Loading…", changeType: "neutral", path: "/facilities/helpdesk", actions: [{ label: "View", path: "/facilities/helpdesk", type: "outline" }] },
    { rbac_key: "sla-compliance", value: "—", label: "SLA Compliance", change: "Loading…", changeType: "neutral", path: "/property-management/sla-policies", actions: [{ label: "View", path: "/property-management/sla-policies", type: "outline" }] },
  ]);

  React.useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get("/facilities/properties").catch(() => ({ data: { data: [] } })),
      api.get("/facilities/contracts").catch(() => ({ data: { data: [] } })),
      api.get("/facilities/helpdesk/dashboard").catch(() => ({ data: { data: { summary: {} } } })),
      api.get("/facilities/reports/sla-compliance").catch(() => ({ data: { data: { summary: {} } } })),
    ]).then(([propsRes, contractsRes, helpdeskRes, slaRes]) => {
      if (!mounted) return;
      const props = propsRes.data?.data || [];
      const contracts = contractsRes.data?.data || [];
      const helpdeskSummary = helpdeskRes.data?.data?.summary || {};
      const slaSummary = slaRes.data?.data?.summary || {};

      const activeContracts = contracts.filter((c) => c.status === "ACTIVE");
      const openTickets = parseInt(helpdeskSummary.open_tickets || 0);
      const complianceRate = slaSummary.sla_compliance_pct != null ? `${slaSummary.sla_compliance_pct}%` : "—";
      const a = moduleCardAnalytics.facilities({
        properties: props.length,
        activeContracts: activeContracts.length,
        totalContracts: contracts.length,
        openTickets,
        slaCompliance: Number(slaSummary.sla_compliance_pct || 0),
      });

      setStats([
        {
          rbac_key: "total-properties",
          value: props.length.toString(),
          label: "Managed Properties",
          change: a.properties,
          changeType: "positive",
          path: "/property-management/properties",
          actions: [{ label: "View", path: "/property-management/properties", type: "outline" }],
        },
        {
          rbac_key: "active-contracts",
          value: activeContracts.length.toString(),
          label: "Active FM Contracts",
          change: a.contracts,
          changeType: "positive",
          path: "/property-management/contracts",
          actions: [{ label: "View", path: "/property-management/contracts", type: "outline" }],
        },
        {
          rbac_key: "open-tickets",
          value: openTickets.toString(),
          label: "Open Helpdesk Tickets",
          change: a.tickets,
          changeType: openTickets > 0 ? "neutral" : "positive",
          path: "/facilities/helpdesk",
          actions: [{ label: "View", path: "/facilities/helpdesk", type: "outline" }],
        },
        {
          rbac_key: "sla-compliance",
          value: complianceRate,
          label: "SLA Compliance",
          change: a.sla,
          changeType: "positive",
          path: "/property-management/sla-policies",
          actions: [{ label: "View", path: "/property-management/sla-policies", type: "outline" }],
        },
      ]);
    });
    return () => { mounted = false; };
  }, []);

  return (
    <ModuleDashboard
      moduleKey="facilities"
      title="Facilities Management"
      description="End-to-end facilities operations: equipment, helpdesk, soft/hard services, inspections, utilities, security, workforce, contractors, budgeting, and reporting."
      stats={stats}
      headerActions={[
        {
          label: "Operations Dashboard",
          path: "/facilities/dashboard",
          actions: [{ label: "Open", path: "/facilities/dashboard", type: "outline" }],
          icon: "📊",
        },
        {
          label: "Helpdesk",
          path: "/facilities/helpdesk",
          actions: [{ label: "Open", path: "/facilities/helpdesk", type: "outline" }],
          icon: "🎧",
        },
      ]}
      sections={facilitiesSections}
      useSectionNavigation={true}
    />
  );
}

export default function FacilitiesHome() {
  return (
    <ModuleLayout sections={facilitiesSections} moduleKey="facilities">
      <Routes>
        {/* ─── Landing ─── */}
        <Route path="/" element={<FacilitiesLanding />} />

        {/* ─── Dashboard ─── */}
        <Route path="/dashboard" element={<FacilitiesOperationsDashboard />} />

        {/* ─── Properties & Onboarding (moved to Property Management) ─── */}
        <Route path="/properties" element={<Navigate to="/property-management/properties" replace />} />
        <Route path="/onboarding" element={<Navigate to="/property-management/onboarding" replace />} />
        <Route path="/setup" element={<FacilitiesSetupPage />} />

        {/* ─── Equipment & Assets ─── */}
        <Route path="/assets" element={<EquipmentList />} />
        <Route path="/assets/new" element={<EquipmentForm />} />
        <Route path="/assets/:id" element={<EquipmentForm />} />
        <Route path="/equipment" element={<EquipmentList />} />
        <Route path="/equipment/new" element={<EquipmentForm />} />
        <Route path="/equipment/:id" element={<EquipmentForm />} />

        {/* ─── Contracts & SLA (moved to Property Management) ─── */}
        <Route path="/contracts" element={<Navigate to="/property-management/contracts" replace />} />
        <Route path="/fm-contracts" element={<Navigate to="/property-management/fm-contracts" replace />} />
        <Route path="/sla-policies" element={<Navigate to="/property-management/sla-policies" replace />} />

        {/* ─── Service Billing (moved to Property Management) ─── */}
        <Route path="/servicebilling/*" element={<Navigate to="/property-management/servicebilling" replace />} />
        <Route path="/service-billing/*" element={<Navigate to="/property-management/service-billing" replace />} />

        {/* ─── Helpdesk & Operations ─── */}
        <Route path="/helpdesk" element={<FMHelpdeskPage />} />
        <Route path="/service-dispatch" element={<FMServiceDispatchKanbanPage />} />
        <Route path="/kanban" element={<FMServiceDispatchKanbanPage />} />
        <Route path="/soft-services" element={<SoftServicesPage />} />
        <Route path="/hard-services" element={<HardServicesPage />} />
        <Route path="/field-service" element={<FieldTechnicianJobCard />} />

        {/* ─── FM Tasks & Materials ─── */}
        <Route path="/tasks" element={<FMTaskList />} />
        <Route path="/tasks/new" element={<FMTaskForm />} />
        <Route path="/tasks/:id" element={<FMTaskForm />} />
        <Route path="/tasks/execution" element={<FMTaskExecution />} />

        <Route path="/purchase-requisitions" element={<FMPurchaseRequisitionList />} />
        <Route path="/purchase-requisitions/new" element={<FMPurchaseRequisitionForm />} />
        <Route path="/purchase-requisitions/:id" element={<FMPurchaseRequisitionForm />} />

        <Route path="/material-requisitions" element={<FMMaterialRequisitionList />} />
        <Route path="/material-requisitions/new" element={<FMMaterialRequisitionForm />} />
        <Route path="/material-requisitions/:id" element={<FMMaterialRequisitionForm />} />

        <Route path="/material-receipts" element={<FMMaterialReceiptList />} />
        <Route path="/material-receipts/new" element={<FMMaterialReceiptForm />} />
        <Route path="/material-receipts/:id" element={<FMMaterialReceiptForm />} />

        <Route path="/material-utilizations" element={<FMMaterialUtilizationList />} />
        <Route path="/material-utilizations/new" element={<FMMaterialUtilizationForm />} />
        <Route path="/material-utilizations/:id" element={<FMMaterialUtilizationForm />} />

        {/* ─── Inspections & Checklists ─── */}
        <Route path="/inspections" element={<FMInspectionsPage />} />
        <Route path="/checklists" element={<Navigate to="/facilities/setup?tab=checklists" replace />} />
        <Route path="/hsa-compliance" element={<Navigate to="/environmental-health-safety/hsa-compliance" replace />} />
        <Route path="/compliance" element={<Navigate to="/environmental-health-safety/compliance" replace />} />

        {/* ─── Utilities & Sustainability ─── */}
        <Route path="/utilities-energy" element={<UtilitiesEnergyPage />} />
        <Route path="/sustainability" element={<Navigate to="/environmental-health-safety/sustainability" replace />} />

        {/* ─── Security, Workforce & Space (Space moved to Property Management) ─── */}
        <Route path="/security" element={<SecurityAccessPage />} />
        <Route path="/workforce" element={<FMWorkforceRosterPage />} />
        <Route path="/space-occupancy" element={<Navigate to="/property-management/space-occupancy" replace />} />
        <Route path="/space-occupancy/bookings" element={<Navigate to="/property-management/space-occupancy/bookings" replace />} />
        <Route path="/space-occupancy/tenants" element={<Navigate to="/property-management/tenants" replace />} />
        <Route path="/space-occupancy/spaces" element={<Navigate to="/property-management/spaces" replace />} />
        <Route path="/space-bookings" element={<Navigate to="/property-management/bookings" replace />} />
        <Route path="/tenant-occupancy" element={<Navigate to="/property-management/tenants" replace />} />
        <Route path="/spaces" element={<Navigate to="/property-management/spaces" replace />} />

        {/* ─── Vendors, Finance ─── */}
        <Route path="/contractors-vendors" element={<ContractorVendorManagementPage />} />
        <Route path="/budgeting-finance" element={<FacilitiesBudgetingFinancePage />} />
        <Route path="/work-order-expenses" element={<WorkOrderExpensesPage />} />

        {/* ─── Reports ─── */}
        <Route path="/reports/sla-compliance" element={<FMSLAComplianceReport />} />
        <Route path="/reports/property-costs" element={<FMPropertyCostReport />} />
        <Route path="/reports/contract-profitability" element={<Navigate to="/property-management/reports/contract-profitability" replace />} />
        <Route path="/reports/soft-services" element={<FMSoftServicesReport />} />
        <Route path="/reports/checklist-inspections" element={<FMInspectionChecklistReport />} />
        <Route path="/reports/daily-assigned-runs" element={<Navigate to="/facilities/inspections?tab=daily_runs" replace />} />
        <Route path="/reports" element={<FMSLAComplianceReport />} />
      </Routes>
    </ModuleLayout>
  );
}
