/**
 * @fileoverview SalesHome module routing and dashboard landing page.
 * Acts as the entry point for all sales-related features and analytics.
 */

import React from "react";
import { Routes, Route, Link, Navigate } from "react-router-dom";
import { usePermission } from "../../../auth/PermissionContext";
import ModuleDashboard from "../../../components/ModuleDashboard";
import ModuleLayout from "../../../components/ModuleLayout.jsx";
import { api } from "../../../api/client.js";
import { moduleCardAnalytics } from "../../../data/moduleCardAnalytics.js";

// Lazy load subpages for instant module home and fast page transitions
const QuotationList = React.lazy(() => import("./quotations/QuotationList.jsx"));
const QuotationForm = React.lazy(() => import("./quotations/QuotationForm.jsx"));
const SalesOrderList = React.lazy(() => import("./sales-orders/SalesOrderList.jsx"));
const SalesOrderForm = React.lazy(() => import("./sales-orders/SalesOrderForm.jsx"));
const InvoiceList = React.lazy(() => import("./invoices/InvoiceList.jsx"));
const InvoiceForm = React.lazy(() => import("./invoices/InvoiceForm.jsx"));
const DeliveryList = React.lazy(() => import("./delivery/DeliveryList.jsx"));
const DeliveryForm = React.lazy(() => import("./delivery/DeliveryForm.jsx"));
const SalesIssueNoteList = React.lazy(() => import("./issue-notes/SalesIssueNoteList.jsx"));
const SalesIssueNoteForm = React.lazy(() => import("./issue-notes/SalesIssueNoteForm.jsx"));
const PendingSalesDocumentationPage = React.lazy(() => import("./issue-notes/PendingSalesDocumentationPage.jsx"));
const SalesIssueDashboardPage = React.lazy(() => import("./issue-notes/SalesIssueDashboardPage.jsx"));
const PriceSetup = React.lazy(() => import("./price-setup/PriceSetup.jsx"));
const CampaignHub = React.lazy(() => import("./discount-schemes/CampaignHub.jsx"));
const DiscountSchemeList = React.lazy(() => import("./discount-schemes/DiscountSchemeList.jsx"));
const CampaignForm = React.lazy(() => import("./discount-schemes/CampaignForm.jsx"));
const PurchaseRewardCampaignList = React.lazy(() => import("./discount-schemes/PurchaseRewardCampaignList.jsx"));
const PurchaseRewardCampaignForm = React.lazy(() => import("./discount-schemes/PurchaseRewardCampaignForm.jsx"));
const CustomerCreditList = React.lazy(() => import("./customer-credit/CustomerCreditList.jsx"));
const CustomerCreditForm = React.lazy(() => import("./customer-credit/CustomerCreditForm.jsx"));
const CustomerList = React.lazy(() => import("./customers/CustomerList.jsx"));
const CustomerForm = React.lazy(() => import("./customers/CustomerForm.jsx"));
const PotentialCustomerList = React.lazy(() => import("./potential-customers/PotentialCustomerList.jsx"));
const PotentialCustomerForm = React.lazy(() => import("./potential-customers/PotentialCustomerForm.jsx"));
const ProspectConversion = React.lazy(() => import("./potential-customers/ProspectConversion.jsx"));
const BulkCustomerUpload = React.lazy(() => import("./bulk-upload/BulkCustomerUpload.jsx"));
const SalesReturnList = React.lazy(() => import("./returns/SalesReturnList.jsx"));
const SalesReturnForm = React.lazy(() => import("./returns/SalesReturnForm.jsx"));
const SalesSetupPage = React.lazy(() => import("./setup/SalesSetupPage.jsx"));
const SalesReturnReportPage = React.lazy(() => import("./reports/SalesReturnReportPage.jsx"));
const SalesRegisterReportPage = React.lazy(() => import("./reports/SalesRegisterReportPage.jsx"));
const DeliveryRegisterReportPage = React.lazy(() => import("./reports/DeliveryRegisterReportPage.jsx"));
const DebtorsBalanceReportPage = React.lazy(() => import("./reports/DebtorsBalanceReportPage.jsx"));
const CustomerListReportPage = React.lazy(() => import("./reports/CustomerListReportPage.jsx"));
const ProspectiveCustomerListReportPage = React.lazy(() => import("./reports/ProspectiveCustomerListReportPage.jsx"));
const SalesProfitabilityReportPage = React.lazy(() => import("./reports/SalesProfitabilityReportPage.jsx"));
const SalesTrackingReportPage = React.lazy(() => import("./reports/SalesTrackingReportPage.jsx"));
const SalesUploadPage = React.lazy(() => import("./SalesUploadPage.jsx"));

/**
 * ActionButton component
 * Renders a standardized link button for module actions.
 * Checks permissions before rendering the button.
 * 
 * @param {Object} props
 * @param {string} props.label - Button text.
 * @param {string} props.path - Navigation target path.
 * @param {string} props.type - Button style type ("primary" or "outline").
 * @param {string} props.featureKey - RBAC feature key for permission check.
 * @param {string} props.action - Specific action required (e.g., "view", "create").
 * @returns {JSX.Element|null} The button element or null if unauthorized.
 */
const ActionButton = ({ label, path, type, featureKey, action }) => {
  const { canPerformAction } = usePermission();
  const hasPermission = canPerformAction(featureKey, action);

  if (!hasPermission) return null;

  const baseClasses =
    type === "primary" ? "btn btn-primary btn-sm" : "btn btn-outline btn-sm";

  return (
    <Link to={path} className={baseClasses}>
      {label}
    </Link>
  );
};

export const salesFeatures = [
  {
    module_key: "sales",
    label: "Quotations",
    path: "/sales/quotations",
    actions: [
      { label: "View", path: "/sales/quotations", type: "outline" },
      { label: "New", path: "/sales/quotations/new", type: "primary" }
    ],
    type: "feature",
  },
  {
    module_key: "sales",
    label: "Sales Orders",
    path: "/sales/sales-orders",
        actions: [
          { label: "View", path: "/sales/sales-orders", type: "outline" },
          { label: "New", path: "/sales/sales-orders/new", type: "primary" }
        ],
    type: "feature",
  },
  {
    module_key: "sales",
    label: "Invoices",
    path: "/sales/invoices",
        actions: [
          { label: "View", path: "/sales/invoices", type: "outline" },
          { label: "New", path: "/sales/invoices/new", type: "primary" }
        ],
    type: "feature",
  },
  {
    module_key: "sales",
    label: "Dispatch",
    path: "/sales/delivery",
        actions: [
          { label: "View", path: "/sales/delivery", type: "outline" },
          { label: "New", path: "/sales/delivery/new", type: "primary" }
        ],
    type: "feature",
  },
  {
    module_key: "sales",
    label: "Sales Issue Notes (SIN)",
    path: "/sales/issue-notes",
        actions: [
          { label: "View", path: "/sales/issue-notes", type: "outline" },
          { label: "New", path: "/sales/issue-notes/new", type: "primary" }
        ],
    type: "feature",
  },
  {
    module_key: "sales",
    label: "Pending Sales Documentation",
    path: "/sales/pending-documentation",
        actions: [
          { label: "View", path: "/sales/pending-documentation", type: "outline" }
        ],
    type: "feature",
  },
  {
    module_key: "sales",
    label: "Price Setup",
    path: "/sales/price-setup",
        actions: [
          { label: "View", path: "/sales/price-setup", type: "outline" }
        ],
    type: "feature",
  },
  {
    module_key: "sales",
    label: "Promotional Campaigns",
    path: "/sales/discount-schemes",
        actions: [
          { label: "View", path: "/sales/discount-schemes", type: "outline" },
          { label: "New", path: "/sales/discount-schemes/new", type: "primary" }
        ],
    type: "feature",
  },
  {
    module_key: "sales",
    label: "Sales Setup",
    path: "/sales/setup",
        actions: [
          { label: "View", path: "/sales/setup", type: "outline" }
        ],
    type: "feature",
  },
  {
    module_key: "sales",
    label: "Customer Setup",
    path: "/sales/customers",
        actions: [
          { label: "View", path: "/sales/customers", type: "outline" },
          { label: "New", path: "/sales/customers/new", type: "primary" }
        ],
    type: "feature",
  },
  {
    module_key: "sales",
    label: "Sales Register",
    path: "/sales/reports/sales-register",
        actions: [
          { label: "View", path: "/sales/reports/sales-register", type: "outline" }
        ],
    type: "dashboard",
  },
  {
    module_key: "sales",
    label: "Dispatch Report",
    path: "/sales/reports/delivery-register",
        actions: [
          { label: "View", path: "/sales/reports/delivery-register", type: "outline" }
        ],
    type: "dashboard",
  },
  {
    module_key: "sales",
    label: "Sales Return Report",
    path: "/sales/reports/sales-return",
        actions: [
          { label: "View", path: "/sales/reports/sales-return", type: "outline" }
        ],
    type: "dashboard",
  },
  {
    module_key: "sales",
    label: "Customer's Debt",
    path: "/sales/reports/debtors-balance",
        actions: [
          { label: "View", path: "/sales/reports/debtors-balance", type: "outline" }
        ],
    type: "dashboard",
  },
  {
    module_key: "sales",
    label: "Sales Profitability",
    path: "/sales/reports/sales-profitability",
        actions: [
          { label: "View", path: "/sales/reports/sales-profitability", type: "outline" }
        ],
    type: "dashboard",
  },
  {
    module_key: "sales",
    label: "Sales Tracking",
    path: "/sales/reports/sales-tracking",
        actions: [
          { label: "View", path: "/sales/reports/sales-tracking", type: "outline" }
        ],
    type: "dashboard",
  },
  {
    module_key: "sales",
    label: "Sales Returns",
    path: "/sales/returns",
        actions: [
          { label: "View", path: "/sales/returns", type: "outline" },
          { label: "New", path: "/sales/returns/new", type: "primary" }
        ],
    type: "feature",
  },
];

/**
        ],
    type: "feature",
  },
];

/**
 * SalesModuleHome component
 * Displays the main sales dashboard, including key statistics and module navigation sections.
 * 
 * @returns {JSX.Element} The sales module landing view.
 */
const SalesModuleHome = () => {
  const [stats, setStats] = React.useState([
    {
      rbac_key: "sales-this-month",
      icon: "🟢",
      value: "GH₵0.00",
      label: "Total Sales This Month",
      change: "",
      changeType: "neutral",
      path: "/sales/reports/invoice-summary",
      actions: [{ label: "View", path: "/sales/reports/invoice-summary", type: "outline" }],
    },
    {
      rbac_key: "average-sales-this-month",
      icon: "📊",
      value: "GH₵0.00",
      label: "Average Sales This Month",
      change: "",
      changeType: "neutral",
      path: "/sales/reports/invoice-summary",
      actions: [{ label: "View", path: "/sales/reports/invoice-summary", type: "outline" }],
    },
    {
      rbac_key: "open-quotations",
      icon: "🔵",
      value: "0",
      label: "Open Quotations",
      change: "",
      changeType: "neutral",
      path: "/sales/reports/quotation-summary",
      actions: [{ label: "View", path: "/sales/reports/quotation-summary", type: "outline" }],
    },
    {
      rbac_key: "pending-deliveries",
      icon: "🟠",
      value: "0",
      label: "Pending Deliveries",
      change: "",
      changeType: "neutral",
      path: "/sales/reports/delivery-register",
      actions: [{ label: "View", path: "/sales/reports/delivery-register", type: "outline" }],
    },
    {
      rbac_key: "overdue-invoices",
      icon: "🔴",
      value: "0",
      label: "Overdue Invoices",
      change: "",
      changeType: "neutral",
      path: "/sales/reports/ar-aging",
      actions: [{ label: "View", path: "/sales/reports/ar-aging", type: "outline" }],
    },
    {
      rbac_key: "total-revenue",
      icon: "💰",
      value: "GH₵0.00",
      label: "Total Revenue",
      change: "",
      changeType: "neutral",
      path: "/sales/reports/invoice-summary",
      actions: [{ label: "View", path: "/sales/reports/invoice-summary", type: "outline" }],
    },
    {
      rbac_key: "sales-growth",
      icon: "📈",
      value: "0%",
      label: "Sales Growth %",
      change: "",
      changeType: "neutral",
      path: "/sales/reports/monthly-sales-trend",
      actions: [{ label: "View", path: "/sales/reports/monthly-sales-trend", type: "outline" }],
    },
  ]);

  React.useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const res = await api.get("/sales/dashboard-stats");
        const data = res?.data?.data || res?.data || {};
        if (mounted) {
          const totalThisMonth = Number(data.salesThisMonth || 0);
          const avgSalesThisMonth = Number(data.avgSalesThisMonth || 0);
          const openQuotes = Number(data.openQuotations || 0);
          const pendingDelivs = Number(data.pendingDeliveries || 0);
          const overdueInvs = Number(data.overdueInvoices || 0);
          const totalRev = Number(data.totalRevenue || 0);
          const growth = String(data.salesGrowth || "0%");

          const a = moduleCardAnalytics.sales({
            pendingQuotations: openQuotes,
            convertedQuotations: data.convertedQuotations || 0,
            totalQuotations: data.totalQuotations || openQuotes,
            openOrders: pendingDelivs,
            overdueInvoices: overdueInvs,
            paidInvoices: data.paidInvoices || 0,
            totalInvoices: data.totalInvoices || overdueInvs,
            pendingDeliveries: pendingDelivs,
          });

          setStats((prev) => {
            return prev.map((s) => {
              if (s.rbac_key === "sales-this-month") {
                return {
                  ...s,
                  value: `GH₵${totalThisMonth.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                  change: growth !== "0%" ? `${growth} vs last mo` : "MTD Revenue",
                };
              }
              if (s.rbac_key === "average-sales-this-month" || s.rbac_key === "sales-avg-sales-this-month") {
                return {
                  ...s,
                  value: `GH₵${avgSalesThisMonth.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                  change: "Avg per invoice",
                };
              }
              if (s.rbac_key === "open-quotations") return { ...s, value: String(openQuotes), change: a.quotations };
              if (s.rbac_key === "pending-deliveries") return { ...s, value: String(pendingDelivs), change: a.deliveries };
              if (s.rbac_key === "overdue-invoices") return { ...s, value: String(overdueInvs) };
              if (s.rbac_key === "total-revenue") {
                return {
                  ...s,
                  value: `GH₵${totalRev.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                };
              }
              if (s.rbac_key === "sales-growth") return { ...s, value: growth };
              return s;
            });
          });
        }
      } catch (err) {
        console.error("Failed loading sales dashboard stats:", err);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <ModuleDashboard
      moduleKey="sales"
      useSectionNavigation={true}
      title="Sales Module"
      description="Customer orders, quotations, invoicing, and sales analytics"
      stats={stats}
      headerActions={[
        { label: "Dashboard", path: "/sales/dashboard", icon: "📊" },
      ]}
      sections={salesModuleSections}
      features={salesFeatures}
    />
  );
};

export const salesModuleSections = [
  {
    icon: "💳",
    title: "Sales Transactions",
    badge: "Operations",
    items: [
      {
        title: "Quotations",
        path: "/sales/quotations",
        feature_key: "quotations",
        description: "Create and manage customer quotations",
        icon: "📋",
        actions: [
          <ActionButton
            key="view"
            label="View"
            path="/sales/quotations"
            type="outline"
            featureKey="sales:quotations"
            action="view"
          />,
          <ActionButton
            key="new"
            label="New"
            path="/sales/quotations/new"
            type="primary"
            featureKey="sales:quotations"
            action="create"
          />,
        ],
      },
      {
        title: "Sales Orders",
        path: "/sales/sales-orders",
        feature_key: "sales-orders",
          description: "Process customer orders and track fulfillment",
          icon: "🛒",
          actions: [
            <ActionButton
              key="view"
              label="View"
              path="/sales/sales-orders"
              type="outline"
              featureKey="sales:sales-orders"
              action="view"
            />,
            <ActionButton
              key="new"
              label="New"
              path="/sales/sales-orders/new"
              type="primary"
              featureKey="sales:sales-orders"
              action="create"
            />,
          ],
        },
        {
          title: "Invoices",
          path: "/sales/invoices",
        
          feature_key: "invoices",
          description: "Generate and manage sales invoices",
          icon: "🧾",
          actions: [
            <ActionButton
              key="view"
              label="View"
              path="/sales/invoices"
              type="outline"
              featureKey="sales:invoices"
              action="view"
            />,
            <ActionButton
              key="new"
              label="New"
              path="/sales/invoices/new"
              type="primary"
              featureKey="sales:invoices"
              action="create"
            />,
          ],
        },
        {
          title: "Sales Upload",
          path: "/sales/sales-upload",
          feature_key: "sales-upload",
          description: "Download template and bulk upload sales invoices into the system",
          icon: "📥",
          actions: [
            <ActionButton
              key="view"
              label="View"
              path="/sales/sales-upload"
              type="outline"
              featureKey="sales:sales-upload"
              action="view"
            />,
            <ActionButton
              key="upload"
              label="Upload"
              path="/sales/sales-upload"
              type="primary"
              featureKey="sales:sales-upload"
              action="create"
            />,
          ],
        },
        {
          title: "Sales Returns",
          path: "/sales/returns",
          icon: "🔙",
          actions: [
            <ActionButton
              key="view"
              label="View"
              path="/sales/returns"
              type="outline"
              featureKey="sales:returns"
              action="view"
            />,
            <ActionButton
              key="new"
              label="New"
              path="/sales/returns/new"
              type="primary"
              featureKey="sales:returns"
              action="create"
            />,
          ],
        },
        {
          title: "Dispatch",
          path: "/sales/delivery",
        
          feature_key: "delivery",
          description: "Track product dispatches to customers",
          icon: "🚚",
          actions: [
            <ActionButton
              key="view"
              label="View"
              path="/sales/delivery"
              type="outline"
              featureKey="sales:delivery"
              action="view"
            />,
            <ActionButton
              key="new"
              label="New"
              path="/sales/delivery/new"
              type="primary"
              featureKey="sales:delivery"
              action="create"
            />,
          ],
        },
        {
          title: "Sales Issue Notes (SIN)",
          path: "/sales/issue-notes",
          feature_key: "sales-issue-notes",
          description: "Release goods before Sales Order and reconcile to Orders or Invoices",
          icon: "📦",
          actions: [
            <ActionButton
              key="view"
              label="View"
              path="/sales/issue-notes"
              type="outline"
              featureKey="sales:sales-orders"
              action="view"
            />,
            <ActionButton
              key="new"
              label="New"
              path="/sales/issue-notes/new"
              type="primary"
              featureKey="sales:sales-orders"
              action="create"
            />,
          ],
        },
      ],
    },
    {
      title: "Pricing & Discounts",
      badge: "Configuration",
      items: [
        {
          title: "Price Setup",
          path: "/sales/price-setup",
          description: "Manage standard and customer pricing",
          icon: "💰",
          actions: [
            { label: "View", path: "/sales/price-setup", type: "outline" }
          ],
        },
        {
          title: "Promotional Campaigns",
          path: "/sales/discount-schemes",
          description: "Discount campaigns, purchase reward schemes, and promotions",
          icon: "🏷️",
          actions: [
            { label: "View", path: "/sales/discount-schemes", type: "outline" },
            { label: "New", path: "/sales/discount-schemes/discount/new", type: "primary" }
          ],
        },
        {
          title: "Sales Setup",
          path: "/sales/setup",
          description: "Configure sales return reasons and return workflows",
          icon: "⚙️",
          actions: [
            { label: "View", path: "/sales/setup", type: "outline" }
          ],
        },
      ],
    },
    {
      title: "Customer Management",
      items: [
        {
          title: "Customers",
          path: "/sales/customers",
        
          feature_key: "customers",
          description: "Manage customer information and credit limits",
          icon: "👥",
          actions: [
            <ActionButton
              key="view"
              label="View"
              path="/sales/customers"
              type="outline"
              featureKey="sales:customers"
              action="view"
            />,
            <ActionButton
              key="add"
              label="Add"
              path="/sales/customers/new"
              type="primary"
              featureKey="sales:customers"
              action="create"
            />,
          ],
        },
        {
          title: "Prospective Customers",
          path: "/sales/prospect-customers",
        
          feature_key: "prospect-customers",
          description: "Manage prospective customer (leads) information",
          icon: "🔮",
          actions: [
            <ActionButton
              key="view"
              label="View"
              path="/sales/prospect-customers"
              type="outline"
              featureKey="sales:prospect-customers"
              action="view"
            />,
            <ActionButton
              key="add"
              label="Add"
              path="/sales/prospect-customers/new"
              type="primary"
              featureKey="sales:prospect-customers"
              action="create"
            />,
          ],
        },
        {
          title: "Prospect Conversion",
          path: "/sales/prospect-conversion",
        
          feature_key: "prospect-conversion",
          description:
            "Convert prospective customers into full customer accounts",
          icon: "🔄",
          actions: [
            <ActionButton
              key="convert"
              label="Convert"
              path="/sales/prospect-conversion"
              type="primary"
              featureKey="sales:customers"
              action="create"
            />,
          ],
        },
      ],
    },
    {
      title: "Analytics & Reports",
      items: [
        {
          title: "SIN Control Dashboard",
          path: "/sales/sin-dashboard",
          description: "Sales Issue Note KPIs, ageing, and reconciliation reports",
          icon: "📊",
        },
        {
          title: "Sales Register",
          path: "/sales/reports/sales-register",
        
          description: "Invoices within the selected period",
          icon: "🧾",
        },
        {
          title: "Dispatch Report",
          path: "/sales/reports/delivery-register",
        
          description: "Deliveries made to customers",
          icon: "🚚",
        },
        {
          title: "Sales Return Report",
          path: "/sales/reports/sales-return",
        
          description: "Items returned by customers",
          icon: "↩️",
        },
        {
          title: "Customer's Debt",
          path: "/sales/reports/debtors-balance",
        
          description: "Customer balances and outstanding",
          icon: "👤",
        },
        {
          title: "Sales Profitability",
          path: "/sales/reports/sales-profitability",
        
          description: "Margins and profitability by invoice",
          icon: "💹",
        },
        {
          title: "Sales Tracking",
          path: "/sales/reports/sales-tracking",
        
          description: "Track quotations → orders → deliveries → invoices",
          icon: "🔎",
        },
        {
          title: "Customer List",
          path: "/sales/reports/customer-list",
        
          description: "Export all active customers to Excel",
          icon: "👥",
        },
        {
          title: "Prospective Customer List",
          path: "/sales/reports/prospect-customer-list",
        
          description: "Export all prospective customers to Excel",
          icon: "🔮",
        },
        {
          title: "Quotation Summary",
          path: "/sales/reports/quotation-summary",
        
          description: "Track quotes",
          icon: "📋",
        },
        {
          title: "Quotation Conversion",
          path: "/sales/reports/quotation-conversion",
        
          description: "Sales effectiveness",
          icon: "✅",
        },
        {
          title: "Sales Order Status",
          path: "/sales/reports/sales-order-status",
        
          description: "Monitor active orders",
          icon: "📦",
        },
        {
          title: "Invoice Summary",
          path: "/sales/reports/invoice-summary",
        
          description: "Revenue tracking",
          icon: "🧾",
        },
        {
          title: "A/R Aging",
          path: "/sales/reports/ar-aging",
        
          description: "Overdue payments",
          icon: "⏱️",
        },
        {
          title: "Revenue by Customer",
          path: "/sales/reports/revenue-by-customer",
        
          description: "Top customers",
          icon: "👥",
        },
        {
          title: "Revenue by Product",
          path: "/sales/reports/revenue-by-product",
        
          description: "Best sellers",
          icon: "📦",
        },
        {
          title: "Discount Utilization",
          path: "/sales/reports/discount-utilization",
        
          description: "Discount control",
          icon: "🏷️",
        },
        {
          title: "Price List",
          path: "/sales/reports/price-list",
        
          description: "Monitor pricing",
          icon: "💰",
        },
        {
          title: "Monthly Sales Trend",
          path: "/sales/reports/monthly-sales-trend",
        
          description: "Executive overview",
          icon: "📈",
        },
        {
          title: "Customer Order History",
          path: "/sales/reports/customer-order-history",
        
        
          description: "Per-customer timeline",
          icon: "🗂️",
        },
        {
          title: "Customer Accounts",
          path: "/sales/reports/customer-history",
        
          description: "Complete customer transaction history including returns",
          icon: "📋",
        },
        {
          title: "Cancelled / Rejected Orders",
          path: "/sales/reports/cancelled-orders",
          description: "Identify revenue loss",
          icon: "🛑",
        },
        {
          title: "Pending Sales Documentation",
          path: "/sales/pending-documentation",
          description: "Posted SINs awaiting formal Sales Orders or Invoices",
          icon: "⏳",
        },
        {
          title: "Sales Issue Control Report",
          path: "/sales/sin-dashboard",
          description: "SIN reconciliation metrics and audit reports",
          icon: "📊",
        },
      ],
    },
  ];

/**
 * SalesHome component
 * Root router for the Sales module. Maps URL paths to specific sales components.
 * 
 * @returns {JSX.Element} The nested routes for the sales module.
 */
export default function SalesHome() {
  return (
    <ModuleLayout sections={salesModuleSections} moduleKey="sales">
      <React.Suspense
        fallback={
          <div className="flex items-center justify-center min-h-[40vh] p-8">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-[#0e3646] border-t-transparent rounded-full animate-spin" />
              <span className="text-xs text-slate-400">Loading page...</span>
            </div>
          </div>
        }
      >
        <Routes>
        <Route path="/" element={<SalesModuleHome />} />
        <Route
          path="/dashboard"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(() => import("./SalesDashboardPage.jsx")),
              )}
            </React.Suspense>
          }
        />
        <Route path="/quotations" element={<QuotationList />} />
        <Route path="/quotations/new" element={<QuotationForm />} />
        <Route path="/quotations/:id" element={<QuotationForm />} />
        <Route path="/sales-orders" element={<SalesOrderList />} />
        <Route path="/sales-orders/new" element={<SalesOrderForm />} />
        <Route path="/sales-orders/:id" element={<SalesOrderForm />} />
        <Route path="/invoices" element={<InvoiceList />} />
        <Route path="/invoices/new" element={<InvoiceForm />} />
        <Route path="/invoices/:id" element={<InvoiceForm />} />
        <Route path="/sales-upload" element={<SalesUploadPage />} />
        <Route path="sales-upload" element={<SalesUploadPage />} />
        <Route path="/delivery" element={<DeliveryList />} />
        <Route path="/delivery/new" element={<DeliveryForm />} />
        <Route path="/delivery/:id" element={<DeliveryForm />} />
        <Route path="/issue-notes" element={<SalesIssueNoteList />} />
        <Route path="/issue-notes/new" element={<SalesIssueNoteForm />} />
        <Route path="/issue-notes/:id" element={<SalesIssueNoteForm />} />
        <Route path="/pending-documentation" element={<PendingSalesDocumentationPage />} />
        <Route path="/sin-dashboard" element={<SalesIssueDashboardPage />} />
        <Route path="/price-setup" element={<PriceSetup />} />
        <Route path="/price-setup/*" element={<PriceSetup />} />
        <Route path="/discount-schemes" element={<CampaignHub />} />
        <Route path="/discount-schemes/list" element={<DiscountSchemeList />} />
        <Route path="/discount-schemes/discount" element={<DiscountSchemeList />} />
        <Route path="/discount-schemes/discount/new" element={<CampaignForm />} />
        <Route path="/discount-schemes/discount/edit/:id" element={<CampaignForm />} />
        <Route path="/discount-schemes/discount/:id" element={<CampaignForm />} />
        <Route path="/discount-schemes/new" element={<CampaignForm />} />
        <Route path="/discount-schemes/edit/:id" element={<CampaignForm />} />
        <Route path="/discount-schemes/purchase-reward" element={<PurchaseRewardCampaignList />} />
        <Route path="/discount-schemes/purchase-reward/new" element={<PurchaseRewardCampaignForm />} />
        <Route path="/discount-schemes/purchase-reward/edit/:id" element={<PurchaseRewardCampaignForm />} />
        <Route path="/discount-schemes/purchase-reward/:id" element={<PurchaseRewardCampaignForm />} />
        <Route path="/discount-schemes/purchase-rewards" element={<PurchaseRewardCampaignList />} />
        <Route path="/discount-schemes/purchase-rewards/new" element={<PurchaseRewardCampaignForm />} />
        <Route path="/discount-schemes/purchase-rewards/edit/:id" element={<PurchaseRewardCampaignForm />} />
        <Route path="/customer-credit" element={<CustomerCreditList />} />
        <Route path="/customer-credit/new" element={<CustomerCreditForm />} />
        <Route path="/customer-credit/:id" element={<CustomerCreditForm />} />
        <Route path="/customers" element={<CustomerList />} />
        <Route path="/customers/new" element={<CustomerForm />} />
        <Route path="/customers/:id" element={<CustomerForm />} />
        <Route path="/prospect-customers" element={<PotentialCustomerList />} />
        <Route path="/prospect-customers/new" element={<PotentialCustomerForm />} />
        <Route path="/prospect-customers/:id" element={<PotentialCustomerForm />} />
        <Route path="/prospect-conversion" element={<ProspectConversion />} />
        <Route path="/bulk-upload" element={<BulkCustomerUpload />} />
        <Route path="/setup" element={<SalesSetupPage />} />
        <Route
          path="/reports/customer-list"
          element={<CustomerListReportPage />}
        />
        <Route
          path="/reports/prospect-customer-list"
          element={<ProspectiveCustomerListReportPage />}
        />
        <Route
          path="/reports/quotation-summary"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/QuotationSummaryReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/quotation-conversion"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/QuotationConversionReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/sales-order-status"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/SalesOrderStatusReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/invoice-summary"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/InvoiceSummaryReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/ar-aging"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/AccountsReceivableAgingReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/revenue-by-customer"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/RevenueByCustomerReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/revenue-by-product"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/RevenueByProductReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/discount-utilization"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/DiscountUtilizationReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/price-list"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(() => import("./reports/PriceListReportPage.jsx")),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/monthly-sales-trend"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/MonthlySalesTrendReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/customer-order-history"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/CustomerOrderHistoryReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/cancelled-orders"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/CancelledOrdersReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route
          path="/reports/customer-history"
          element={
            <React.Suspense fallback={<div className="p-4">Loading...</div>}>
              {React.createElement(
                React.lazy(
                  () => import("./reports/CustomerHistoryReportPage.jsx"),
                ),
              )}
            </React.Suspense>
          }
        />
        <Route path="/reports/sales-return" element={<SalesReturnReportPage />} />
        <Route
          path="/reports/sales-register"
          element={<SalesRegisterReportPage />}
        />
        <Route
          path="/reports/delivery-register"
          element={<DeliveryRegisterReportPage />}
        />
        <Route
          path="/reports/dispatch-report"
          element={<DeliveryRegisterReportPage />}
        />
        <Route
          path="/reports/debtors-balance"
          element={<DebtorsBalanceReportPage />}
        />
        <Route
          path="/reports/sales-profitability"
          element={<SalesProfitabilityReportPage />}
        />
        <Route
          path="/reports/sales-tracking"
          element={<SalesTrackingReportPage />}
        />
        <Route path="/returns" element={<SalesReturnList />} />
        <Route path="/returns/new" element={<SalesReturnForm />} />
        <Route path="/returns/:id" element={<SalesReturnForm />} />
        <Route path="/sales-entry" element={<Navigate to="/pos/sales-entry" replace />} />
        <Route path="/sales-entry/*" element={<Navigate to="/pos/sales-entry" replace />} />
      </Routes>
      </React.Suspense>
    </ModuleLayout>
  );
}
