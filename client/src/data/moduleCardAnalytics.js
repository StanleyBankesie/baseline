/**
 * @fileoverview Centralized Module Home Card Analytics.
 * Computes concise, compelling, and human-readable analytics badges (`change` + `changeType`)
 * for every module's Business Overview cards, following the Project Management pattern.
 */

const pct = (part, total) => {
  const p = Number(part || 0);
  const t = Number(total || 0);
  if (t <= 0) return 0;
  return Math.round((p / t) * 100);
};

const fmtCompact = (n) => {
  const v = Number(n || 0);
  if (!Number.isFinite(v)) return "0";
  return v.toLocaleString(undefined, { maximumFractionDigits: 0 });
};

export const moduleCardAnalytics = {
  "project-management": (d = {}) => ({
    totalProjects: `${d.activeProjects ?? 0} active (${pct(d.activeProjects, d.totalProjects)}% of total)`,
    openTasks: d.overdueTasks > 0 ? `${d.overdueTasks} overdue` : "All on schedule",
    totalBudget: `${pct(d.totalExpenses, d.totalBudget)}% spent (${fmtCompact(d.totalExpenses)})`,
    loggedHours: `${d.totalDays ?? 0} days logged`,
  }),

  "property-management": ({ properties = 0, rented = 0, totalSpaces = 0, activeContracts = 0, monthlyBilling = 0, unoccupied = 0 } = {}) => ({
    properties: `${properties} active • ${pct(rented, totalSpaces)}% portfolio occupied`,
    rented: `${pct(rented, totalSpaces)}% of ${totalSpaces} spaces`,
    contracts: `${fmtCompact(monthlyBilling)} /mo recurring`,
    unoccupied: `${pct(unoccupied, totalSpaces)}% vacancy rate`,
  }),

  "facilities": ({ properties = 0, activeContracts = 0, totalContracts = 0, openTickets = 0, slaCompliance = 0 } = {}) => ({
    properties: `${properties} active sites`,
    contracts: `${pct(activeContracts, totalContracts)}% active (${totalContracts} total)`,
    tickets: openTickets > 0 ? `${openTickets} awaiting action` : "0 backlog • All clear",
    sla: slaCompliance >= 95 ? `${slaCompliance}% • On target (≥95%)` : `${slaCompliance}% • Below 95% target`,
  }),

  "asset-management": (s = {}) => {
    const gross = Number(s.total_gross_cost || 0);
    const dep = Number(s.total_accum_dep || 0);
    const nbv = Number(s.total_nbv || 0);
    const active = Number(s.active_assets || 0);
    const total = Number(s.total_assets || 0);
    return {
      activeAssets: `${pct(active, total)}% active (${total} total)`,
      grossCost: active > 0 ? `Avg ${fmtCompact(gross / active)} /asset` : "Capitalized base",
      accumDep: `${pct(dep, gross)}% depreciated`,
      nbv: `${pct(nbv, gross)}% remaining value`,
    };
  },

  "administration": (d = {}) => ({
    users: `${d.activeUsers ?? d.totalUsers ?? 0} active (${pct(d.activeUsers ?? d.totalUsers, d.totalUsers)}% online)`,
    roles: `${d.assignmentsCount ?? 0} user assignments`,
    approvals: (d.pendingApprovals ?? 0) > 0 ? `${d.pendingApprovals} awaiting review` : "All caught up",
    settings: "System & security active",
  }),

  "system-configuration": ({ companies = 0, branches = 0, activeLicenses = 0, backupCount = 0 } = {}) => ({
    companies: `${companies} configured`,
    branches: `${branches} active branches`,
    licenses: activeLicenses > 0 ? `${activeLicenses} active` : "Verified",
    backups: backupCount > 0 ? `${backupCount} snapshots` : "Ready",
  }),

  "finance": (d = {}) => ({
    cash: `Bank: ${fmtCompact(d.bankBalance)}`,
    bank: `Total liquidity: ${fmtCompact(d.totalLiquidity)}`,
    vouchers: (d.pendingVouchers ?? 0) > 0 ? `${d.pendingVouchers} awaiting posting` : "All posted",
    netIncome: `Expenses: ${fmtCompact(d.monthlyExpenses)}`,
  }),

  "sales": (d = {}) => ({
    quotations: `${d.pendingQuotations ?? 0} pending • ${pct(d.convertedQuotations, d.totalQuotations)}% win rate`,
    orders: `${d.openOrders ?? d.activeOrders ?? 0} open fulfillment`,
    invoices: `${fmtCompact(d.overdueInvoices ?? 0)} overdue • ${pct(d.paidInvoices, d.totalInvoices)}% paid`,
    deliveries: `${d.pendingDeliveries ?? 0} pending dispatch`,
  }),

  "purchase": (d = {}) => ({
    spend: `${d.ordersLast30Days ?? d.poCount ?? 0} orders this month`,
    orders: `${d.pendingApprovals ?? 0} pending approval`,
    suppliers: `${d.activeSuppliers ?? 0} verified vendors`,
    bills: `${d.unpaidBills ?? 0} unpaid bills`,
  }),

  "inventory": (d = {}) => ({
    items: `${d.activeItems ?? d.totalItems ?? 0} active SKUs`,
    stock: `${d.lowStockCount ?? 0} low-stock alerts`,
    requisitions: (d.pendingRequisitions ?? 0) > 0 ? `${d.pendingRequisitions} awaiting issue` : "All fulfilled",
    warehouses: `${d.warehouseCount ?? 0} active locations`,
  }),

  "production": (d = {}) => ({
    workOrders: `${d.inProgressOrders ?? d.activeOrders ?? 0} in progress`,
    completed: `${pct(d.completedOrders, d.totalOrders)}% completion rate`,
    boms: `${d.activeBoms ?? d.totalBoms ?? 0} active recipes`,
    efficiency: `${d.onTimePct ?? 100}% on-schedule`,
  }),

  "human-resources": (d = {}) => ({
    employees: `${d.activeEmployees ?? d.totalEmployees ?? 0} active staff`,
    attendance: `${pct(d.presentToday ?? 0, d.activeEmployees || d.totalEmployees || 1)}% present today`,
    leaves: `${d.pendingLeaves ?? 0} pending approvals`,
    payroll: d.lastPayrollStatus || "Ready for cycle",
  }),

  "maintenance": ({ requests = 0, openRequests = 0, orders = 0, activeOrders = 0, overduePm = 0, totalPm = 0, equipment = 0, operationalEq = 0 } = {}) => ({
    requests: openRequests > 0 ? `${openRequests} open of ${requests}` : "0 open requests",
    orders: `${activeOrders} active of ${orders}`,
    pm: overduePm > 0 ? `${overduePm} overdue (${pct(overduePm, totalPm)}%)` : `${totalPm} on schedule`,
    equipment: `${pct(operationalEq, equipment)}% operational`,
  }),

  "service-management": (d = {}) => ({
    requests: `${d.openRequests ?? 0} open requests`,
    orders: `${d.activeOrders ?? 0} in execution`,
    bills: `${fmtCompact(d.totalBilled ?? 0)} billed`,
    sla: `${d.slaRate ?? 100}% SLA met`,
  }),

  "environmental-health-safety": ({ incidents = 0, openIncidents = 0, talks = 0, obligations = 0, compliantObs = 0, initiatives = 0 } = {}) => ({
    incidents: openIncidents > 0 ? `${openIncidents} open investigation` : "0 open • Safe",
    talks: `${talks} safety briefings`,
    compliance: `${pct(compliantObs, obligations)}% compliant`,
    sustainability: `${initiatives} active green programs`,
  }),

  "pos": ({ todaySales = 0, todayCount = 0, totalCustomers = 0, avgOrder = 0, monthlyRevenue = 0 } = {}) => ({
    todaySales: `${todayCount} receipts today`,
    customers: `${totalCustomers} registered`,
    avgOrder: todayCount > 0 ? "Per transaction avg" : "Awaiting sales",
    monthlyRevenue: `${pct(todaySales, monthlyRevenue || todaySales || 1)}% from today`,
  }),
};
