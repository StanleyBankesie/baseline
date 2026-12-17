/**
 * @fileoverview PropertyManagementHome component.
 * Dedicated module for Property Management:
 * Properties, Estates, Onboarding, Spaces, Tenant Occupancy, Room Bookings,
 * Client FM Service Contracts, SLA Policies, and Service Billing.
 */

import React from "react";
import { Route, Routes, Link, Navigate } from "react-router-dom";
import ModuleDashboard from "../../../components/ModuleDashboard.jsx";
import ModuleLayout from "../../../components/ModuleLayout.jsx";
import { api } from "../../../api/client.js";
import { usePermission } from "../../../auth/PermissionContext.jsx";

import PropertyPortfolioDashboard from "./PropertyPortfolioDashboard.jsx";
import PropertyRegisterPage from "./PropertyRegisterPage.jsx";
import PropertyOwnersPage from "./PropertyOwnersPage.jsx";
import PropertyOnboardingHandoverPage from "./PropertyOnboardingHandoverPage.jsx";
import PropertySetupPage from "./PropertySetupPage.jsx";
import SpacesUnitsDirectoryPage from "./SpacesUnitsDirectoryPage.jsx";
import TenantLeasesPage from "./TenantLeasesPage.jsx";
import LeaseRenewalsRentRollPage from "./LeaseRenewalsRentRollPage.jsx";
import SpaceBookingsPage from "./SpaceBookingsPage.jsx";
import SpaceOccupancyOverviewPage from "./SpaceOccupancyOverviewPage.jsx";
import PropertyContractsPage from "./PropertyContractsPage.jsx";
import PropertySLAPoliciesPage from "./PropertySLAPoliciesPage.jsx";
import PropertyServiceBillingList from "./PropertyServiceBillingList.jsx";
import PropertyServiceBillingForm from "./PropertyServiceBillingForm.jsx";
import TenantCollectionsPage from "./TenantCollectionsPage.jsx";
import TenantServiceBillForm from "./TenantServiceBillForm.jsx";
import OccupancyVacancyReport from "./OccupancyVacancyReport.jsx";
import ContractMarginReportPage from "./ContractMarginReportPage.jsx";
import PropertyInspectionsPage from "./PropertyInspectionsPage.jsx";
import PropertyMaintenancePage from "./PropertyMaintenancePage.jsx";
import SecurityDepositsPage from "./SecurityDepositsPage.jsx";
import TenantCommunicationsPage from "./TenantCommunicationsPage.jsx";
import PropertyExpensesPage from "./PropertyExpensesPage.jsx";
import LettingPipelinePage from "./LettingPipelinePage.jsx";
import VisitorsLogList from "./visitors-log/VisitorsLogList.jsx";
import VisitorLogForm from "./visitors-log/VisitorLogForm.jsx";

const ActionButton = ({ label, path, type, featureKey, action }) => {
  const { canPerformAction } = usePermission();
  const hasPermission = featureKey ? canPerformAction(featureKey, action) : true;
  if (!hasPermission) return null;
  const baseClasses = type === "primary" ? "btn btn-primary btn-sm" : "btn btn-outline btn-sm";
  return <Link to={path} className={baseClasses}>{label}</Link>;
};

const buildFeature = (title, path, description, icon) => {
  const isReport = path.includes("/reports");
  const slug = path.split("?")[0].split("/").pop();
  const featureKey = `property-management:${slug}`;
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

export const propertyManagementSections = [
  {
    title: "Properties, Estates & Onboarding",
    icon: "🏛️",
    items: [
      buildFeature("Property Portfolio Dashboard", "/property-management/dashboard", "Live portfolio occupancy, rent roll, lease expiry & billing KPIs", "📊"),
      buildFeature("Properties & Estates", "/property-management/properties", "Multi-tier property register: Estates, Buildings, Zones & Units", "🏛️"),
      buildFeature("Owners & Distributions", "/property-management/owners", "Individual & corporate property owners, co-ownership & payout distributions", "👤"),
      buildFeature("Property Onboarding & Handover", "/property-management/onboarding", "Client property onboarding checklists, site handover & activation", "📋"),
      buildFeature("Property Master Setup", "/property-management/setup?tab=properties", "Configure properties, spaces, tenants and client billing defaults", "⚙️"),
    ],
  },
  {
    title: "Spaces, Tenants & Bookings",
    icon: "🏢",
    items: [
      buildFeature("Spaces & Units Directory", "/property-management/spaces", "Manage floors, suites, common areas, and rentable floor area", "📐"),
      buildFeature("Letting & Vacancy Applications", "/property-management/letting", "Enquiries, viewings, tenant screening, offers & lease conversion", "📝"),
      buildFeature("Tenant & Lease Occupancy", "/property-management/tenants", "Track tenant leases, occupancy status, and monthly service charges", "👥"),
      buildFeature("Visitors Log Book", "/property-management/visitors-log", "Record and review property visitor check-ins and visits", "🚶"),
      buildFeature("Lease Renewals & Rent Roll", "/property-management/rent-roll", "Scheduled rent roll, escalation calculator & 30/90-day lease renewals", "🔄"),
      buildFeature("Property & Unit Inspections", "/property-management/inspections", "Move-in, move-out & routine inspections with damage deductions", "🔍"),
      buildFeature("Maintenance & Work Orders", "/property-management/maintenance", "Tenant repair requests, vendor dispatch & Owner/Tenant chargebacks", "🔧"),
      buildFeature("Tenant Notices & Alerts", "/property-management/communications", "Lease notices, arrears reminders, disputes & automated expiry checks", "✉️"),
      buildFeature("Room & Space Bookings", "/property-management/bookings", "Meeting rooms, conference halls, and facility reservations", "📅"),
      buildFeature("Space & Occupancy Overview", "/property-management/space-occupancy", "Portfolio space utilization and occupancy analytics", "🗺️"),
    ],
  },
  {
    title: "Client Contracts, SLAs & Billing",
    icon: "📜",
    items: [
      buildFeature("Client FM Service Contracts", "/property-management/contracts", "Client service agreements, covered properties, and renewals", "📜"),
      buildFeature("SLA Policies & Targets", "/property-management/sla-policies", "Configure response and resolution SLA targets per contract", "🛡️"),
      buildFeature("Property Service Billing", "/property-management/servicebilling", "Generate and track recurring property & FM service bills", "🧾"),
      buildFeature("Tenant Arrears & Collections", "/property-management/collections", "Overdue aging buckets, collection rate & unpaid balance tracking", "💳"),
      buildFeature("Security Deposits & Escrow", "/property-management/deposits", "Track held tenant deposits, damage deductions & lease-end refunds", "🔐"),
      buildFeature("Property Expenses & CAM", "/property-management/expenses", "Operating expenses & pro-rata CAM/utility recovery billing", "💸"),
      buildFeature("Occupancy & Vacancy Report", "/property-management/reports/occupancy-vacancy", "Unit utilization, vacant area & rent yield with CSV/print export", "📈"),
      buildFeature("Contract Margin Report", "/property-management/reports/contract-profitability", "Client contract profitability, ARR, and renewal pipeline", "📊"),
    ],
  },
];

function PropertyManagementLanding() {
  const [stats, setStats] = React.useState([
    { rbac_key: "pm-properties", value: "—", label: "Managed Properties", change: "Loading…", changeType: "neutral", path: "/property-management/properties", actions: [{ label: "View", path: "/property-management/properties", type: "outline" }] },
    { rbac_key: "pm-spaces", value: "—", label: "Rented Spaces / Rooms", change: "Loading…", changeType: "neutral", path: "/property-management/spaces", actions: [{ label: "View", path: "/property-management/spaces", type: "outline" }] },
    { rbac_key: "pm-contracts", value: "—", label: "Active Client Contracts", change: "Loading…", changeType: "neutral", path: "/property-management/contracts", actions: [{ label: "View", path: "/property-management/contracts", type: "outline" }] },
    { rbac_key: "pm-unoccupied", value: "—", label: "Unoccupied Rooms", change: "Loading…", changeType: "neutral", path: "/property-management/spaces", actions: [{ label: "View", path: "/property-management/spaces", type: "outline" }] },
  ]);

  React.useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get("/facilities/dashboard/kpis").catch(() => ({ data: { data: {} } })),
      api.get("/facilities/spaces").catch(() => ({ data: { data: [] } })),
    ]).then(([kpiRes, spacesRes]) => {
      if (!mounted) return;
      const kpi = kpiRes.data?.data || {};
      const spacesList = Array.isArray(spacesRes.data?.data) ? spacesRes.data.data : Array.isArray(spacesRes.data) ? spacesRes.data : [];
      const rentedCount = spacesList.filter((s) => String(s.occupancy_status || s.status || "").toUpperCase() === "OCCUPIED").length;
      const unoccupiedCount = Math.max(0, spacesList.length - rentedCount);

      setStats([
        {
          rbac_key: "pm-properties",
          value: String(kpi?.portfolio?.properties || 0),
          label: "Managed Properties",
          change: "Active Sites",
          changeType: "positive",
          path: "/property-management/properties",
          actions: [{ label: "View", path: "/property-management/properties", type: "outline" }],
        },
        {
          rbac_key: "pm-spaces",
          value: String(rentedCount),
          label: "Rented Spaces / Rooms",
          change: `${spacesList.length} Total Spaces`,
          changeType: "positive",
          path: "/property-management/spaces",
          actions: [{ label: "View", path: "/property-management/spaces", type: "outline" }],
        },
        {
          rbac_key: "pm-contracts",
          value: String(kpi?.contracts?.active || 0),
          label: "Active Client Contracts",
          change: `${Number(kpi?.contracts?.monthly_billing || 0).toLocaleString()} /mo`,
          changeType: "positive",
          path: "/property-management/contracts",
          actions: [{ label: "View", path: "/property-management/contracts", type: "outline" }],
        },
        {
          rbac_key: "pm-unoccupied",
          value: String(unoccupiedCount),
          label: "Unoccupied Rooms",
          change: "Available for Letting",
          changeType: "neutral",
          path: "/property-management/spaces",
          actions: [{ label: "View", path: "/property-management/spaces", type: "outline" }],
        },
      ]);
    });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <ModuleDashboard
      moduleKey="property-management"
      title="Property Management"
      description="Manage properties, estates, buildings, spaces, onboarding, tenant occupancy, room bookings, client contracts, SLAs, and service billing."
      stats={stats}
      sections={propertyManagementSections}
      useSectionNavigation={true}
    />
  );
}

export default function PropertyManagementHome() {
  return (
    <ModuleLayout sections={propertyManagementSections} moduleKey="property-management">
      <Routes>
        <Route path="/" element={<PropertyManagementLanding />} />
        <Route path="/dashboard" element={<PropertyPortfolioDashboard />} />
        <Route path="/properties" element={<PropertyRegisterPage />} />
        <Route path="/owners" element={<PropertyOwnersPage />} />
        <Route path="/onboarding" element={<PropertyOnboardingHandoverPage />} />
        <Route path="/setup" element={<PropertySetupPage />} />

        <Route path="/spaces" element={<SpacesUnitsDirectoryPage />} />
        <Route path="/letting" element={<LettingPipelinePage />} />
        <Route path="/tenants" element={<TenantLeasesPage />} />
        <Route path="/visitors-log" element={<VisitorsLogList />} />
        <Route path="/visitors-log/new" element={<VisitorLogForm />} />
        <Route path="/visitors-log/:id/edit" element={<VisitorLogForm />} />
        <Route path="/rent-roll" element={<LeaseRenewalsRentRollPage />} />
        <Route path="/inspections" element={<PropertyInspectionsPage />} />
        <Route path="/maintenance" element={<PropertyMaintenancePage />} />
        <Route path="/communications" element={<TenantCommunicationsPage />} />
        <Route path="/bookings" element={<SpaceBookingsPage />} />
        <Route path="/space-occupancy" element={<SpaceOccupancyOverviewPage />} />
        <Route path="/space-occupancy/bookings" element={<SpaceBookingsPage />} />

        <Route path="/contracts" element={<PropertyContractsPage />} />
        <Route path="/fm-contracts" element={<PropertyContractsPage />} />
        <Route path="/sla-policies" element={<PropertySLAPoliciesPage />} />

        <Route path="/servicebilling" element={<PropertyServiceBillingList />} />
        <Route path="/servicebilling/new" element={<PropertyServiceBillingForm />} />
        <Route path="/servicebilling/:id" element={<PropertyServiceBillingForm />} />
        <Route path="/service-billing" element={<PropertyServiceBillingList />} />
        <Route path="/service-billing/new" element={<PropertyServiceBillingForm />} />
        <Route path="/service-billing/:id" element={<PropertyServiceBillingForm />} />
        <Route path="/tenant-service-bills/new" element={<TenantServiceBillForm />} />
        <Route path="/collections" element={<TenantCollectionsPage />} />
        <Route path="/deposits" element={<SecurityDepositsPage />} />
        <Route path="/expenses" element={<PropertyExpensesPage />} />

        <Route path="/reports/occupancy-vacancy" element={<OccupancyVacancyReport />} />
        <Route path="/reports/contract-profitability" element={<ContractMarginReportPage />} />
        <Route path="*" element={<Navigate to="/property-management" replace />} />
      </Routes>
    </ModuleLayout>
  );
}
