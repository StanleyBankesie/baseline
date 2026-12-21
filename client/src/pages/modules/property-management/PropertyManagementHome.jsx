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
import { moduleCardAnalytics } from "../../../data/moduleCardAnalytics.js";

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
import PmEnterpriseReportsPage from "./PmEnterpriseReportsPage.jsx";
import SecurityDepositsPage from "./SecurityDepositsPage.jsx";
import PropertyExpensesPage from "./PropertyExpensesPage.jsx";
import LettingPipelinePage from "./LettingPipelinePage.jsx";
import VisitorsLogList from "./visitors-log/VisitorsLogList.jsx";
import VisitorLogForm from "./visitors-log/VisitorLogForm.jsx";
import PropertyUtilitiesPage from "./PropertyUtilitiesPage.jsx";
import PropertyDocumentsPage from "./PropertyDocumentsPage.jsx";
import PropertyKeysParkingPage from "./PropertyKeysParkingPage.jsx";
import PropertyBudgetsPage from "./PropertyBudgetsPage.jsx";
import PropertyCreditNotesPage from "./PropertyCreditNotesPage.jsx";
import PropertyAutomationPage from "./PropertyAutomationPage.jsx";
import PropertyPortalAccessPage from "./PropertyPortalAccessPage.jsx";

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
      buildFeature("Document & Insurance Registery", "/property-management/documents", "Title deeds, insurance policies & compliance expiry alerts", "📁"),
      buildFeature("Portal Access Management", "/property-management/portal-access", "Manage Tenant Portal & Owner Portal logins and access", "🌐"),
      buildFeature("Property Master Setup", "/property-management/setup", "Configure properties, spaces, tenants and client billing defaults", "⚙️"),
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
      buildFeature("Keys, Parking & Access", "/property-management/keys-access", "Track unit keys, RFID access cards & allocated parking bays", "🔑"),
      buildFeature("Utilities & Sub-Meter Billing", "/property-management/utilities", "Manage meters, log readings & bill tenant utility consumption", "⚡"),
      buildFeature("Lease Renewals & Rent Roll", "/property-management/rent-roll", "Scheduled rent roll, escalation calculator & 30/90-day lease renewals", "🔄"),
      buildFeature("Property & Unit Inspections", "/facilities/inspections", "Move-in, move-out & routine inspections in Facilities Management", "🔍"),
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
      buildFeature("Property Budgets & Variance", "/property-management/budgets", "Finance-aligned OpEx/CapEx budgets & Budget vs Actual variance", "📊"),
      buildFeature("Credit Notes & Concessions", "/property-management/credit-notes", "Rent-free periods, concessions & billing write-offs", "🧾"),
      buildFeature("Billing Automation & Logs", "/property-management/automation", "Scheduled late fees, expiry reminders & automation run logs", "🤖"),
      buildFeature("Occupancy & Vacancy Report", "/property-management/reports/occupancy-vacancy", "Unit utilization, vacant area & rent yield with CSV/print export", "📈"),
      buildFeature("Contract Margin Report", "/property-management/reports/contract-profitability", "Client contract profitability, ARR, and renewal pipeline", "📊"),
      buildFeature("Property & Owner Reports", "/property-management/reports/pms", "Property register, valuations, rent collection, deposits & owner distributions", "📑"),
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
      api.get("/property-management/dashboard/kpis").catch(() => ({ data: { data: {} } })),
      api.get("/property-management/spaces").catch(() => ({ data: { data: [] } })),
    ]).then(([kpiRes, spacesRes]) => {
      if (!mounted) return;
      const kpi = kpiRes.data?.data || {};
      const spacesList = Array.isArray(spacesRes.data?.data) ? spacesRes.data.data : Array.isArray(spacesRes.data) ? spacesRes.data : [];
      const rentedCount = spacesList.filter((s) => String(s.occupancy_status || s.status || "").toUpperCase() === "OCCUPIED").length;
      const unoccupiedCount = Math.max(0, spacesList.length - rentedCount);
      const a = moduleCardAnalytics["property-management"]({
        properties: kpi?.portfolio?.properties || 0,
        rented: rentedCount,
        totalSpaces: spacesList.length,
        activeContracts: kpi?.contracts?.active || 0,
        monthlyBilling: kpi?.contracts?.monthly_billing || 0,
        unoccupied: unoccupiedCount,
      });

      setStats([
        {
          rbac_key: "pm-properties",
          value: String(kpi?.portfolio?.properties || 0),
          label: "Managed Properties",
          change: a.properties,
          changeType: "positive",
          path: "/property-management/properties",
          actions: [{ label: "View", path: "/property-management/properties", type: "outline" }],
        },
        {
          rbac_key: "pm-spaces",
          value: String(rentedCount),
          label: "Rented Spaces / Rooms",
          change: a.rented,
          changeType: "positive",
          path: "/property-management/spaces",
          actions: [{ label: "View", path: "/property-management/spaces", type: "outline" }],
        },
        {
          rbac_key: "pm-contracts",
          value: String(kpi?.contracts?.active || 0),
          label: "Active Client Contracts",
          change: a.contracts,
          changeType: "positive",
          path: "/property-management/contracts",
          actions: [{ label: "View", path: "/property-management/contracts", type: "outline" }],
        },
        {
          rbac_key: "pm-unoccupied",
          value: String(unoccupiedCount),
          label: "Unoccupied Rooms",
          change: a.unoccupied,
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
        <Route path="/inspections" element={<Navigate to="/facilities/inspections" replace />} />
        <Route path="/maintenance" element={<Navigate to="/maintenance" replace />} />
        <Route path="/communications" element={<Navigate to="/administration/settings?tab=tenant-alerts" replace />} />
        <Route path="/bookings" element={<SpaceBookingsPage />} />
        <Route path="/space-occupancy" element={<SpaceOccupancyOverviewPage />} />
        <Route path="/space-occupancy/bookings" element={<Navigate to="/property-management/bookings" replace />} />

        <Route path="/contracts" element={<PropertyContractsPage />} />
        <Route path="/fm-contracts" element={<Navigate to="/property-management/contracts" replace />} />
        <Route path="/sla-policies" element={<PropertySLAPoliciesPage />} />

        <Route path="/servicebilling" element={<PropertyServiceBillingList />} />
        <Route path="/servicebilling/new" element={<PropertyServiceBillingForm />} />
        <Route path="/servicebilling/:id" element={<PropertyServiceBillingForm />} />
        <Route path="/service-billing" element={<Navigate to="/property-management/servicebilling" replace />} />
        <Route path="/service-billing/new" element={<Navigate to="/property-management/servicebilling/new" replace />} />
        <Route path="/service-billing/:id" element={<Navigate to="/property-management/servicebilling" replace />} />
        <Route path="/tenant-service-bills/new" element={<TenantServiceBillForm />} />
        <Route path="/collections" element={<TenantCollectionsPage />} />
        <Route path="/deposits" element={<SecurityDepositsPage />} />
        <Route path="/expenses" element={<PropertyExpensesPage />} />
        <Route path="/utilities" element={<PropertyUtilitiesPage />} />
        <Route path="/documents" element={<PropertyDocumentsPage />} />
        <Route path="/keys-access" element={<PropertyKeysParkingPage />} />
        <Route path="/budgets" element={<PropertyBudgetsPage />} />
        <Route path="/credit-notes" element={<PropertyCreditNotesPage />} />
        <Route path="/templates" element={<Navigate to="/administration/settings?tab=lease-templates" replace />} />
        <Route path="/automation" element={<PropertyAutomationPage />} />
        <Route path="/portal-access" element={<PropertyPortalAccessPage />} />

        <Route path="/reports/occupancy-vacancy" element={<OccupancyVacancyReport />} />
        <Route path="/reports/contract-profitability" element={<ContractMarginReportPage />} />
        <Route path="/reports/pms" element={<PmEnterpriseReportsPage />} />
        <Route path="*" element={<Navigate to="/property-management" replace />} />
      </Routes>
    </ModuleLayout>
  );
}
