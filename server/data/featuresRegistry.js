/**
 * Complete Features Registry for Backend
 * Synchronized with client/src/data/modulesRegistry.js
 * Contains all modules, features, and dashboards for RBAC system
 */

export const FEATURES_REGISTRY = {
  "administration": {
    "features": [
      {
        "feature_key": "administration:roles",
        "type": "feature",
        "label": "Role Setup",
        "path": "/administration/access/roles"
      },
      {
        "feature_key": "administration:user-permissions",
        "type": "feature",
        "label": "User Permissions",
        "path": "/administration/access/user-permissions"
      },
      {
        "feature_key": "administration:user-overrides",
        "type": "feature",
        "label": "Exceptional Permissions",
        "path": "/administration/access/user-overrides"
      },
      {
        "feature_key": "administration:users",
        "type": "feature",
        "label": "User Management",
        "path": "/administration/users"
      },
      {
        "feature_key": "administration:settings",
        "type": "feature",
        "label": "Settings",
        "path": "/administration/settings"
      },
      {
        "feature_key": "administration:diagnostics",
        "type": "feature",
        "label": "Diagnostics",
        "path": "/administration/diagnostics"
      },
      {
        "feature_key": "administration:workflows",
        "type": "feature",
        "label": "Workflow Configuration",
        "path": "/administration/workflows"
      },
      {
        "feature_key": "administration:workflow-approvals",
        "type": "feature",
        "label": "Workflow Approvals",
        "path": "/administration/workflows/approvals"
      },
      {
        "feature_key": "administration:document-review",
        "type": "feature",
        "label": "Document Review",
        "path": "/administration/workflows/approvals"
      },
      {
        "feature_key": "administration:audit-log",
        "type": "feature",
        "label": "Enterprise Audit Log",
        "path": "/administration/reports/audit-log"
      },
      {
        "feature_key": "administration:dashboard-permissions",
        "type": "feature",
        "label": "Dashboard Permissions",
        "path": "/administration/dashboard-permissions"
      },
      {
        "feature_key": "administration:dashboard",
        "type": "feature",
        "label": "Administration Dashboard",
        "path": "/administration/dashboard"
      },
      {
        "feature_key": "administration:document-templates",
        "type": "feature",
        "label": "Document Templates",
        "path": "/administration/settings/templates"
      },
      {
        "feature_key": "administration:workflow-approved",
        "type": "feature",
        "label": "Approved Documents",
        "path": "/administration/workflows/approved"
      }
    ],
    "dashboards": [
      {
        "feature_key": "administration:system-log-book",
        "type": "dashboard",
        "label": "System Log Book Report",
        "path": "/administration/reports/system-log-book"
      },
      {
        "feature_key": "administration:user-login-activity",
        "type": "dashboard",
        "label": "User Login Activity Report",
        "path": "/administration/reports/user-login-activity"
      },
      {
        "feature_key": "administration:admin-active-users",
        "type": "dashboard",
        "label": "Active Users",
        "path": "/administration/reports/admin-active-users"
      },
      {
        "feature_key": "administration:admin-role-count",
        "type": "dashboard",
        "label": "Role Count",
        "path": "/administration/reports/admin-role-count"
      },
      {
        "feature_key": "administration:admin-recent-logins",
        "type": "dashboard",
        "label": "Recent Logins",
        "path": "/administration/reports/admin-recent-logins"
      }
    ]
  },
  "sales": {
    "features": [
      {
        "feature_key": "sales:quotations",
        "type": "feature",
        "label": "Quotations",
        "path": "/sales/quotations"
      },
      {
        "feature_key": "sales:sales-orders",
        "type": "feature",
        "label": "Sales Orders",
        "path": "/sales/sales-orders"
      },
      {
        "feature_key": "sales:invoices",
        "type": "feature",
        "label": "Invoices",
        "path": "/sales/invoices"
      },
      {
        "feature_key": "sales:delivery",
        "type": "feature",
        "label": "Delivery Management",
        "path": "/sales/delivery"
      },
      {
        "feature_key": "sales:customers",
        "type": "feature",
        "label": "Customer Management",
        "path": "/sales/customers"
      },
      {
        "feature_key": "sales:accountsreceivableagingreport",
        "type": "feature",
        "label": " Accounts Receivable Aging Report",
        "path": "/sales/reports/accountsreceivableagingreport"
      },
      {
        "feature_key": "sales:cancelledordersreport",
        "type": "feature",
        "label": " Cancelled Orders Report",
        "path": "/sales/reports/cancelledordersreport"
      },
      {
        "feature_key": "sales:customerhistoryreport",
        "type": "feature",
        "label": " Customer History Report",
        "path": "/sales/reports/customerhistoryreport"
      },
      {
        "feature_key": "sales:customerlistreport",
        "type": "feature",
        "label": " Customer List Report",
        "path": "/sales/reports/customerlistreport"
      },
      {
        "feature_key": "sales:customerorderhistoryreport",
        "type": "feature",
        "label": " Customer Order History Report",
        "path": "/sales/reports/customerorderhistoryreport"
      },
      {
        "feature_key": "sales:debtorsbalancereport",
        "type": "feature",
        "label": " Debtors Balance Report",
        "path": "/sales/reports/debtorsbalancereport"
      },
      {
        "feature_key": "sales:deliveryregisterreport",
        "type": "feature",
        "label": " Delivery Register Report",
        "path": "/sales/reports/deliveryregisterreport"
      },
      {
        "feature_key": "sales:discountutilizationreport",
        "type": "feature",
        "label": " Discount Utilization Report",
        "path": "/sales/reports/discountutilizationreport"
      },
      {
        "feature_key": "sales:invoicesummaryreport",
        "type": "feature",
        "label": " Invoice Summary Report",
        "path": "/sales/reports/invoicesummaryreport"
      },
      {
        "feature_key": "sales:monthlysalestrendreport",
        "type": "feature",
        "label": " Monthly Sales Trend Report",
        "path": "/sales/reports/monthlysalestrendreport"
      },
      {
        "feature_key": "sales:pricelistreport",
        "type": "feature",
        "label": " Price List Report",
        "path": "/sales/reports/pricelistreport"
      },
      {
        "feature_key": "sales:prospectivecustomerlistreport",
        "type": "feature",
        "label": " Prospective Customer List Report",
        "path": "/sales/reports/prospectivecustomerlistreport"
      },
      {
        "feature_key": "sales:quotationconversionreport",
        "type": "feature",
        "label": " Quotation Conversion Report",
        "path": "/sales/reports/quotationconversionreport"
      },
      {
        "feature_key": "sales:quotationsummaryreport",
        "type": "feature",
        "label": " Quotation Summary Report",
        "path": "/sales/reports/quotationsummaryreport"
      },
      {
        "feature_key": "sales:revenuebycustomerreport",
        "type": "feature",
        "label": " Revenue By Customer Report",
        "path": "/sales/reports/revenuebycustomerreport"
      },
      {
        "feature_key": "sales:revenuebyproductreport",
        "type": "feature",
        "label": " Revenue By Product Report",
        "path": "/sales/reports/revenuebyproductreport"
      },
      {
        "feature_key": "sales:salesorderstatusreport",
        "type": "feature",
        "label": " Sales Order Status Report",
        "path": "/sales/reports/salesorderstatusreport"
      },
      {
        "feature_key": "sales:salesprofitabilityreport",
        "type": "feature",
        "label": " Sales Profitability Report",
        "path": "/sales/reports/salesprofitabilityreport"
      },
      {
        "feature_key": "sales:salesregisterreport",
        "type": "feature",
        "label": " Sales Register Report",
        "path": "/sales/reports/salesregisterreport"
      },
      {
        "feature_key": "sales:salesreturnreport",
        "type": "feature",
        "label": " Sales Return Report",
        "path": "/sales/reports/salesreturnreport"
      },
      {
        "feature_key": "sales:salestrackingreport",
        "type": "feature",
        "label": " Sales Tracking Report",
        "path": "/sales/reports/salestrackingreport"
      },
      {
        "feature_key": "sales:returns",
        "type": "feature",
        "label": "Sales Returns",
        "path": "/sales/returns"
      },
      {
        "feature_key": "sales:price-setup",
        "type": "feature",
        "label": "Price Setup",
        "path": "/sales/price-setup"
      },
      {
        "feature_key": "sales:discount-schemes",
        "type": "feature",
        "label": "Discount Schemes",
        "path": "/sales/discount-schemes"
      },
      {
        "feature_key": "sales:customer-credit",
        "type": "feature",
        "label": "Customer Credit",
        "path": "/sales/customer-credit"
      },
      {
        "feature_key": "sales:bulk-upload",
        "type": "feature",
        "label": "Bulk Customer Upload",
        "path": "/sales/bulk-upload"
      },
      {
        "feature_key": "sales:sales-upload",
        "type": "feature",
        "label": "Sales Upload",
        "path": "/sales/sales-upload"
      },
      {
        "feature_key": "sales:prospect-customers",
        "type": "feature",
        "label": "Prospective Customers",
        "path": "/sales/prospect-customers"
      },
      {
        "feature_key": "sales:prospect-conversion",
        "type": "feature",
        "label": "Prospect Conversion",
        "path": "/sales/prospect-conversion"
      },
      {
        "feature_key": "sales:dashboard",
        "type": "feature",
        "label": "Sales Dashboard",
        "path": "/sales/dashboard"
      },
      {
        "feature_key": "sales:issue-notes",
        "type": "feature",
        "label": "Sales Issue Notes (SIN)",
        "path": "/sales/issue-notes"
      },
      {
        "feature_key": "sales:pending-documentation",
        "type": "feature",
        "label": "Pending Sales Documentation",
        "path": "/sales/pending-documentation"
      },
      {
        "feature_key": "sales:sin-dashboard",
        "type": "feature",
        "label": "SIN Control Dashboard",
        "path": "/sales/sin-dashboard"
      },
      {
        "feature_key": "sales:setup",
        "type": "feature",
        "label": "Sales Setup",
        "path": "/sales/setup"
      }
    ],
    "dashboards": [
      {
        "feature_key": "sales:sales-total-revenue",
        "type": "dashboard",
        "label": "Total Revenue",
        "path": "/sales/reports/sales-total-revenue"
      },
      {
        "feature_key": "sales:sales-pending-orders",
        "type": "dashboard",
        "label": "Pending Orders",
        "path": "/sales/reports/sales-pending-orders"
      },
      {
        "feature_key": "sales:sales-active-customers",
        "type": "dashboard",
        "label": "Active Customers",
        "path": "/sales/reports/sales-active-customers"
      },
      {
        "feature_key": "sales:sales-avg-sales-this-month",
        "type": "dashboard",
        "label": "Average Sales This Month",
        "path": "/sales/reports/sales-avg-sales-this-month"
      }
    ]
  },
  "purchase": {
    "features": [
      {
        "feature_key": "purchase:direct-purchase",
        "type": "feature",
        "label": "Direct Purchase",
        "path": "/purchase/direct-purchase"
      },
      {
        "feature_key": "purchase:general-requisitions",
        "type": "feature",
        "label": "General Requisition",
        "path": "/purchase/general-requisitions"
      },
      {
        "feature_key": "purchase:rfqs",
        "type": "feature",
        "label": "Request for Quotation",
        "path": "/purchase/rfqs"
      },
      {
        "feature_key": "purchase:supplier-quotations",
        "type": "feature",
        "label": "Supplier Quotations",
        "path": "/purchase/supplier-quotations"
      },
      {
        "feature_key": "purchase:quotation-analysis",
        "type": "feature",
        "label": "Quotation Analysis",
        "path": "/purchase/quotation-analysis"
      },
      {
        "feature_key": "purchase:purchase-orders-local",
        "type": "feature",
        "label": "Local Purchase Orders",
        "path": "/purchase/purchase-orders-local"
      },
      {
        "feature_key": "purchase:purchase-orders-import",
        "type": "feature",
        "label": "Import Purchase Orders",
        "path": "/purchase/purchase-orders-import"
      },
      {
        "feature_key": "purchase:shipping-advice",
        "type": "feature",
        "label": "Shipping Advice",
        "path": "/purchase/shipping-advice"
      },
      {
        "feature_key": "purchase:port-clearances",
        "type": "feature",
        "label": "Port Clearances",
        "path": "/purchase/port-clearances"
      },
      {
        "feature_key": "purchase:purchase-bills-local",
        "type": "feature",
        "label": "Local Purchase Bills",
        "path": "/purchase/purchase-bills-local"
      },
      {
        "feature_key": "purchase:purchase-bills-import",
        "type": "feature",
        "label": "Import Purchase Bills",
        "path": "/purchase/purchase-bills-import"
      },
      {
        "feature_key": "purchase:purchase-upload",
        "type": "feature",
        "label": "Purchase Upload",
        "path": "/purchase/purchase-upload"
      },
      {
        "feature_key": "purchase:suppliers",
        "type": "feature",
        "label": "Suppliers/Vendors",
        "path": "/purchase/suppliers"
      },
      {
        "feature_key": "purchase:service-suppliers",
        "type": "feature",
        "label": "Service Suppliers/Contractors",
        "path": "/purchase/service-suppliers"
      },
      {
        "feature_key": "purchase:procurement-pipelines",
        "type": "feature",
        "label": "Procurement Pipelines",
        "path": "/purchase/procurement-pipelines"
      },
      {
        "feature_key": "purchase:import-shipments",
        "type": "feature",
        "label": "Import Shipments",
        "path": "/purchase/import-shipments"
      },
      {
        "feature_key": "purchase:purchase-returns",
        "type": "feature",
        "label": "Purchase Returns",
        "path": "/purchase/purchase-returns"
      },
      {
        "feature_key": "purchase:cancelledpurchaseordersreport",
        "type": "feature",
        "label": " Cancelled Purchase Orders Report",
        "path": "/purchase/reports/cancelledpurchaseordersreport"
      },
      {
        "feature_key": "purchase:departmentpurchaseanalysisreport",
        "type": "feature",
        "label": " Department Purchase Analysis Report",
        "path": "/purchase/reports/departmentpurchaseanalysisreport"
      },
      {
        "feature_key": "purchase:importcostbreakdownreport",
        "type": "feature",
        "label": " Import Cost Breakdown Report",
        "path": "/purchase/reports/importcostbreakdownreport"
      },
      {
        "feature_key": "purchase:importorderlistreport",
        "type": "feature",
        "label": " Import Order List Report",
        "path": "/purchase/reports/importorderlistreport"
      },
      {
        "feature_key": "purchase:importordertrackingreport",
        "type": "feature",
        "label": " Import Order Tracking Report",
        "path": "/purchase/reports/importordertrackingreport"
      },
      {
        "feature_key": "purchase:itempurchasehistoryreport",
        "type": "feature",
        "label": " Item Purchase History Report",
        "path": "/purchase/reports/itempurchasehistoryreport"
      },
      {
        "feature_key": "purchase:leadtimeanalysisreport",
        "type": "feature",
        "label": " Lead Time Analysis Report",
        "path": "/purchase/reports/leadtimeanalysisreport"
      },
      {
        "feature_key": "purchase:localordertrackingreport",
        "type": "feature",
        "label": " Local Order Tracking Report",
        "path": "/purchase/reports/localordertrackingreport"
      },
      {
        "feature_key": "purchase:pendinggrntobillimportreport",
        "type": "feature",
        "label": " Pending Grn To Bill Import Report",
        "path": "/purchase/reports/pendinggrntobillimportreport"
      },
      {
        "feature_key": "purchase:pendinggrntobilllocalreport",
        "type": "feature",
        "label": " Pending Grn To Bill Local Report",
        "path": "/purchase/reports/pendinggrntobilllocalreport"
      },
      {
        "feature_key": "purchase:pendingshipmentdetailsreport",
        "type": "feature",
        "label": " Pending Shipment Details Report",
        "path": "/purchase/reports/pendingshipmentdetailsreport"
      },
      {
        "feature_key": "purchase:pricevariancereport",
        "type": "feature",
        "label": " Price Variance Report",
        "path": "/purchase/reports/pricevariancereport"
      },
      {
        "feature_key": "purchase:purchaseagingreport",
        "type": "feature",
        "label": " Purchase Aging Report",
        "path": "/purchase/reports/purchaseagingreport"
      },
      {
        "feature_key": "purchase:purchaseregisterreport",
        "type": "feature",
        "label": " Purchase Register Report",
        "path": "/purchase/reports/purchaseregisterreport"
      },
      {
        "feature_key": "purchase:purchasereturnsanalysisreport",
        "type": "feature",
        "label": " Purchase Returns Analysis Report",
        "path": "/purchase/reports/purchasereturnsanalysisreport"
      },
      {
        "feature_key": "purchase:purchasetrackingreport",
        "type": "feature",
        "label": " Purchase Tracking Report",
        "path": "/purchase/reports/purchasetrackingreport"
      },
      {
        "feature_key": "purchase:supplieroutstandingpayablesreport",
        "type": "feature",
        "label": " Supplier Outstanding Payables Report",
        "path": "/purchase/reports/supplieroutstandingpayablesreport"
      },
      {
        "feature_key": "purchase:supplierperformancereport",
        "type": "feature",
        "label": " Supplier Performance Report",
        "path": "/purchase/reports/supplierperformancereport"
      },
      {
        "feature_key": "purchase:supplierquotationanalysisreport",
        "type": "feature",
        "label": " Supplier Quotation Analysis Report",
        "path": "/purchase/reports/supplierquotationanalysisreport"
      },
      {
        "feature_key": "purchase:setup",
        "type": "feature",
        "label": "Purchase Setup",
        "path": "/purchase/setup"
      },
      {
        "feature_key": "purchase:dashboard",
        "type": "feature",
        "label": "Purchase Dashboard",
        "path": "/purchase/dashboard"
      },
      {
        "feature_key": "purchase:service-requests",
        "type": "feature",
        "label": "Service Requests (Procurement)",
        "path": "/purchase/service-requests"
      },
      {
        "feature_key": "purchase:service-confirmations",
        "type": "feature",
        "label": "Service Confirmations",
        "path": "/purchase/service-confirmations"
      },
      {
        "feature_key": "purchase:service-bills",
        "type": "feature",
        "label": "Service Bills",
        "path": "/purchase/service-bills"
      },
      {
        "feature_key": "purchase:reports",
        "type": "feature",
        "label": "Purchase Reports Hub",
        "path": "/purchase/reports"
      }
    ],
    "dashboards": [
      {
        "feature_key": "purchase:purchase-total-value",
        "type": "dashboard",
        "label": "Total Purchase Value",
        "path": "/purchase/reports/purchase-total-value"
      },
      {
        "feature_key": "purchase:purchase-pending-pos",
        "type": "dashboard",
        "label": "Pending POs",
        "path": "/purchase/reports/purchase-pending-pos"
      },
      {
        "feature_key": "purchase:purchase-active-suppliers",
        "type": "dashboard",
        "label": "Active Suppliers",
        "path": "/purchase/reports/purchase-active-suppliers"
      }
    ]
  },
  "inventory": {
    "features": [
      {
        "feature_key": "inventory:stock",
        "type": "feature",
        "label": "Stock Balances & Overview",
        "path": "/inventory/stock"
      },
      {
        "feature_key": "inventory:material-requisitions",
        "type": "feature",
        "label": "Material Requisitions",
        "path": "/inventory/material-requisitions"
      },
      {
        "feature_key": "inventory:stock-upload",
        "type": "feature",
        "label": "Stock Upload",
        "path": "/inventory/stock-upload"
      },
      {
        "feature_key": "inventory:stock-updation",
        "type": "feature",
        "label": "Stock Updation",
        "path": "/inventory/stock-updation"
      },
      {
        "feature_key": "inventory:stock-adjustments",
        "type": "feature",
        "label": "Stock Adjustment",
        "path": "/inventory/stock-adjustments"
      },
      {
        "feature_key": "inventory:stock-transfers",
        "type": "feature",
        "label": "Stock Transfer",
        "path": "/inventory/stock-transfers"
      },
      {
        "feature_key": "inventory:stock-verification",
        "type": "feature",
        "label": "Stock Verification",
        "path": "/inventory/stock-verification"
      },
      {
        "feature_key": "inventory:return-to-stores",
        "type": "feature",
        "label": "Return to Stores Advice",
        "path": "/inventory/return-to-stores"
      },
      {
        "feature_key": "inventory:issue-to-requirement",
        "type": "feature",
        "label": "Issue to Requirement Area",
        "path": "/inventory/issue-to-requirement"
      },
      {
        "feature_key": "inventory:transfer-acceptance",
        "type": "feature",
        "label": "Transfer Acceptance",
        "path": "/inventory/transfer-acceptance"
      },
      {
        "feature_key": "inventory:grn-local",
        "type": "feature",
        "label": "Material Receipt (GRN) - Local",
        "path": "/inventory/grn-local"
      },
      {
        "feature_key": "inventory:grn-import",
        "type": "feature",
        "label": "Material Receipt (GRN) - Import",
        "path": "/inventory/grn-import"
      },
      {
        "feature_key": "inventory:items",
        "type": "feature",
        "label": "Product Setup",
        "path": "/inventory/items"
      },
      {
        "feature_key": "inventory:item-classification",
        "type": "feature",
        "label": "Product Classification Setup",
        "path": "/inventory/item-groups"
      },
      {
        "feature_key": "inventory:unit-conversions",
        "type": "feature",
        "label": "Unit Conversion",
        "path": "/inventory/unit-conversions"
      },
      {
        "feature_key": "inventory:warehouses",
        "type": "feature",
        "label": "Warehouse Management",
        "path": "/inventory/warehouses"
      },
      {
        "feature_key": "inventory:batches",
        "type": "feature",
        "label": "Product Batches Registry",
        "path": "/inventory/batches"
      },
      {
        "feature_key": "inventory:stock-taking",
        "type": "feature",
        "label": "Stock Taking",
        "path": "/inventory/stock-taking"
      },
      {
        "feature_key": "inventory:stock-reorder",
        "type": "feature",
        "label": "Stock Reorder",
        "path": "/inventory/stock-reorder"
      },
      {
        "feature_key": "inventory:fastmovingreport",
        "type": "feature",
        "label": " Fast Moving Report",
        "path": "/inventory/reports/fastmovingreport"
      },
      {
        "feature_key": "inventory:issueregisterreport",
        "type": "feature",
        "label": " Issue Register Report",
        "path": "/inventory/reports/issueregisterreport"
      },
      {
        "feature_key": "inventory:materialreturnreport",
        "type": "feature",
        "label": " Material Return Report",
        "path": "/inventory/reports/materialreturnreport"
      },
      {
        "feature_key": "inventory:nonmovingreport",
        "type": "feature",
        "label": " Non Moving Report",
        "path": "/inventory/reports/nonmovingreport"
      },
      {
        "feature_key": "inventory:slowmovingreport",
        "type": "feature",
        "label": " Slow Moving Report",
        "path": "/inventory/reports/slowmovingreport"
      },
      {
        "feature_key": "inventory:stockadjustmentreport",
        "type": "feature",
        "label": " Stock Adjustment Report",
        "path": "/inventory/reports/stockadjustmentreport"
      },
      {
        "feature_key": "inventory:stockaginganalysisreport",
        "type": "feature",
        "label": " Stock Aging Analysis Report",
        "path": "/inventory/reports/stockaginganalysisreport"
      },
      {
        "feature_key": "inventory:stockbalancesreport",
        "type": "feature",
        "label": " Stock Balances Report",
        "path": "/inventory/reports/stockbalancesreport"
      },
      {
        "feature_key": "inventory:stocktransferregisterreport",
        "type": "feature",
        "label": " Stock Transfer Register Report",
        "path": "/inventory/reports/stocktransferregisterreport"
      },
      {
        "feature_key": "inventory:stockvaluereport",
        "type": "feature",
        "label": " Stock Value Report",
        "path": "/inventory/reports/stockvaluereport"
      },
      {
        "feature_key": "inventory:stockverificationreport",
        "type": "feature",
        "label": " Stock Verification Report",
        "path": "/inventory/reports/stockverificationreport"
      },
      {
        "feature_key": "inventory:dashboard",
        "type": "feature",
        "label": "Inventory Dashboard",
        "path": "/inventory/dashboard"
      },
      {
        "feature_key": "inventory:stock-journal",
        "type": "feature",
        "label": "Stock Journal",
        "path": "/inventory/stock-journal"
      },
      {
        "feature_key": "inventory:stock-ops",
        "type": "feature",
        "label": "Stock Updation & Verification",
        "path": "/inventory/stock-ops"
      },
      {
        "feature_key": "inventory:physical-stock-take",
        "type": "feature",
        "label": "Physical Stock Take",
        "path": "/inventory/physical-stock-take"
      },
      {
        "feature_key": "inventory:daily-stock-take",
        "type": "feature",
        "label": "Daily Stock Take",
        "path": "/inventory/daily-stock-take"
      },
      {
        "feature_key": "inventory:low-stock",
        "type": "feature",
        "label": "Low Stock Alerts",
        "path": "/inventory/alerts/low-stock"
      },
      {
        "feature_key": "inventory:health-monitor",
        "type": "feature",
        "label": "Inventory Health Monitor",
        "path": "/inventory/reports/health-monitor"
      },
      {
        "feature_key": "inventory:expired-items",
        "type": "feature",
        "label": "Expired Items Report",
        "path": "/inventory/reports/expired-items"
      },
      {
        "feature_key": "inventory:periodical-stock-summary",
        "type": "feature",
        "label": "Periodical Stock Summary",
        "path": "/inventory/reports/periodical-stock-summary"
      },
      {
        "feature_key": "inventory:periodical-stock-statement",
        "type": "feature",
        "label": "Periodical Stock Statement",
        "path": "/inventory/reports/periodical-stock-statement"
      }
    ],
    "dashboards": [
      {
        "feature_key": "inventory:inventory-total-items",
        "type": "dashboard",
        "label": "Total Items",
        "path": "/inventory/reports/inventory-total-items"
      },
      {
        "feature_key": "inventory:inventory-low-stock",
        "type": "dashboard",
        "label": "Low Stock Alerts",
        "path": "/inventory/reports/inventory-low-stock"
      },
      {
        "feature_key": "inventory:inventory-warehouses",
        "type": "dashboard",
        "label": "Active Warehouses",
        "path": "/inventory/reports/inventory-warehouses"
      }
    ]
  },
  "finance": {
    "features": [
      {
        "feature_key": "finance:journal-voucher",
        "type": "feature",
        "label": "Journal Entry",
        "path": "/finance/journal-voucher"
      },
      {
        "feature_key": "finance:payment-voucher",
        "type": "feature",
        "label": "Make Payment",
        "path": "/finance/payment-voucher"
      },
      {
        "feature_key": "finance:receipt-voucher",
        "type": "feature",
        "label": "Receive Payment",
        "path": "/finance/receipt-voucher"
      },
      {
        "feature_key": "finance:contra-voucher",
        "type": "feature",
        "label": "Contra Entry",
        "path": "/finance/contra-voucher"
      },
      {
        "feature_key": "finance:credit-note",
        "type": "feature",
        "label": "Credit Note",
        "path": "/finance/credit-note"
      },
      {
        "feature_key": "finance:debit-note",
        "type": "feature",
        "label": "Debit Note",
        "path": "/finance/debit-note"
      },
      {
        "feature_key": "finance:sales-voucher",
        "type": "feature",
        "label": "Sales Voucher",
        "path": "/finance/sales-voucher"
      },
      {
        "feature_key": "finance:purchase-voucher",
        "type": "feature",
        "label": "Purchase Voucher",
        "path": "/finance/purchase-voucher"
      },
      {
        "feature_key": "finance:chart-of-accounts",
        "type": "feature",
        "label": "Chart of Accounts",
        "path": "/finance/chart-of-accounts"
      },
      {
        "feature_key": "finance:account-groups",
        "type": "feature",
        "label": "Account Groups",
        "path": "/finance/account-groups"
      },
      {
        "feature_key": "finance:cost-centers",
        "type": "feature",
        "label": "Cost Centers",
        "path": "/finance/cost-centers"
      },
      {
        "feature_key": "finance:tax-codes",
        "type": "feature",
        "label": "Tax Codes & Deductions",
        "path": "/finance/tax-codes"
      },
      {
        "feature_key": "finance:currencies",
        "type": "feature",
        "label": "Currencies",
        "path": "/finance/currencies"
      },
      {
        "feature_key": "finance:fiscal-years",
        "type": "feature",
        "label": "Fiscal Years",
        "path": "/finance/fiscal-years"
      },
      {
        "feature_key": "finance:budget",
        "type": "feature",
        "label": "Budget Management",
        "path": "/finance/budget"
      },
      {
        "feature_key": "finance:bank-reconciliation",
        "type": "feature",
        "label": "Bank Reconciliation",
        "path": "/finance/bank-reconciliation"
      },
      {
        "feature_key": "finance:fixed-assets",
        "type": "feature",
        "label": "Fixed Assets",
        "path": "/finance/fixed-assets"
      },
      {
        "feature_key": "finance:opening-balances",
        "type": "feature",
        "label": "Opening Balances",
        "path": "/finance/opening-balances"
      },
      {
        "feature_key": "finance:import-vouchers",
        "type": "feature",
        "label": "Import Vouchers",
        "path": "/finance/vouchers/import"
      },
      {
        "feature_key": "finance:pdc-postings",
        "type": "feature",
        "label": "Post-Dated Cheques",
        "path": "/finance/pdc-postings"
      },
      {
        "feature_key": "finance:audittrailreport",
        "type": "feature",
        "label": " Audit Trail Report",
        "path": "/finance/reports/audittrailreport"
      },
      {
        "feature_key": "finance:balancesheetreport",
        "type": "feature",
        "label": " Balance Sheet Report",
        "path": "/finance/reports/balancesheetreport"
      },
      {
        "feature_key": "finance:cashflowreport",
        "type": "feature",
        "label": " Cash Flow Report",
        "path": "/finance/reports/cashflowreport"
      },
      {
        "feature_key": "finance:chartofaccountsreport",
        "type": "feature",
        "label": " Chart Of Accounts Report",
        "path": "/finance/reports/chartofaccountsreport"
      },
      {
        "feature_key": "finance:creditorsledgerreport",
        "type": "feature",
        "label": " Creditors Ledger Report",
        "path": "/finance/reports/creditorsledgerreport"
      },
      {
        "feature_key": "finance:customeroutstandingreport",
        "type": "feature",
        "label": " Customer Outstanding Report",
        "path": "/finance/reports/customeroutstandingreport"
      },
      {
        "feature_key": "finance:debtorsledgerreport",
        "type": "feature",
        "label": " Debtors Ledger Report",
        "path": "/finance/reports/debtorsledgerreport"
      },
      {
        "feature_key": "finance:generalledgerreport",
        "type": "feature",
        "label": " General Ledger Report",
        "path": "/finance/reports/generalledgerreport"
      },
      {
        "feature_key": "finance:journalreport",
        "type": "feature",
        "label": " Journal Report",
        "path": "/finance/reports/journalreport"
      },
      {
        "feature_key": "finance:outstandingreceivablereport",
        "type": "feature",
        "label": " Outstanding Receivable Report",
        "path": "/finance/reports/outstandingreceivablereport"
      },
      {
        "feature_key": "finance:paymentduereport",
        "type": "feature",
        "label": " Payment Due Report",
        "path": "/finance/reports/paymentduereport"
      },
      {
        "feature_key": "finance:profitandlossreport",
        "type": "feature",
        "label": " Profit And Loss Report",
        "path": "/finance/reports/profitandlossreport"
      },
      {
        "feature_key": "finance:profitlossocireport",
        "type": "feature",
        "label": " Statement of Profit or Loss and Other Comprehensive Income",
        "path": "/finance/reports/profit-loss-oci"
      },
      {
        "feature_key": "finance:ratioanalysisreport",
        "type": "feature",
        "label": " Ratio Analysis Report",
        "path": "/finance/reports/ratioanalysisreport"
      },
      {
        "feature_key": "finance:supplieroutstandingreport",
        "type": "feature",
        "label": " Supplier Outstanding Report",
        "path": "/finance/reports/supplieroutstandingreport"
      },
      {
        "feature_key": "finance:trialbalancereport",
        "type": "feature",
        "label": " Trial Balance Report",
        "path": "/finance/reports/trialbalancereport"
      },
      {
        "feature_key": "finance:voucherregisterreport",
        "type": "feature",
        "label": " Voucher Register Report",
        "path": "/finance/reports/voucherregisterreport"
      },
      {
        "feature_key": "finance:dashboard",
        "type": "feature",
        "label": "Finance Dashboard",
        "path": "/finance/dashboard"
      },
      {
        "feature_key": "finance:setup",
        "type": "feature",
        "label": "Finance Setup",
        "path": "/finance/setup"
      },
      {
        "feature_key": "finance:petty-cash",
        "type": "feature",
        "label": "Petty Cash Book",
        "path": "/finance/petty-cash"
      },
      {
        "feature_key": "finance:budget-dashboard",
        "type": "feature",
        "label": "Budget Dashboard",
        "path": "/finance/budget-dashboard"
      },
      {
        "feature_key": "finance:budgetvsactualreport",
        "type": "feature",
        "label": "Budget vs Actual Report",
        "path": "/finance/budgetvsactualreport"
      },
      {
        "feature_key": "finance:petty-cash-report",
        "type": "feature",
        "label": "Petty Cash Report",
        "path": "/finance/reports/petty-cash"
      },
      {
        "feature_key": "finance:tax-and-deductions-report",
        "type": "feature",
        "label": "Tax & Deductions Report",
        "path": "/finance/reports/tax-and-deductions"
      },
      {
        "feature_key": "finance:bank-reconciliation-report",
        "type": "feature",
        "label": "Bank Reconciliation Report",
        "path": "/finance/reports/bank-reconciliation-transactions"
      },
      {
        "feature_key": "finance:bank-reconciliations-summary",
        "type": "feature",
        "label": "Bank Reconciliations Summary",
        "path": "/finance/reports/bank-reconciliations"
      },
      {
        "feature_key": "finance:chart-of-accounts-graphical",
        "type": "feature",
        "label": "Graphical Chart of Accounts",
        "path": "/finance/reports/chart-of-accounts-graphical"
      }
    ],
    "dashboards": [
      {
        "feature_key": "finance:finance-cash-balance",
        "type": "dashboard",
        "label": "Cash Balance",
        "path": "/finance/reports/finance-cash-balance"
      },
      {
        "feature_key": "finance:finance-ar",
        "type": "dashboard",
        "label": "Accounts Receivable",
        "path": "/finance/reports/finance-ar"
      },
      {
        "feature_key": "finance:finance-ap",
        "type": "dashboard",
        "label": "Accounts Payable",
        "path": "/finance/reports/finance-ap"
      }
    ]
  },
  "human-resources": {
    "features": [
      {
        "feature_key": "human-resources:employees",
        "type": "feature",
        "label": "Employee Setup",
        "path": "/human-resources/employees"
      },
      {
        "feature_key": "human-resources:departments",
        "type": "feature",
        "label": "Departments",
        "path": "/human-resources/departments"
      },
      {
        "feature_key": "human-resources:designations",
        "type": "feature",
        "label": "Designations",
        "path": "/human-resources/designations"
      },
      {
        "feature_key": "human-resources:requisitions",
        "type": "feature",
        "label": "Job Requisitions",
        "path": "/human-resources/requisitions"
      },
      {
        "feature_key": "human-resources:candidates",
        "type": "feature",
        "label": "Candidates",
        "path": "/human-resources/candidates"
      },
      {
        "feature_key": "human-resources:interviews",
        "type": "feature",
        "label": "Interviews",
        "path": "/human-resources/interviews"
      },
      {
        "feature_key": "human-resources:offers",
        "type": "feature",
        "label": "Offers",
        "path": "/human-resources/offers"
      },
      {
        "feature_key": "human-resources:attendance",
        "type": "feature",
        "label": "Attendance Management",
        "path": "/human-resources/attendance"
      },
      {
        "feature_key": "human-resources:work-schedules",
        "type": "feature",
        "label": "Work Schedule Management",
        "path": "/human-resources/work-schedules"
      },
      {
        "feature_key": "human-resources:roster",
        "type": "feature",
        "label": "Roster Management",
        "path": "/human-resources/roster"
      },
      {
        "feature_key": "human-resources:leave-setup",
        "type": "feature",
        "label": "Leave Setup",
        "path": "/human-resources/leave-setup"
      },
      {
        "feature_key": "human-resources:leave-management",
        "type": "feature",
        "label": "Leave Management",
        "path": "/human-resources/leave-management"
      },
      {
        "feature_key": "human-resources:payroll",
        "type": "feature",
        "label": "Payroll Processing",
        "path": "/human-resources/payroll"
      },
      {
        "feature_key": "human-resources:payslips",
        "type": "feature",
        "label": "Payslips",
        "path": "/human-resources/payslips"
      },
      {
        "feature_key": "human-resources:salary-config",
        "type": "feature",
        "label": "Salary Configurations",
        "path": "/human-resources/salary-config"
      },
      {
        "feature_key": "human-resources:tax-config",
        "type": "feature",
        "label": "Statutory Contributions",
        "path": "/human-resources/tax-config"
      },
      {
        "feature_key": "human-resources:allowances",
        "type": "feature",
        "label": "Allowances",
        "path": "/human-resources/allowances"
      },
      {
        "feature_key": "human-resources:loans",
        "type": "feature",
        "label": "Employee Loans",
        "path": "/human-resources/loans"
      },
      {
        "feature_key": "human-resources:promotions",
        "type": "feature",
        "label": "Promotions",
        "path": "/human-resources/promotions"
      },
      {
        "feature_key": "human-resources:medical-policies",
        "type": "feature",
        "label": "Medical Policies",
        "path": "/human-resources/medical-policies"
      },
      {
        "feature_key": "human-resources:policies",
        "type": "feature",
        "label": "Policies",
        "path": "/human-resources/policies"
      },
      {
        "feature_key": "human-resources:setup",
        "type": "feature",
        "label": "HR Setup",
        "path": "/human-resources/setup"
      },
      {
        "feature_key": "human-resources:hr-reports",
        "type": "feature",
        "label": "HR Reports",
        "path": "/human-resources/hr-reports"
      },
      {
        "feature_key": "human-resources:dashboard",
        "type": "feature",
        "label": "HR Dashboard",
        "path": "/human-resources/dashboard"
      },
      {
        "feature_key": "human-resources:organogram",
        "type": "feature",
        "label": "Organization Chart (Organogram)",
        "path": "/human-resources/organogram"
      },
      {
        "feature_key": "human-resources:biometric-clock",
        "type": "feature",
        "label": "Biometric Clock Kiosk",
        "path": "/human-resources/biometric-clock"
      },
      {
        "feature_key": "human-resources:biometric-analytics",
        "type": "feature",
        "label": "Biometric Analytics",
        "path": "/human-resources/biometric-analytics"
      },
      {
        "feature_key": "human-resources:biometric-devices",
        "type": "feature",
        "label": "Biometric Devices",
        "path": "/human-resources/biometric-devices"
      },
      {
        "feature_key": "human-resources:timesheet",
        "type": "feature",
        "label": "Timesheet Management",
        "path": "/human-resources/timesheet"
      },
      {
        "feature_key": "human-resources:timesheet-report",
        "type": "feature",
        "label": "Timesheet Report",
        "path": "/human-resources/timesheet-report"
      },
      {
        "feature_key": "human-resources:leave-apply",
        "type": "feature",
        "label": "Leave Application",
        "path": "/human-resources/leave/apply"
      },
      {
        "feature_key": "human-resources:leave-records",
        "type": "feature",
        "label": "Leave Records",
        "path": "/human-resources/leave/records"
      },
      {
        "feature_key": "human-resources:leave-scheduling",
        "type": "feature",
        "label": "Leave Scheduling",
        "path": "/human-resources/leave-scheduling"
      },
      {
        "feature_key": "human-resources:leave-roster",
        "type": "feature",
        "label": "Leave Roster",
        "path": "/human-resources/leave-roster"
      },
      {
        "feature_key": "human-resources:leave-balances",
        "type": "feature",
        "label": "Leave Balances",
        "path": "/human-resources/leave-balances"
      },
      {
        "feature_key": "human-resources:manual-components",
        "type": "feature",
        "label": "Manual Payroll Components",
        "path": "/human-resources/payroll/manual-components"
      },
      {
        "feature_key": "human-resources:salary-exemptions",
        "type": "feature",
        "label": "Salary Exemptions & Holds",
        "path": "/human-resources/payroll/salary-exemptions"
      },
      {
        "feature_key": "human-resources:salary-posting",
        "type": "feature",
        "label": "Salary Posting",
        "path": "/human-resources/payroll/salary-posting"
      },
      {
        "feature_key": "human-resources:tax-reliefs",
        "type": "feature",
        "label": "Tax Reliefs",
        "path": "/human-resources/tax-reliefs"
      },
      {
        "feature_key": "human-resources:loan-requests",
        "type": "feature",
        "label": "Loan Requests",
        "path": "/human-resources/loan-requests"
      },
      {
        "feature_key": "human-resources:performance-appraisal",
        "type": "feature",
        "label": "Performance Appraisal",
        "path": "/human-resources/performance/appraisal"
      },
      {
        "feature_key": "human-resources:performance-submit",
        "type": "feature",
        "label": "Submit Appraisals",
        "path": "/human-resources/performance/submit"
      },
      {
        "feature_key": "human-resources:performance-kpis",
        "type": "feature",
        "label": "KPI Setup",
        "path": "/human-resources/performance/kpis"
      },
      {
        "feature_key": "human-resources:training",
        "type": "feature",
        "label": "Training Programs",
        "path": "/human-resources/training"
      },
      {
        "feature_key": "human-resources:training-history",
        "type": "feature",
        "label": "Training History",
        "path": "/human-resources/training/history"
      },
      {
        "feature_key": "human-resources:exit-clearance",
        "type": "feature",
        "label": "Exit & Offboarding Clearance",
        "path": "/human-resources/exit/clearance"
      },
      {
        "feature_key": "human-resources:ssf-report",
        "type": "feature",
        "label": "SSF Report",
        "path": "/human-resources/reports/ssf"
      },
      {
        "feature_key": "human-resources:paye-report",
        "type": "feature",
        "label": "PAYE Report",
        "path": "/human-resources/reports/paye"
      },
      {
        "feature_key": "human-resources:salaries-report",
        "type": "feature",
        "label": "Salaries Report",
        "path": "/human-resources/reports/salaries"
      },
      {
        "feature_key": "human-resources:monthly-payroll-report",
        "type": "feature",
        "label": "Monthly Payroll Report",
        "path": "/human-resources/reports/monthly-payroll"
      }
    ],
    "dashboards": []
  },
  "maintenance": {
    "features": [
      {
        "feature_key": "maintenance:assets",
        "type": "feature",
        "label": "Asset Management",
        "path": "/maintenance/assets"
      },
      {
        "feature_key": "maintenance:equipment",
        "type": "feature",
        "label": "Equipment",
        "path": "/maintenance/equipment"
      },
      {
        "feature_key": "maintenance:contracts",
        "type": "feature",
        "label": "Maintenance Contracts",
        "path": "/maintenance/contracts"
      },
      {
        "feature_key": "maintenance:maintenance-requests",
        "type": "feature",
        "label": "Maintenance Requests",
        "path": "/maintenance/maintenance-requests"
      },
      {
        "feature_key": "maintenance:job-orders",
        "type": "feature",
        "label": "Job Orders",
        "path": "/maintenance/job-orders"
      },
      {
        "feature_key": "maintenance:pm-schedules",
        "type": "feature",
        "label": "PM Schedules",
        "path": "/maintenance/pm-schedules"
      },
      {
        "feature_key": "maintenance:schedules",
        "type": "feature",
        "label": "Maintenance Schedules",
        "path": "/maintenance/schedules"
      },
      {
        "feature_key": "maintenance:rosters",
        "type": "feature",
        "label": "Maintenance Rosters",
        "path": "/maintenance/rosters"
      },
      {
        "feature_key": "maintenance:maintenance-reports",
        "type": "feature",
        "label": "Maintenance Reports",
        "path": "/maintenance/maintenance-reports"
      },
      {
        "feature_key": "maintenance:setup",
        "type": "feature",
        "label": "Maintenance Setup",
        "path": "/maintenance/setup"
      },
      {
        "feature_key": "maintenance:material-receipts",
        "type": "feature",
        "label": "Material Receipts",
        "path": "/maintenance/material-receipts"
      },
      {
        "feature_key": "maintenance:dashboard",
        "type": "feature",
        "label": "Maintenance Dashboard",
        "path": "/maintenance/dashboard"
      },
      {
        "feature_key": "maintenance:work-orders",
        "type": "feature",
        "label": "Work Orders",
        "path": "/maintenance/work-orders"
      }
    ],
    "dashboards": [
      {
        "feature_key": "maintenance:maint-open-work-orders",
        "type": "dashboard",
        "label": "Open Work Orders",
        "path": "/maintenance/reports/maint-open-work-orders"
      },
      {
        "feature_key": "maintenance:maint-assets-in-maint",
        "type": "dashboard",
        "label": "Assets in Maintenance",
        "path": "/maintenance/reports/maint-assets-in-maint"
      },
      {
        "feature_key": "maintenance:maint-total-assets",
        "type": "dashboard",
        "label": "Total Assets",
        "path": "/maintenance/reports/maint-total-assets"
      }
    ]
  },
  "production": {
    "features": [
      {
        "feature_key": "production:stock",
        "type": "feature",
        "label": "Production Stock Overview",
        "path": "/production/stock"
      },
      {
        "feature_key": "production:boms",
        "type": "feature",
        "label": "Bills of Materials",
        "path": "/production/boms"
      },
      {
        "feature_key": "production:routings",
        "type": "feature",
        "label": "Routing & Operations",
        "path": "/production/routings"
      },
      {
        "feature_key": "production:work-orders",
        "type": "feature",
        "label": "Work Orders",
        "path": "/production/work-orders"
      },
      {
        "feature_key": "production:production-planning",
        "type": "feature",
        "label": "Production Planning",
        "path": "/production/production-planning"
      },
      {
        "feature_key": "production:job-cards",
        "type": "feature",
        "label": "Job Cards",
        "path": "/production/job-cards"
      },
      {
        "feature_key": "production:warehouse-stock-report",
        "type": "feature",
        "label": "Production Warehouse Stock Report",
        "path": "/production/reports/warehouse-stock"
      },
      {
        "feature_key": "production:setup",
        "type": "feature",
        "label": "Manufacturing Setup",
        "path": "/production/setup"
      },
      {
        "feature_key": "production:dashboard",
        "type": "feature",
        "label": "Production Dashboard",
        "path": "/production/dashboard"
      },
      {
        "feature_key": "production:processes",
        "type": "feature",
        "label": "Manufacturing Processes",
        "path": "/production/setup/processes"
      },
      {
        "feature_key": "production:daily-planning",
        "type": "feature",
        "label": "Daily Production Planning",
        "path": "/production/planning/daily"
      },
      {
        "feature_key": "production:material-requirements",
        "type": "feature",
        "label": "Material Requirements & Shortages",
        "path": "/production/planning/requirements"
      },
      {
        "feature_key": "production:material-requisition",
        "type": "feature",
        "label": "Production Material Requisition",
        "path": "/production/execution/material-requisition"
      },
      {
        "feature_key": "production:material-receipt",
        "type": "feature",
        "label": "Production Material Receipt",
        "path": "/production/execution/material-receipt"
      },
      {
        "feature_key": "production:material-utilization",
        "type": "feature",
        "label": "Production Material Utilization",
        "path": "/production/execution/material-utilization"
      },
      {
        "feature_key": "production:output",
        "type": "feature",
        "label": "Production Output & QC Entry",
        "path": "/production/execution/output"
      },
      {
        "feature_key": "production:qc",
        "type": "feature",
        "label": "Quality Control Inspections",
        "path": "/production/execution/qc"
      },
      {
        "feature_key": "production:fg-transfer",
        "type": "feature",
        "label": "Finished Goods Transfer",
        "path": "/production/execution/fg-transfer"
      },
      {
        "feature_key": "production:inventory-journal",
        "type": "feature",
        "label": "Production Inventory Journal",
        "path": "/production/inventory/journal"
      },
      {
        "feature_key": "production:production-detail-report",
        "type": "feature",
        "label": "Production Detail Report",
        "path": "/production/reports/production-detail"
      },
      {
        "feature_key": "production:production-summary-report",
        "type": "feature",
        "label": "Production Summary Report",
        "path": "/production/reports/summary"
      },
      {
        "feature_key": "production:costing-report",
        "type": "feature",
        "label": "Production Costing Report",
        "path": "/production/reports/costing"
      },
      {
        "feature_key": "production:efficiency-report",
        "type": "feature",
        "label": "Production Efficiency Report",
        "path": "/production/reports/efficiency"
      },
      {
        "feature_key": "production:variance-report",
        "type": "feature",
        "label": "Production Variance Report",
        "path": "/production/reports/variance"
      },
      {
        "feature_key": "production:bom-explosion-report",
        "type": "feature",
        "label": "BOM Explosion Report",
        "path": "/production/reports/bom-explosion"
      },
      {
        "feature_key": "production:machines-report",
        "type": "feature",
        "label": "Equipment & Machines Report",
        "path": "/production/reports/machines"
      }
    ],
    "dashboards": [
      {
        "feature_key": "production:prod-active-orders",
        "type": "dashboard",
        "label": "Active Production Orders",
        "path": "/production/reports/prod-active-orders"
      },
      {
        "feature_key": "production:prod-completed-orders",
        "type": "dashboard",
        "label": "Completed Orders",
        "path": "/production/reports/prod-completed-orders"
      },
      {
        "feature_key": "production:prod-yield",
        "type": "dashboard",
        "label": "Production Yield",
        "path": "/production/reports/prod-yield"
      }
    ]
  },
  "project-management": {
    "features": [
      {
        "feature_key": "project-management:projects",
        "type": "feature",
        "label": "Projects",
        "path": "/project-management/projects"
      },
      {
        "feature_key": "project-management:tasks",
        "type": "feature",
        "label": "Task Management",
        "path": "/project-management/tasks"
      },
      {
        "feature_key": "project-management:milestones",
        "type": "feature",
        "label": "Milestones",
        "path": "/project-management/milestones"
      },
      {
        "feature_key": "project-management:resources",
        "type": "feature",
        "label": "Resource Management",
        "path": "/project-management/resources"
      },
      {
        "feature_key": "project-management:expenses",
        "type": "feature",
        "label": "Project Expenses",
        "path": "/project-management/expenses"
      },
      {
        "feature_key": "project-management:setup",
        "type": "feature",
        "label": "Project Setup",
        "path": "/project-management/setup"
      },
      {
        "feature_key": "project-management:material-requisitions",
        "type": "feature",
        "label": "Material Requisitions",
        "path": "/project-management/material-requisitions"
      },
      {
        "feature_key": "project-management:material-utilizations",
        "type": "feature",
        "label": "Material Utilizations",
        "path": "/project-management/material-utilizations"
      },
      {
        "feature_key": "project-management:material-receipts",
        "type": "feature",
        "label": "Material Receipts",
        "path": "/project-management/material-receipts"
      },
      {
        "feature_key": "project-management:project-orders",
        "type": "feature",
        "label": "Client's Orders",
        "path": "/project-management/project-orders"
      },
      {
        "feature_key": "project-management:purchase-requisition",
        "type": "feature",
        "label": "Purchase Requisition",
        "path": "/project-management/purchase-requisition"
      },
      {
        "feature_key": "project-management:project-reports",
        "type": "feature",
        "label": "Project Reports",
        "path": "/project-management/project-reports"
      },
      {
        "feature_key": "project-management:project-status-report",
        "type": "feature",
        "label": "Project Status Report",
        "path": "/project-management/reports/project-status"
      },
      {
        "feature_key": "project-management:project-income-report",
        "type": "feature",
        "label": "Project Income Report",
        "path": "/project-management/reports/project-income"
      },
      {
        "feature_key": "project-management:project-expense-report",
        "type": "feature",
        "label": "Project Expense Report",
        "path": "/project-management/reports/project-expense"
      },
      {
        "feature_key": "project-management:project-expense-income-report",
        "type": "feature",
        "label": "Project Expense and Income Report",
        "path": "/project-management/reports/project-expense-income"
      },
      {
        "feature_key": "project-management:tenders",
        "type": "feature",
        "label": "Tenders & Bidding",
        "path": "/project-management/tenders"
      },
      {
        "feature_key": "project-management:boqs",
        "type": "feature",
        "label": "Bill of Quantities (BOQ)",
        "path": "/project-management/boqs"
      },
      {
        "feature_key": "project-management:costing",
        "type": "feature",
        "label": "Project Costing & Estimation",
        "path": "/project-management/costing"
      },
      {
        "feature_key": "project-management:cost-categories",
        "type": "feature",
        "label": "Cost Categories",
        "path": "/project-management/cost-categories"
      },
      {
        "feature_key": "project-management:cost-control",
        "type": "feature",
        "label": "Project Cost Control & Budget Management",
        "path": "/project-management/cost-control"
      },
      {
        "feature_key": "project-management:gantt",
        "type": "feature",
        "label": "Gantt Chart",
        "path": "/project-management/gantt"
      },
      {
        "feature_key": "project-management:task-calendar",
        "type": "feature",
        "label": "Task Calendar",
        "path": "/project-management/calendar"
      },
      {
        "feature_key": "project-management:daily-reports",
        "type": "feature",
        "label": "Daily Site Diary (DSR)",
        "path": "/project-management/daily-reports"
      },
      {
        "feature_key": "project-management:subcontractors",
        "type": "feature",
        "label": "Subcontractor Agreements & IPCs",
        "path": "/project-management/subcontracts"
      },
      {
        "feature_key": "project-management:service-bills",
        "type": "feature",
        "label": "Subcontractor Bills & Claims",
        "path": "/project-management/service-bills"
      },
      {
        "feature_key": "project-management:client-valuations",
        "type": "feature",
        "label": "Client Valuations",
        "path": "/project-management/client-valuations"
      },
      {
        "feature_key": "project-management:payment-applications",
        "type": "feature",
        "label": "Interim Payment Applications (IPAs)",
        "path": "/project-management/payment-applications"
      },
      {
        "feature_key": "project-management:variations",
        "type": "feature",
        "label": "Variations & Change Orders",
        "path": "/project-management/variations"
      },
      {
        "feature_key": "project-management:quality-control",
        "type": "feature",
        "label": "Quality Control (QA/QC)",
        "path": "/project-management/quality-control"
      },
      {
        "feature_key": "project-management:safety",
        "type": "feature",
        "label": "Safety Management (HSE)",
        "path": "/project-management/safety"
      },
      {
        "feature_key": "project-management:documents",
        "type": "feature",
        "label": "Drawings & Documents",
        "path": "/project-management/documents"
      },
      {
        "feature_key": "project-management:rfis",
        "type": "feature",
        "label": "RFIs (Requests for Information)",
        "path": "/project-management/rfis"
      },
      {
        "feature_key": "project-management:equipment-logs",
        "type": "feature",
        "label": "Plant & Equipment Logs",
        "path": "/project-management/equipment-logs"
      },
      {
        "feature_key": "project-management:mindmap",
        "type": "feature",
        "label": "Project Mindmap",
        "path": "/project-management/mindmap"
      },
      {
        "feature_key": "project-management:notes",
        "type": "feature",
        "label": "Project Notes",
        "path": "/project-management/notes"
      },
      {
        "feature_key": "project-management:plan",
        "type": "feature",
        "label": "Project Plan",
        "path": "/project-management/plan"
      },
      {
        "feature_key": "project-management:quotations",
        "type": "feature",
        "label": "Project Quotations",
        "path": "/project-management/quotations"
      },
      {
        "feature_key": "project-management:project-invoices",
        "type": "feature",
        "label": "Project Invoices",
        "path": "/project-management/project-invoices"
      },
      {
        "feature_key": "project-management:purchase-requisitions",
        "type": "feature",
        "label": "Purchase Requisition",
        "path": "/project-management/purchase-requisitions"
      },
      {
        "feature_key": "project-management:income",
        "type": "feature",
        "label": "Project Income",
        "path": "/project-management/income"
      },
      {
        "feature_key": "project-management:schedule",
        "type": "feature",
        "label": "Planning & CPM Schedule",
        "path": "/project-management/schedule"
      },
      {
        "feature_key": "project-management:subcontracts",
        "type": "feature",
        "label": "Subcontractor Agreements & IPCs",
        "path": "/project-management/subcontracts"
      },
      {
        "feature_key": "project-management:pm-service-bills",
        "type": "feature",
        "label": "Subcontractor Bills & Claims",
        "path": "/project-management/pm-service-bills"
      },
      {
        "feature_key": "project-management:closure",
        "type": "feature",
        "label": "Project Handover & Closeout",
        "path": "/project-management/closure"
      },
      {
        "feature_key": "project-management:snags",
        "type": "feature",
        "label": "Defect & Issue Management",
        "path": "/project-management/snags"
      },
      {
        "feature_key": "project-management:final-accounts",
        "type": "feature",
        "label": "Final Account & Retention Release",
        "path": "/project-management/final-accounts"
      },
      {
        "feature_key": "project-management:scopes",
        "type": "feature",
        "label": "Project Scopes & Deliverables",
        "path": "/project-management/scopes"
      },
      {
        "feature_key": "project-management:costing-categories",
        "type": "feature",
        "label": "Cost Categories",
        "path": "/project-management/costing-categories"
      },
      {
        "feature_key": "project-management:gantt-chart",
        "type": "feature",
        "label": "Gantt Chart & Timeline",
        "path": "/project-management/gantt-chart"
      },
      {
        "feature_key": "project-management:critical-path",
        "type": "feature",
        "label": "Critical Path Method (CPM)",
        "path": "/project-management/critical-path"
      },
      {
        "feature_key": "project-management:payment-claims",
        "type": "feature",
        "label": "Progress Payment Claims",
        "path": "/project-management/payment-claims"
      },
      {
        "feature_key": "project-management:risk-management",
        "type": "feature",
        "label": "Risk Management & Assessment",
        "path": "/project-management/risk-management"
      },
      {
        "feature_key": "project-management:temporal-warehouses",
        "type": "feature",
        "label": "Site Temporal Warehouses Report",
        "path": "/project-management/temporal-warehouses"
      },
      {
        "feature_key": "project-management:pm-warehouse-stock",
        "type": "feature",
        "label": "Site Warehouse Stock Report",
        "path": "/project-management/pm-warehouse-stock"
      },
      {
        "feature_key": "project-management:cost-variance-report",
        "type": "feature",
        "label": "Cost & Budget Variance Report",
        "path": "/project-management/cost-variance-report"
      },
      {
        "feature_key": "project-management:resource-allocation-report",
        "type": "feature",
        "label": "Resource Allocation Report",
        "path": "/project-management/resource-allocation-report"
      },
      {
        "feature_key": "project-management:calendar",
        "type": "feature",
        "label": "Task Calendar",
        "path": "/project-management/calendar"
      },
      {
        "feature_key": "project-management:tasks-assignment",
        "type": "feature",
        "label": "Task Assignment (Kanban)",
        "path": "/project-management/tasks/assignment"
      },
      {
        "feature_key": "project-management:tasks-execution",
        "type": "feature",
        "label": "Task Execution",
        "path": "/project-management/tasks/execution"
      },
      {
        "feature_key": "project-management:timeline",
        "type": "feature",
        "label": "Project Timeline",
        "path": "/project-management/timeline"
      },
      {
        "feature_key": "project-management:schedule-monitoring",
        "type": "feature",
        "label": "Schedule Monitoring",
        "path": "/project-management/schedule-monitoring"
      },
      {
        "feature_key": "project-management:client-progress-assessments",
        "type": "feature",
        "label": "Client Progress Assessments",
        "path": "/project-management/client-progress-assessments"
      },
      {
        "feature_key": "project-management:milestone-roadmap-report",
        "type": "feature",
        "label": "Milestone Roadmap Report",
        "path": "/project-management/reports/milestone-roadmap"
      },
      {
        "feature_key": "project-management:workplan-wbs-report",
        "type": "feature",
        "label": "Work Plan & WBS Execution Report",
        "path": "/project-management/reports/workplan-wbs"
      },
      {
        "feature_key": "project-management:task-execution-report",
        "type": "feature",
        "label": "Task Execution & Delay Log Report",
        "path": "/project-management/reports/task-execution"
      },
      {
        "feature_key": "project-management:task-management-report",
        "type": "feature",
        "label": "Task Management Report",
        "path": "/project-management/reports/task-management"
      }
    ],
    "dashboards": [
      {
        "feature_key": "project-management:dashboard",
        "type": "dashboard",
        "label": "Project Dashboard",
        "path": "/project-management/dashboard"
      },
      {
        "feature_key": "project-management:pm-total-projects",
        "type": "dashboard",
        "label": "Total Projects",
        "path": "/project-management"
      },
      {
        "feature_key": "project-management:pm-active-projects",
        "type": "dashboard",
        "label": "Active Projects",
        "path": "/project-management"
      },
      {
        "feature_key": "project-management:pm-open-tasks",
        "type": "dashboard",
        "label": "Open Tasks",
        "path": "/project-management"
      },
      {
        "feature_key": "project-management:pm-overdue-tasks",
        "type": "dashboard",
        "label": "Overdue Tasks",
        "path": "/project-management"
      },
      {
        "feature_key": "project-management:pm-total-milestones",
        "type": "dashboard",
        "label": "Total Milestones",
        "path": "/project-management"
      },
      {
        "feature_key": "project-management:pm-achieved-milestones",
        "type": "dashboard",
        "label": "Achieved Milestones",
        "path": "/project-management"
      },
      {
        "feature_key": "project-management:pm-total-budget",
        "type": "dashboard",
        "label": "Total Project Budget",
        "path": "/project-management"
      },
      {
        "feature_key": "project-management:pm-logged-hours",
        "type": "dashboard",
        "label": "Total Logged Hours",
        "path": "/project-management"
      },
      {
        "feature_key": "project-management:pm-pending-requisitions",
        "type": "dashboard",
        "label": "Pending Requisitions",
        "path": "/project-management"
      },
      {
        "feature_key": "project-management:pm-open-claims",
        "type": "dashboard",
        "label": "Open Payment Claims",
        "path": "/project-management"
      },
      {
        "feature_key": "project-management:pm-active-variations",
        "type": "dashboard",
        "label": "Active Variations",
        "path": "/project-management"
      },
      {
        "feature_key": "project-management:pm-open-snags",
        "type": "dashboard",
        "label": "Open Snags & Issues",
        "path": "/project-management"
      }
    ]
  },
  "pos": {
    "features": [
      {
        "feature_key": "pos:sales-entry",
        "type": "feature",
        "label": "Sales Entry",
        "path": "/pos/sales-entry"
      },
      {
        "feature_key": "pos:day-management",
        "type": "feature",
        "label": "Start/End Business Day",
        "path": "/pos/day-management"
      },
      {
        "feature_key": "pos:cash-collection",
        "type": "feature",
        "label": "Cash Collection",
        "path": "/pos/cash-collection"
      },
      {
        "feature_key": "pos:invoices",
        "type": "feature",
        "label": "POS Invoices",
        "path": "/pos/invoices"
      },
      {
        "feature_key": "pos:post-to-finance",
        "type": "feature",
        "label": "Post to Finance",
        "path": "/pos/post-to-finance"
      },
      {
        "feature_key": "pos:returns",
        "type": "feature",
        "label": "POS Returns",
        "path": "/pos/returns"
      },
      {
        "feature_key": "pos:register",
        "type": "feature",
        "label": "POS Register",
        "path": "/pos/register"
      },
      {
        "feature_key": "pos:direct-purchase",
        "type": "feature",
        "label": "Direct Purchase",
        "path": "/pos/direct-purchase"
      },
      {
        "feature_key": "pos:items",
        "type": "feature",
        "label": "Store Inventory",
        "path": "/pos/store-inventory"
      },
      {
        "feature_key": "pos:reports",
        "type": "feature",
        "label": "POS Reports",
        "path": "/pos/reports"
      },
      {
        "feature_key": "pos:dashboard",
        "type": "feature",
        "label": "POS Dashboard",
        "path": "/pos/dashboard"
      },
      {
        "feature_key": "pos:customer-history",
        "type": "feature",
        "label": "Customer Accounts",
        "path": "/pos/customer-history"
      },
      {
        "feature_key": "pos:on-hold",
        "type": "feature",
        "label": "On-Hold Sales",
        "path": "/pos/holds"
      },
      {
        "feature_key": "pos:reconciliation",
        "type": "feature",
        "label": "Sync Reconciliation",
        "path": "/pos/reconciliation"
      },
      {
        "feature_key": "pos:setup",
        "type": "feature",
        "label": "POS Setup",
        "path": "/pos/setup"
      }
    ],
    "dashboards": [
      {
        "feature_key": "pos:pos-today-sales",
        "type": "dashboard",
        "label": "Today Sales",
        "path": "/pos/reports/pos-today-sales"
      },
      {
        "feature_key": "pos:pos-total-transactions",
        "type": "dashboard",
        "label": "Total Transactions",
        "path": "/pos/reports/pos-total-transactions"
      },
      {
        "feature_key": "pos:pos-avg-order",
        "type": "dashboard",
        "label": "Average Order Value",
        "path": "/pos/reports/pos-avg-order"
      }
    ]
  },
  "business-intelligence": {
    "features": [
      {
        "feature_key": "business-intelligence:executive-dashboard",
        "type": "feature",
        "label": "Executive Dashboard",
        "path": "/business-intelligence/executive-dashboard"
      },
      {
        "feature_key": "business-intelligence:data-sources",
        "type": "feature",
        "label": "Data Sources & Ingestion",
        "path": "/business-intelligence/data-sources"
      },
      {
        "feature_key": "business-intelligence:datasets",
        "type": "feature",
        "label": "Analytical Datasets",
        "path": "/business-intelligence/datasets"
      },
      {
        "feature_key": "business-intelligence:data-prep",
        "type": "feature",
        "label": "Data Preparation Studio",
        "path": "/business-intelligence/data-prep"
      },
      {
        "feature_key": "business-intelligence:data-models",
        "type": "feature",
        "label": "Data Models & Star Schema",
        "path": "/business-intelligence/data-models"
      },
      {
        "feature_key": "business-intelligence:etl-pipelines",
        "type": "feature",
        "label": "ETL Pipelines Manager",
        "path": "/business-intelligence/etl-pipelines"
      },
      {
        "feature_key": "business-intelligence:data-quality",
        "type": "feature",
        "label": "Data Quality & Quarantine",
        "path": "/business-intelligence/data-quality"
      },
      {
        "feature_key": "business-intelligence:multidimensional",
        "type": "feature",
        "label": "Multidimensional Slicing",
        "path": "/business-intelligence/multidimensional"
      },
      {
        "feature_key": "business-intelligence:insights",
        "type": "feature",
        "label": "Automated Exceptions",
        "path": "/business-intelligence/insights"
      },
      {
        "feature_key": "business-intelligence:dashboard-builder",
        "type": "feature",
        "label": "Dashboard Builder",
        "path": "/business-intelligence/dashboard-builder"
      },
      {
        "feature_key": "business-intelligence:dashboards",
        "type": "feature",
        "label": "Custom Dashboards",
        "path": "/business-intelligence/dashboards"
      },
      {
        "feature_key": "business-intelligence:financial",
        "type": "feature",
        "label": "Financial Analytics",
        "path": "/business-intelligence/financial"
      },
      {
        "feature_key": "business-intelligence:inventory",
        "type": "feature",
        "label": "Inventory Analytics",
        "path": "/business-intelligence/inventory"
      },
      {
        "feature_key": "business-intelligence:purchase",
        "type": "feature",
        "label": "Purchase Analytics",
        "path": "/business-intelligence/purchase"
      },
      {
        "feature_key": "business-intelligence:hr",
        "type": "feature",
        "label": "HR Analytics",
        "path": "/business-intelligence/hr"
      },
      {
        "feature_key": "business-intelligence:maintenance",
        "type": "feature",
        "label": "Maintenance Analytics",
        "path": "/business-intelligence/maintenance"
      },
      {
        "feature_key": "business-intelligence:production",
        "type": "feature",
        "label": "Production Analytics",
        "path": "/business-intelligence/production"
      },
      {
        "feature_key": "business-intelligence:projects",
        "type": "feature",
        "label": "Project Analytics",
        "path": "/business-intelligence/projects"
      },
      {
        "feature_key": "business-intelligence:transport",
        "type": "feature",
        "label": "Transport Analytics",
        "path": "/business-intelligence/transport"
      },
      {
        "feature_key": "business-intelligence:service",
        "type": "feature",
        "label": "Service Analytics",
        "path": "/business-intelligence/service"
      },
      {
        "feature_key": "business-intelligence:pos",
        "type": "feature",
        "label": "POS Analytics",
        "path": "/business-intelligence/pos"
      },
      {
        "feature_key": "business-intelligence:administration",
        "type": "feature",
        "label": "Administration Analytics",
        "path": "/business-intelligence/administration"
      },
      {
        "feature_key": "business-intelligence:cross-module",
        "type": "feature",
        "label": "Cross Module Analytics",
        "path": "/business-intelligence/cross-module"
      },
      {
        "feature_key": "business-intelligence:kpi-center",
        "type": "feature",
        "label": "KPI Center",
        "path": "/business-intelligence/kpi-center"
      },
      {
        "feature_key": "business-intelligence:data-explorer",
        "type": "feature",
        "label": "Data Explorer",
        "path": "/business-intelligence/data-explorer"
      },
      {
        "feature_key": "business-intelligence:ai-insights",
        "type": "feature",
        "label": "AI Insights",
        "path": "/business-intelligence/ai-insights"
      },
      {
        "feature_key": "business-intelligence:banks-ai",
        "type": "feature",
        "label": "Ask Banks AI",
        "path": "/business-intelligence/banks-ai"
      },
      {
        "feature_key": "business-intelligence:alerts",
        "type": "feature",
        "label": "Alerts Center",
        "path": "/business-intelligence/alerts"
      },
      {
        "feature_key": "business-intelligence:report-center",
        "type": "feature",
        "label": "Report Center",
        "path": "/business-intelligence/report-center"
      },
      {
        "feature_key": "business-intelligence:settings",
        "type": "feature",
        "label": "BI Settings",
        "path": "/business-intelligence/settings"
      }
    ],
    "dashboards": [
      {
        "feature_key": "business-intelligence:bi-executive-summary",
        "type": "dashboard",
        "label": "Executive Summary Dashboard",
        "path": "/business-intelligence/executive-dashboard"
      },
      {
        "feature_key": "business-intelligence:bi-revenue-performance",
        "type": "dashboard",
        "label": "Revenue & Sales Performance",
        "path": "/business-intelligence/multidimensional"
      },
      {
        "feature_key": "business-intelligence:bi-procurement-spend",
        "type": "dashboard",
        "label": "Procurement & Spend Dashboard",
        "path": "/business-intelligence/purchase"
      },
      {
        "feature_key": "business-intelligence:bi-inventory-valuation",
        "type": "dashboard",
        "label": "Inventory Valuation & Stock",
        "path": "/business-intelligence/inventory"
      },
      {
        "feature_key": "business-intelligence:bi-manufacturing-yield",
        "type": "dashboard",
        "label": "Manufacturing Yield & Scrap",
        "path": "/business-intelligence/production"
      },
      {
        "feature_key": "business-intelligence:bi-financial-gl",
        "type": "dashboard",
        "label": "General Ledger Financials",
        "path": "/business-intelligence/financial"
      }
    ]
  },
  "executive-overview": {
    "features": [
      {
        "feature_key": "executive-overview:kpi-reports",
        "type": "feature",
        "label": "KPI Reports",
        "path": "/executive-overview/kpi-reports"
      },
      {
        "feature_key": "executive-overview:outstanding-receivables",
        "type": "feature",
        "label": "Outstanding Receivables",
        "path": "/executive-overview/outstanding-receivables"
      },
      {
        "feature_key": "executive-overview:outstanding-payables",
        "type": "feature",
        "label": "Outstanding Payables",
        "path": "/executive-overview/outstanding-payables"
      },
      {
        "feature_key": "executive-overview:sales-today",
        "type": "feature",
        "label": "Sales Today",
        "path": "/executive-overview/sales-today"
      },
      {
        "feature_key": "executive-overview:sales-this-month",
        "type": "feature",
        "label": "Sales This Month",
        "path": "/executive-overview/sales-this-month"
      },
      {
        "feature_key": "executive-overview:sales-this-week",
        "type": "feature",
        "label": "Sales This Week",
        "path": "/executive-overview/sales-this-week"
      },
      {
        "feature_key": "executive-overview:supplier-outstanding",
        "type": "feature",
        "label": "Supplier Outstanding",
        "path": "/executive-overview/supplier-outstanding"
      },
      {
        "feature_key": "executive-overview:fast-moving-items",
        "type": "feature",
        "label": "Fast Moving Items",
        "path": "/executive-overview/fast-moving-items"
      },
      {
        "feature_key": "executive-overview:slow-moving-items",
        "type": "feature",
        "label": "Slow Moving Items",
        "path": "/executive-overview/slow-moving-items"
      }
    ],
    "dashboards": []
  },
  "service-management": {
    "features": [
      {
        "feature_key": "service-management:customer-service-requests",
        "type": "feature",
        "label": "Customer Service Requests",
        "path": "/service-management/customer-service-requests"
      },
      {
        "feature_key": "service-management:supplier-service-requests",
        "type": "feature",
        "label": "Supplier Service Requests",
        "path": "/service-management/supplier-service-requests"
      },
      {
        "feature_key": "service-management:service-requests",
        "type": "feature",
        "label": "Service Requests",
        "path": "/service-management/service-requests"
      },
      {
        "feature_key": "service-management:service-orders",
        "type": "feature",
        "label": "Service Orders",
        "path": "/service-management/service-orders"
      },
      {
        "feature_key": "service-management:service-executions",
        "type": "feature",
        "label": "Service Execution",
        "path": "/service-management/service-executions"
      },
      {
        "feature_key": "service-management:service-confirmations",
        "type": "feature",
        "label": "Service Confirmations",
        "path": "/service-management/service-confirmations"
      },
      {
        "feature_key": "service-management:service-bills",
        "type": "feature",
        "label": "Service Bills",
        "path": "/service-management/service-bills"
      },
      {
        "feature_key": "service-management:service-invoices",
        "type": "feature",
        "label": "Service Invoices",
        "path": "/service-management/service-invoices"
      },
      {
        "feature_key": "service-management:billing",
        "type": "feature",
        "label": "Service Billing",
        "path": "/service-management/billing"
      },
      {
        "feature_key": "service-management:service-reports",
        "type": "feature",
        "label": "Service Reports",
        "path": "/service-management/service-reports"
      },
      {
        "feature_key": "service-management:visitors-log",
        "type": "feature",
        "label": "Visitors Log Book",
        "path": "/service-management/visitors-log"
      },
      {
        "feature_key": "service-management:setup",
        "type": "feature",
        "label": "Service Setup",
        "path": "/service-management/setup"
      },
      {
        "feature_key": "service-management:dashboard",
        "type": "feature",
        "label": "Service Management Dashboard",
        "path": "/service-management/dashboard"
      },
      {
        "feature_key": "service-management:delivery-report",
        "type": "feature",
        "label": "Service Delivery Report",
        "path": "/service-management/reports/delivery"
      },
      {
        "feature_key": "service-management:sla-report",
        "type": "feature",
        "label": "SLA Performance Report",
        "path": "/service-management/reports/sla"
      },
      {
        "feature_key": "service-management:technician-utilization-report",
        "type": "feature",
        "label": "Technician Utilization Report",
        "path": "/service-management/reports/technician-utilization"
      },
      {
        "feature_key": "service-management:service-cost-analysis-report",
        "type": "feature",
        "label": "Service Cost Analysis Report",
        "path": "/service-management/reports/service-cost-analysis"
      },
      {
        "feature_key": "service-management:repeat-requests-report",
        "type": "feature",
        "label": "Repeat Requests Analysis Report",
        "path": "/service-management/reports/repeat-requests"
      },
      {
        "feature_key": "service-management:service-type-performance-report",
        "type": "feature",
        "label": "Service Type Performance Report",
        "path": "/service-management/reports/service-type-performance"
      },
      {
        "feature_key": "service-management:visitors-log-report",
        "type": "feature",
        "label": "Visitors Log Report",
        "path": "/service-management/reports/visitors-log"
      }
    ],
    "dashboards": []
  },
  "transport": {
    "features": [
      {
        "feature_key": "transport:requests",
        "type": "feature",
        "label": "Transport Requests",
        "path": "/transport/requests"
      },
      {
        "feature_key": "transport:trips",
        "type": "feature",
        "label": "Trips & Dispatch",
        "path": "/transport/trips"
      },
      {
        "feature_key": "transport:fuel",
        "type": "feature",
        "label": "Refuelling",
        "path": "/transport/fuel"
      },
      {
        "feature_key": "transport:bills",
        "type": "feature",
        "label": "Transportation Bills",
        "path": "/transport/transportation-bills"
      },
      {
        "feature_key": "transport:billing",
        "type": "feature",
        "label": "Billing",
        "path": "/transport/billing"
      },
      {
        "feature_key": "transport:income",
        "type": "feature",
        "label": "Transportation Income",
        "path": "/transport/income"
      },
      {
        "feature_key": "transport:expenses",
        "type": "feature",
        "label": "Transportation Expenses",
        "path": "/transport/expenses"
      },
      {
        "feature_key": "transport:routes",
        "type": "feature",
        "label": "Routes",
        "path": "/transport/routes"
      },
      {
        "feature_key": "transport:inspections",
        "type": "feature",
        "label": "Inspections",
        "path": "/transport/inspections"
      },
      {
        "feature_key": "transport:maintenance",
        "type": "feature",
        "label": "Maintenance Requests",
        "path": "/transport/maintenance"
      },
      {
        "feature_key": "transport:settings",
        "type": "feature",
        "label": "Transport Settings",
        "path": "/transport/settings"
      },
      {
        "feature_key": "transport:reports",
        "type": "feature",
        "label": "Reports & Analytics",
        "path": "/transport/reports"
      },
      {
        "feature_key": "transport:dashboard",
        "type": "feature",
        "label": "Transport Dashboard",
        "path": "/transport/dashboard"
      },
      {
        "feature_key": "transport:vehicles",
        "type": "feature",
        "label": "Fleet Vehicles",
        "path": "/transport/vehicles"
      },
      {
        "feature_key": "transport:drivers",
        "type": "feature",
        "label": "Drivers Directory",
        "path": "/transport/drivers"
      },
      {
        "feature_key": "transport:trip_management",
        "type": "feature",
        "label": "Trip Management",
        "path": "/transport/trip_management"
      },
      {
        "feature_key": "transport:trip_returns",
        "type": "feature",
        "label": "Trip Returns",
        "path": "/transport/trip_returns"
      },
      {
        "feature_key": "transport:tracking",
        "type": "feature",
        "label": "Tracking",
        "path": "/transport/tracking"
      },
      {
        "feature_key": "transport:compliance",
        "type": "feature",
        "label": "Compliance",
        "path": "/transport/compliance"
      },
      {
        "feature_key": "transport:servicing",
        "type": "feature",
        "label": "Servicing",
        "path": "/transport/servicing"
      },
      {
        "feature_key": "transport:logbooks",
        "type": "feature",
        "label": "Logbooks",
        "path": "/transport/logbooks"
      },
      {
        "feature_key": "transport:fuel_expenses",
        "type": "feature",
        "label": "Fuel Expenses",
        "path": "/transport/fuel_expenses"
      },
      {
        "feature_key": "transport:transportation_bills",
        "type": "feature",
        "label": "Transportation Bills",
        "path": "/transport/transportation_bills"
      },
      {
        "feature_key": "transport:breakdowns",
        "type": "feature",
        "label": "Breakdowns",
        "path": "/transport/breakdowns"
      },
      {
        "feature_key": "transport:trip-execution-report",
        "type": "feature",
        "label": "Trip Execution Report",
        "path": "/transport/reports/trip-execution"
      },
      {
        "feature_key": "transport:trip-history-report",
        "type": "feature",
        "label": "Trip History Report",
        "path": "/transport/reports/trip-history"
      },
      {
        "feature_key": "transport:revenue-report",
        "type": "feature",
        "label": "Transport Revenue Report",
        "path": "/transport/reports/revenue"
      },
      {
        "feature_key": "transport:profitability-report",
        "type": "feature",
        "label": "Trip Profitability Report",
        "path": "/transport/reports/profitability"
      },
      {
        "feature_key": "transport:fuel-report",
        "type": "feature",
        "label": "Fuel Consumption Report",
        "path": "/transport/reports/fuel"
      },
      {
        "feature_key": "transport:utilization-report",
        "type": "feature",
        "label": "Vehicle Utilization Report",
        "path": "/transport/reports/utilization"
      },
      {
        "feature_key": "transport:driver-performance-report",
        "type": "feature",
        "label": "Driver Performance Report",
        "path": "/transport/reports/driver-performance"
      },
      {
        "feature_key": "transport:delays-report",
        "type": "feature",
        "label": "Trip Delays & Issues Report",
        "path": "/transport/reports/delays"
      },
      {
        "feature_key": "transport:expense_log",
        "type": "feature",
        "label": "Expense Logs",
        "path": "/transport/expense_log"
      }
    ],
    "dashboards": [
      {
        "feature_key": "transport:trans-active-vehicles",
        "type": "dashboard",
        "label": "Active Vehicles",
        "path": "/transport/reports/trans-active-vehicles"
      },
      {
        "feature_key": "transport:trans-ongoing-trips",
        "type": "dashboard",
        "label": "Ongoing Trips",
        "path": "/transport/reports/trans-ongoing-trips"
      },
      {
        "feature_key": "transport:trans-pending-maint",
        "type": "dashboard",
        "label": "Pending Fleet Maintenance",
        "path": "/transport/reports/trans-pending-maint"
      }
    ]
  },
  "facilities": {
    "features": [
      {
        "feature_key": "facilities:properties",
        "type": "feature",
        "label": "Properties & Sites",
        "path": "/facilities/properties"
      },
      {
        "feature_key": "facilities:onboarding",
        "type": "feature",
        "label": "Property Onboarding",
        "path": "/facilities/onboarding"
      },
      {
        "feature_key": "facilities:space-occupancy",
        "type": "feature",
        "label": "Space & Tenancy",
        "path": "/facilities/space-occupancy"
      },
      {
        "feature_key": "facilities:assets",
        "type": "feature",
        "label": "Facility Assets",
        "path": "/facilities/assets"
      },
      {
        "feature_key": "facilities:equipment",
        "type": "feature",
        "label": "Equipment & Systems",
        "path": "/facilities/equipment"
      },
      {
        "feature_key": "facilities:meters",
        "type": "feature",
        "label": "Utility Submeters",
        "path": "/facilities/meters"
      },
      {
        "feature_key": "facilities:compliance",
        "type": "feature",
        "label": "Statutory Compliance",
        "path": "/facilities/compliance"
      },
      {
        "feature_key": "facilities:sustainability",
        "type": "feature",
        "label": "Sustainability",
        "path": "/facilities/sustainability"
      },
      {
        "feature_key": "facilities:service-requests",
        "type": "feature",
        "label": "Service Requests",
        "path": "/facilities/service-requests"
      },
      {
        "feature_key": "facilities:work-orders",
        "type": "feature",
        "label": "Work Orders",
        "path": "/facilities/work-orders"
      },
      {
        "feature_key": "facilities:maintenance-contracts",
        "type": "feature",
        "label": "Vendor Contracts",
        "path": "/facilities/maintenance-contracts"
      },
      {
        "feature_key": "facilities:inspections",
        "type": "feature",
        "label": "FM Inspections",
        "path": "/facilities/inspections"
      },
      {
        "feature_key": "facilities:service-bills",
        "type": "feature",
        "label": "Tenant Service Bills",
        "path": "/facilities/service-bills"
      },
      {
        "feature_key": "facilities:energy-consumption",
        "type": "feature",
        "label": "Energy & Utilities",
        "path": "/facilities/energy-consumption"
      },
      {
        "feature_key": "facilities:sanitation-waste",
        "type": "feature",
        "label": "Sanitation & Waste",
        "path": "/facilities/sanitation-waste"
      },
      {
        "feature_key": "facilities:security-guards",
        "type": "feature",
        "label": "Security & Guarding",
        "path": "/facilities/security-guards"
      },
      {
        "feature_key": "facilities:visitors",
        "type": "feature",
        "label": "Visitor Management",
        "path": "/facilities/visitors"
      },
      {
        "feature_key": "facilities:setup",
        "type": "feature",
        "label": "Facilities Setup",
        "path": "/facilities/setup"
      },
      {
        "feature_key": "facilities:dashboard",
        "type": "feature",
        "label": "Facilities Command Center",
        "path": "/facilities/dashboard"
      },
      {
        "feature_key": "facilities:helpdesk",
        "type": "feature",
        "label": "Helpdesk & Service Requests",
        "path": "/facilities/helpdesk"
      },
      {
        "feature_key": "facilities:soft-services",
        "type": "feature",
        "label": "Soft Facilities Services",
        "path": "/facilities/soft-services"
      },
      {
        "feature_key": "facilities:hard-services",
        "type": "feature",
        "label": "Hard Services & Technical",
        "path": "/facilities/hard-services"
      },
      {
        "feature_key": "facilities:field-service",
        "type": "feature",
        "label": "Field Technician Workspace",
        "path": "/facilities/field-service"
      },
      {
        "feature_key": "facilities:tasks",
        "type": "feature",
        "label": "FM Task Assignment",
        "path": "/facilities/tasks"
      },
      {
        "feature_key": "facilities:tasks-execution",
        "type": "feature",
        "label": "Assigned Task Progress",
        "path": "/facilities/tasks-execution"
      },
      {
        "feature_key": "facilities:purchase-requisitions",
        "type": "feature",
        "label": "FM Purchase Requisitions",
        "path": "/facilities/purchase-requisitions"
      },
      {
        "feature_key": "facilities:material-requisitions",
        "type": "feature",
        "label": "FM Material Requisitions",
        "path": "/facilities/material-requisitions"
      },
      {
        "feature_key": "facilities:material-receipts",
        "type": "feature",
        "label": "FM Materials Receipt",
        "path": "/facilities/material-receipts"
      },
      {
        "feature_key": "facilities:material-utilizations",
        "type": "feature",
        "label": "FM Material Utilization",
        "path": "/facilities/material-utilizations"
      },
      {
        "feature_key": "facilities:checklists",
        "type": "feature",
        "label": "Inspection Checklists",
        "path": "/facilities/checklists"
      },
      {
        "feature_key": "facilities:utilities-energy",
        "type": "feature",
        "label": "Utilities & Energy Management",
        "path": "/facilities/utilities-energy"
      },
      {
        "feature_key": "facilities:security",
        "type": "feature",
        "label": "Security & Access Management",
        "path": "/facilities/security"
      },
      {
        "feature_key": "facilities:workforce",
        "type": "feature",
        "label": "Workforce Roster & Deployment",
        "path": "/facilities/workforce"
      },
      {
        "feature_key": "facilities:contractors-vendors",
        "type": "feature",
        "label": "Contractors & Supplier Contracts",
        "path": "/facilities/contractors-vendors"
      },
      {
        "feature_key": "facilities:budgeting-finance",
        "type": "feature",
        "label": "Budgeting & Financial Management",
        "path": "/facilities/budgeting-finance"
      },
      {
        "feature_key": "facilities:work-order-expenses",
        "type": "feature",
        "label": "Work Order Expenses",
        "path": "/facilities/work-order-expenses"
      },
      {
        "feature_key": "facilities:reports",
        "type": "feature",
        "label": "Facilities Reports",
        "path": "/facilities/reports"
      }
    ],
    "dashboards": [
      {
        "feature_key": "facilities:fm-total-properties",
        "type": "dashboard",
        "label": "Total Properties",
        "path": "/facilities/reports/fm-total-properties"
      },
      {
        "feature_key": "facilities:fm-active-leases",
        "type": "dashboard",
        "label": "Active Leases",
        "path": "/facilities/reports/fm-active-leases"
      },
      {
        "feature_key": "facilities:fm-open-work-orders",
        "type": "dashboard",
        "label": "Open Work Orders",
        "path": "/facilities/reports/fm-open-work-orders"
      },
      {
        "feature_key": "facilities:fm-compliance-rate",
        "type": "dashboard",
        "label": "Compliance Rate",
        "path": "/facilities/reports/fm-compliance-rate"
      },
      {
        "feature_key": "facilities:fac-sla-compliance",
        "type": "dashboard",
        "label": "SLA Compliance Rate",
        "path": "/facilities/reports/fac-sla-compliance"
      },
      {
        "feature_key": "facilities:fac-open-tickets",
        "type": "dashboard",
        "label": "Open Helpdesk Tickets",
        "path": "/facilities/reports/fac-open-tickets"
      },
      {
        "feature_key": "facilities:fac-active-contracts",
        "type": "dashboard",
        "label": "Active FM Contracts",
        "path": "/facilities/reports/fac-active-contracts"
      }
    ]
  },
  "assets": {
    "features": [
      {
        "feature_key": "assets:register",
        "type": "feature",
        "label": "Asset Register",
        "path": "/assets/register"
      },
      {
        "feature_key": "assets:categories",
        "type": "feature",
        "label": "Asset Categories",
        "path": "/assets/categories"
      },
      {
        "feature_key": "assets:depreciation",
        "type": "feature",
        "label": "Depreciation Engine",
        "path": "/assets/depreciation"
      },
      {
        "feature_key": "assets:transfers",
        "type": "feature",
        "label": "Asset Transfers",
        "path": "/assets/transfers"
      },
      {
        "feature_key": "assets:disposals",
        "type": "feature",
        "label": "Asset Disposals",
        "path": "/assets/disposals"
      },
      {
        "feature_key": "assets:revaluations",
        "type": "feature",
        "label": "Asset Revaluations",
        "path": "/assets/revaluations"
      },
      {
        "feature_key": "assets:setup",
        "type": "feature",
        "label": "Master Setup",
        "path": "/assets/setup"
      },
      {
        "feature_key": "assets:reports",
        "type": "feature",
        "label": "Asset Reports",
        "path": "/assets/reports/schedule"
      },
      {
        "feature_key": "assets:schedule-report",
        "type": "feature",
        "label": "Fixed Asset Schedule",
        "path": "/assets/schedule-report"
      }
    ],
    "dashboards": [
      {
        "feature_key": "assets:total-fixed-assets",
        "type": "dashboard",
        "label": "Total Fixed Assets",
        "path": "/assets/reports/total"
      },
      {
        "feature_key": "assets:monthly-depreciation",
        "type": "dashboard",
        "label": "Monthly Depreciation",
        "path": "/assets/reports/depr"
      },
      {
        "feature_key": "assets:ast-total-cost",
        "type": "dashboard",
        "label": "Total Historical Cost",
        "path": "/assets/reports/ast-total-cost"
      },
      {
        "feature_key": "assets:ast-total-nbv",
        "type": "dashboard",
        "label": "Portfolio Net Book Value",
        "path": "/assets/reports/ast-total-nbv"
      },
      {
        "feature_key": "assets:ast-active-count",
        "type": "dashboard",
        "label": "Active Capitalized Assets",
        "path": "/assets/reports/ast-active-count"
      }
    ]
  },
  "environmental-health-safety": {
    "features": [
      {
        "feature_key": "environmental-health-safety:safety",
        "type": "feature",
        "label": "Safety Management (HSE)",
        "path": "/environmental-health-safety/safety"
      },
      {
        "feature_key": "environmental-health-safety:incidents",
        "type": "feature",
        "label": "Incident Register & Near Misses",
        "path": "/environmental-health-safety/incidents"
      },
      {
        "feature_key": "environmental-health-safety:toolbox-talks",
        "type": "feature",
        "label": "Toolbox Talks & Briefings",
        "path": "/environmental-health-safety/toolbox-talks"
      },
      {
        "feature_key": "environmental-health-safety:hsa-compliance",
        "type": "feature",
        "label": "Health, Safety & Compliance",
        "path": "/environmental-health-safety/hsa-compliance"
      },
      {
        "feature_key": "environmental-health-safety:compliance",
        "type": "feature",
        "label": "Statutory Obligations & Hazards",
        "path": "/environmental-health-safety/compliance"
      },
      {
        "feature_key": "environmental-health-safety:sustainability",
        "type": "feature",
        "label": "Sustainability & Environmental",
        "path": "/environmental-health-safety/sustainability"
      }
    ],
    "dashboards": [
      {
        "feature_key": "environmental-health-safety:ehs-incident-rate",
        "type": "dashboard",
        "label": "Incident Frequency Rate",
        "path": "/environmental-health-safety/reports/incident-rate"
      },
      {
        "feature_key": "environmental-health-safety:ehs-active-permits",
        "type": "dashboard",
        "label": "Active Permits to Work",
        "path": "/environmental-health-safety/reports/permits"
      },
      {
        "feature_key": "environmental-health-safety:ehs-compliance-score",
        "type": "dashboard",
        "label": "Statutory Compliance Score",
        "path": "/environmental-health-safety/reports/compliance"
      }
    ]
  },
  "hse": {
    "features": [
      {
        "feature_key": "hse:safety",
        "type": "feature",
        "label": "Safety Management (HSE)",
        "path": "/environmental-health-safety/safety"
      },
      {
        "feature_key": "hse:incidents",
        "type": "feature",
        "label": "Incident Register & Near Misses",
        "path": "/environmental-health-safety/incidents"
      },
      {
        "feature_key": "hse:toolbox-talks",
        "type": "feature",
        "label": "Toolbox Talks & Briefings",
        "path": "/environmental-health-safety/toolbox-talks"
      },
      {
        "feature_key": "hse:hsa-compliance",
        "type": "feature",
        "label": "Health, Safety & Compliance",
        "path": "/environmental-health-safety/hsa-compliance"
      },
      {
        "feature_key": "hse:compliance",
        "type": "feature",
        "label": "Statutory Obligations & Hazards",
        "path": "/environmental-health-safety/compliance"
      },
      {
        "feature_key": "hse:sustainability",
        "type": "feature",
        "label": "Sustainability & Environmental",
        "path": "/environmental-health-safety/sustainability"
      }
    ],
    "dashboards": [
      {
        "feature_key": "hse:ehs-incident-rate",
        "type": "dashboard",
        "label": "Incident Frequency Rate",
        "path": "/environmental-health-safety/reports/incident-rate"
      },
      {
        "feature_key": "hse:ehs-active-permits",
        "type": "dashboard",
        "label": "Active Permits to Work",
        "path": "/environmental-health-safety/reports/permits"
      },
      {
        "feature_key": "hse:ehs-compliance-score",
        "type": "dashboard",
        "label": "Statutory Compliance Score",
        "path": "/environmental-health-safety/reports/compliance"
      }
    ]
  },
  "system": {
    "features": [
      {
        "feature_key": "system:companies",
        "type": "feature",
        "label": "Companies Setup",
        "path": "/system-configuration/companies"
      },
      {
        "feature_key": "system:branches",
        "type": "feature",
        "label": "Branches Setup",
        "path": "/system-configuration/branches"
      },
      {
        "feature_key": "system:admin-permissions",
        "type": "feature",
        "label": "Admin Permissions",
        "path": "/system-configuration/admin-permissions"
      },
      {
        "feature_key": "system:backups",
        "type": "feature",
        "label": "System Backups",
        "path": "/system-configuration/backups"
      },
      {
        "feature_key": "system:licenses",
        "type": "feature",
        "label": "Software Licenses",
        "path": "/system-configuration/licenses"
      },
      {
        "feature_key": "system:payment-packages",
        "type": "feature",
        "label": "Payment Packages",
        "path": "/system-configuration/payment-packages"
      },
      {
        "feature_key": "system:general-settings",
        "type": "feature",
        "label": "General Settings",
        "path": "/system-configuration/general-settings"
      },
      {
        "feature_key": "system:license-renewal",
        "type": "feature",
        "label": "License Renewal Access",
        "path": "/system-configuration/licenses"
      },
      {
        "feature_key": "system:backup-management",
        "type": "feature",
        "label": "Manage Backups",
        "path": "/system/backup-management"
      }
    ],
    "dashboards": [
      {
        "feature_key": "system:sys-cpu-usage",
        "type": "dashboard",
        "label": "System CPU Usage",
        "path": "/system-configuration/reports/cpu"
      },
      {
        "feature_key": "system:sys-memory-usage",
        "type": "dashboard",
        "label": "System Memory Usage",
        "path": "/system-configuration/reports/memory"
      },
      {
        "feature_key": "system:sys-active-sessions",
        "type": "dashboard",
        "label": "Active User Sessions",
        "path": "/system-configuration/reports/sessions"
      }
    ]
  },
  "property-management": {
    "features": [
      {
        "feature_key": "property-management:dashboard",
        "type": "feature",
        "label": "Property Portfolio Dashboard",
        "path": "/property-management/dashboard"
      },
      {
        "feature_key": "property-management:properties",
        "type": "feature",
        "label": "Properties & Estates",
        "path": "/property-management/properties"
      },
      {
        "feature_key": "property-management:owners",
        "type": "feature",
        "label": "Owners & Distributions",
        "path": "/property-management/owners"
      },
      {
        "feature_key": "property-management:letting",
        "type": "feature",
        "label": "Letting Pipeline & Applications",
        "path": "/property-management/letting"
      },
      {
        "feature_key": "property-management:deposits",
        "type": "feature",
        "label": "Security Deposits & Refunds",
        "path": "/property-management/deposits"
      },
      {
        "feature_key": "property-management:valuations",
        "type": "feature",
        "label": "Property Valuations & Documents",
        "path": "/property-management/valuations"
      },
      {
        "feature_key": "property-management:owner-portal",
        "type": "feature",
        "label": "Owner Self-Service Portal",
        "path": "/property-management/owner-portal"
      },
      {
        "feature_key": "property-management:tenant-portal",
        "type": "feature",
        "label": "Tenant Self-Service Portal",
        "path": "/property-management/tenant-portal"
      },
      {
        "feature_key": "property-management:onboarding",
        "type": "feature",
        "label": "Property Onboarding & Handover",
        "path": "/property-management/onboarding"
      },
      {
        "feature_key": "property-management:setup",
        "type": "feature",
        "label": "Property & Space Setup",
        "path": "/property-management/setup"
      },
      {
        "feature_key": "property-management:spaces",
        "type": "feature",
        "label": "Spaces & Units Directory",
        "path": "/property-management/spaces"
      },
      {
        "feature_key": "property-management:tenants",
        "type": "feature",
        "label": "Tenant & Lease Occupancy",
        "path": "/property-management/tenants"
      },
      {
        "feature_key": "property-management:visitors-log",
        "type": "feature",
        "label": "Visitors Log Book",
        "path": "/property-management/visitors-log"
      },
      {
        "feature_key": "property-management:rent-roll",
        "type": "feature",
        "label": "Lease Renewals & Rent Roll",
        "path": "/property-management/rent-roll"
      },
      {
        "feature_key": "property-management:bookings",
        "type": "feature",
        "label": "Room & Space Bookings",
        "path": "/property-management/bookings"
      },
      {
        "feature_key": "property-management:space-occupancy",
        "type": "feature",
        "label": "Space & Occupancy Overview",
        "path": "/property-management/space-occupancy"
      },
      {
        "feature_key": "property-management:contracts",
        "type": "feature",
        "label": "Client FM Service Contracts",
        "path": "/property-management/contracts"
      },
      {
        "feature_key": "property-management:sla-policies",
        "type": "feature",
        "label": "SLA Policies & Targets",
        "path": "/property-management/sla-policies"
      },
      {
        "feature_key": "property-management:servicebilling",
        "type": "feature",
        "label": "Property Service Billing",
        "path": "/property-management/servicebilling"
      },
      {
        "feature_key": "property-management:collections",
        "type": "feature",
        "label": "Tenant Arrears & Collections",
        "path": "/property-management/collections"
      },
      {
        "feature_key": "property-management:reports",
        "type": "feature",
        "label": "Property & Contract Reports",
        "path": "/property-management/reports"
      }
    ],
    "dashboards": [
      {
        "feature_key": "property-management:pm-properties",
        "type": "dashboard",
        "label": "Managed Properties",
        "path": "/property-management/reports/pm-properties"
      },
      {
        "feature_key": "property-management:pm-spaces",
        "type": "dashboard",
        "label": "Occupied Spaces",
        "path": "/property-management/reports/pm-spaces"
      },
      {
        "feature_key": "property-management:pm-contracts",
        "type": "dashboard",
        "label": "Active Client Contracts",
        "path": "/property-management/reports/pm-contracts"
      },
      {
        "feature_key": "property-management:pm-billing",
        "type": "dashboard",
        "label": "Recurring Service Billing",
        "path": "/property-management/reports/pm-billing"
      }
    ]
  },
  "ehs": {
    "features": [
      {
        "feature_key": "ehs:safety",
        "type": "feature",
        "label": "Safety Management (HSE)",
        "path": "/ehs/safety"
      },
      {
        "feature_key": "ehs:incidents",
        "type": "feature",
        "label": "Incident Register & Near Misses",
        "path": "/ehs/incidents"
      },
      {
        "feature_key": "ehs:toolbox-talks",
        "type": "feature",
        "label": "Toolbox Talks & Briefings",
        "path": "/ehs/toolbox-talks"
      },
      {
        "feature_key": "ehs:hsa-compliance",
        "type": "feature",
        "label": "Health, Safety & Compliance",
        "path": "/ehs/hsa-compliance"
      },
      {
        "feature_key": "ehs:compliance",
        "type": "feature",
        "label": "Statutory Obligations & Hazards",
        "path": "/ehs/compliance"
      },
      {
        "feature_key": "ehs:sustainability",
        "type": "feature",
        "label": "Sustainability & Environmental",
        "path": "/ehs/sustainability"
      }
    ],
    "dashboards": [
      {
        "feature_key": "ehs:ehs-incident-rate",
        "type": "dashboard",
        "label": "Incident Frequency Rate",
        "path": "/ehs/reports/ehs-incident-rate"
      },
      {
        "feature_key": "ehs:ehs-active-permits",
        "type": "dashboard",
        "label": "Active Permits to Work",
        "path": "/ehs/reports/ehs-active-permits"
      },
      {
        "feature_key": "ehs:ehs-compliance-score",
        "type": "dashboard",
        "label": "Statutory Compliance Score",
        "path": "/ehs/reports/ehs-compliance-score"
      }
    ]
  },
  "system-configuration": {
    "features": [
      {
        "feature_key": "system-configuration:companies",
        "type": "feature",
        "label": "Companies Setup",
        "path": "/system-configuration/companies"
      },
      {
        "feature_key": "system-configuration:branches",
        "type": "feature",
        "label": "Branches Setup",
        "path": "/system-configuration/branches"
      },
      {
        "feature_key": "system-configuration:admin-permissions",
        "type": "feature",
        "label": "Admin Permissions",
        "path": "/system-configuration/admin-permissions"
      },
      {
        "feature_key": "system-configuration:backups",
        "type": "feature",
        "label": "System Backups",
        "path": "/system-configuration/backups"
      },
      {
        "feature_key": "system-configuration:backup-management",
        "type": "feature",
        "label": "Manage Backups",
        "path": "/system-configuration/backup-management"
      },
      {
        "feature_key": "system-configuration:licenses",
        "type": "feature",
        "label": "Software Licenses",
        "path": "/system-configuration/licenses"
      },
      {
        "feature_key": "system-configuration:payment-packages",
        "type": "feature",
        "label": "Payment Packages",
        "path": "/system-configuration/payment-packages"
      },
      {
        "feature_key": "system-configuration:general-settings",
        "type": "feature",
        "label": "General Settings",
        "path": "/system-configuration/general-settings"
      },
      {
        "feature_key": "system-configuration:license-renewal",
        "type": "feature",
        "label": "License Renewal Access",
        "path": "/system-configuration/license-renewal"
      }
    ],
    "dashboards": [
      {
        "feature_key": "system-configuration:sys-cpu-usage",
        "type": "dashboard",
        "label": "System CPU Usage",
        "path": "/system-configuration/reports/sys-cpu-usage"
      },
      {
        "feature_key": "system-configuration:sys-memory-usage",
        "type": "dashboard",
        "label": "System Memory Usage",
        "path": "/system-configuration/reports/sys-memory-usage"
      },
      {
        "feature_key": "system-configuration:sys-active-sessions",
        "type": "dashboard",
        "label": "Active User Sessions",
        "path": "/system-configuration/reports/sys-active-sessions"
      }
    ]
  }
};

/**
 * Utility function to extract a flat list of all normal features across all modules.
 * Used for flattening the registry to assign permissions or list available features.
 *
 * @returns {Array} A flat array of feature objects, each tagged with its parent module_key
 */
export function getAllFeatures() {
  const features = [];

  Object.entries(FEATURES_REGISTRY).forEach(([moduleKey, moduleData]) => {
    (moduleData.features || []).forEach((feature) => {
      features.push({
        module_key: moduleKey,
        feature_key: feature.feature_key,
        type: feature.type,
        label: feature.label,
        path: feature.path,
      });
    });
  });

  return features;
}

/**
 * Utility function to extract a flat list of all dashboard features across all modules.
 * Used similarly to getAllFeatures but strictly for dashboard-type elements.
 *
 * @returns {Array} A flat array of dashboard objects, each tagged with its parent module_key
 */
export function getAllDashboardFeatures() {
  const dashboards = [];

  Object.entries(FEATURES_REGISTRY).forEach(([moduleKey, moduleData]) => {
    (moduleData.dashboards || []).forEach((d) => {
      dashboards.push({
        module_key: moduleKey,
        feature_key: d.feature_key,
        type: d.type,
        label: d.label,
        path: d.path,
      });
    });
  });

  return dashboards;
}
