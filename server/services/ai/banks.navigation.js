/**
 * @fileoverview Built-in OmniSuite ERP Navigation & Live Page Form-Filling Engine for Banks AI.
 * Works 100% locally with zero external API keys while strictly enforcing server-side RBAC.
 */

export const ERP_ROUTE_CATALOG = [
  // Core / Home
  { path: "/", title: "Home Dashboard", module: "general", aliases: ["home", "main dashboard", "dashboard", "start page"] },

  // Sales
  { path: "/sales", title: "Sales Module", module: "sales", aliases: ["sales", "sales home", "sales dashboard"] },
  { path: "/sales/quotations", title: "Sales Quotations", module: "sales", aliases: ["quotations", "sales quotations", "quotes"] },
  { path: "/sales/quotations/new", title: "New Sales Quotation", module: "sales", aliases: ["new quotation", "create quotation", "new quote"] },
  { path: "/sales/sales-orders", title: "Sales Orders", module: "sales", aliases: ["sales orders", "orders"] },
  { path: "/sales/sales-orders/new", title: "New Sales Order", module: "sales", aliases: ["new sales order", "create sales order"] },
  { path: "/sales/invoices", title: "Sales Invoices", module: "sales", aliases: ["sales invoices", "invoices", "customer invoices"] },
  { path: "/sales/invoices/new", title: "New Sales Invoice", module: "sales", aliases: ["new invoice", "create invoice", "new sales invoice"] },
  { path: "/sales/delivery", title: "Delivery Management", module: "sales", aliases: ["deliveries", "delivery notes", "delivery"] },
  { path: "/sales/customers", title: "Customer Management", module: "sales", aliases: ["customers", "customer list", "customer management"] },
  { path: "/sales/customers/new", title: "New Customer", module: "sales", aliases: ["new customer", "add customer", "create customer"] },
  { path: "/sales/potential-customers", title: "Prospective Customers", module: "sales", aliases: ["prospective customers", "prospects", "potential customers", "leads"] },
  { path: "/sales/prospect-customers/new", title: "New Prospective Customer", module: "sales", aliases: ["new prospective customer", "new prospect", "add prospect", "create prospect", "new potential customer"] },
  { path: "/sales/prospect-conversion", title: "Prospect Conversion", module: "sales", aliases: ["prospect conversion", "convert prospect", "convert customer"] },
  { path: "/sales/returns", title: "Sales Returns", module: "sales", aliases: ["sales returns", "customer returns"] },
  { path: "/sales/price-setup", title: "Price Setup", module: "sales", aliases: ["price setup", "pricing"] },

  // POS
  { path: "/pos", title: "Point of Sale", module: "pos", aliases: ["pos", "point of sale", "cash register", "pos terminal"] },
  { path: "/pos/sales-entry", title: "POS Sales Entry", module: "pos", aliases: ["pos sales", "pos entry", "retail sale"] },
  { path: "/pos/day-management", title: "POS Day Management", module: "pos", aliases: ["pos day", "day close", "day open"] },

  // Inventory
  { path: "/inventory", title: "Inventory Module", module: "inventory", aliases: ["inventory", "inventory home", "stock"] },
  { path: "/inventory/items", title: "Items Master", module: "inventory", aliases: ["items", "items master", "item list", "products"] },
  { path: "/inventory/items/new", title: "Item Setup (New Item)", module: "inventory", aliases: ["new item", "item setup", "add item", "create item", "new product"] },
  { path: "/inventory/warehouses", title: "Warehouses", module: "inventory", aliases: ["warehouses", "warehouse list", "stores"] },
  { path: "/inventory/stock-balances", title: "Stock Balances", module: "inventory", aliases: ["stock balance", "stock balances", "inventory balances"] },
  { path: "/inventory/stock-transfers", title: "Stock Transfers", module: "inventory", aliases: ["stock transfers", "transfers"] },
  { path: "/inventory/stock-adjustments", title: "Stock Adjustments", module: "inventory", aliases: ["stock adjustments", "stock adjustment"] },
  { path: "/inventory/grn-local", title: "Goods Receipt Notes (GRN)", module: "inventory", aliases: ["grn", "goods receipt", "material receipt"] },
  { path: "/inventory/material-requisitions", title: "Material Requisitions", module: "inventory", aliases: ["material requisitions", "requisitions"] },
  { path: "/inventory/item-groups", title: "Item Classification & UOM", module: "inventory", aliases: ["item classification", "item groups", "uom", "units of measure"] },

  // Purchase / Procurement
  { path: "/purchase", title: "Procurement Module", module: "purchase", aliases: ["purchase", "purchases", "procurement"] },
  { path: "/purchase/suppliers", title: "Suppliers", module: "purchase", aliases: ["suppliers", "vendors", "supplier list"] },
  { path: "/purchase/suppliers/new", title: "New Supplier", module: "purchase", aliases: ["new supplier", "add supplier", "new vendor"] },
  { path: "/purchase/purchase-orders-local", title: "Local Purchase Orders", module: "purchase", aliases: ["purchase orders", "local purchase orders", "po", "lpo"] },
  { path: "/purchase/purchase-orders-local/new", title: "New Purchase Order", module: "purchase", aliases: ["new purchase order", "create purchase order", "new po"] },
  { path: "/purchase/purchase-bills-local", title: "Purchase Bills", module: "purchase", aliases: ["purchase bills", "supplier bills", "vendor bills"] },
  { path: "/purchase/direct-purchase", title: "Direct Purchase", module: "purchase", aliases: ["direct purchase", "direct purchases"] },
  { path: "/purchase/rfqs", title: "Request for Quotation (RFQ)", module: "purchase", aliases: ["rfq", "rfqs", "request for quotation"] },

  // Finance & Accounting
  { path: "/finance", title: "Finance Module", module: "finance", aliases: ["finance", "accounting", "finance home"] },
  { path: "/finance/accounts", title: "Chart of Accounts", module: "finance", aliases: ["chart of accounts", "accounts", "gl accounts"] },
  { path: "/finance/payment-voucher", title: "Payment Vouchers", module: "finance", aliases: ["payment voucher", "payment vouchers", "payments"] },
  { path: "/finance/payment-voucher/create", title: "New Payment Voucher", module: "finance", aliases: ["new payment voucher", "create payment voucher"] },
  { path: "/finance/receipt-voucher", title: "Receipt Vouchers", module: "finance", aliases: ["receipt voucher", "receipt vouchers", "receipts"] },
  { path: "/finance/receipt-voucher/create", title: "New Receipt Voucher", module: "finance", aliases: ["new receipt voucher", "create receipt voucher"] },
  { path: "/finance/journal-voucher", title: "Journal Vouchers", module: "finance", aliases: ["journal voucher", "journal vouchers", "journal entry", "journals"] },
  { path: "/finance/journal-voucher/create", title: "New Journal Voucher", module: "finance", aliases: ["new journal voucher", "create journal voucher"] },
  { path: "/finance/contra-voucher", title: "Contra Vouchers", module: "finance", aliases: ["contra voucher", "contra vouchers"] },
  { path: "/finance/tax-codes", title: "Tax Codes & Deductions", module: "finance", aliases: ["tax codes", "tax codes and deductions", "taxes", "vat setup"] },
  { path: "/finance/bank-reconciliation", title: "Bank Reconciliation", module: "finance", aliases: ["bank reconciliation", "reconciliation"] },
  { path: "/finance/reports/trial-balance", title: "Trial Balance Report", module: "finance", aliases: ["trial balance", "trial balance report"] },
  { path: "/finance/reports/profit-and-loss", title: "Profit and Loss Report", module: "finance", aliases: ["profit and loss", "p&l", "income statement", "profit and loss report"] },
  { path: "/finance/reports/balance-sheet", title: "Balance Sheet Report", module: "finance", aliases: ["balance sheet", "balance sheet report"] },
  { path: "/finance/reports/general-ledger", title: "General Ledger Report", module: "finance", aliases: ["general ledger", "gl report", "ledger"] },

  // Human Resources & Payroll
  { path: "/human-resources", title: "Human Resources Module", module: "hr", aliases: ["hr", "human resources", "human resource"] },
  { path: "/human-resources/employees", title: "Employee Setup", module: "hr", aliases: ["employees", "employee setup", "staff list", "employee list"] },
  { path: "/human-resources/employees/new", title: "New Employee", module: "hr", aliases: ["new employee", "add employee", "create employee", "employee setup form"] },
  { path: "/human-resources/attendance", title: "Attendance", module: "hr", aliases: ["attendance", "staff attendance"] },
  { path: "/human-resources/leave", title: "Leave Management", module: "hr", aliases: ["leave", "leave management", "leave requests"] },
  { path: "/human-resources/payroll", title: "Payroll", module: "hr", aliases: ["payroll", "salary processing", "salaries"] },
  { path: "/human-resources/loans", title: "Employee Loans", module: "hr", aliases: ["employee loans", "staff loans", "loans"] },
  { path: "/human-resources/visitors-log", title: "Visitors Log Book", module: "hr", aliases: ["visitors log", "visitors log book", "visitor sign in", "visitor log"] },
  { path: "/human-resources/visitors-log/report", title: "Visitors Log Report", module: "hr", aliases: ["visitors log report", "visitor report"] },
  { path: "/human-resources/reports", title: "HR & Payroll Reports", module: "hr", aliases: ["hr reports", "income tax report", "paye report", "payroll reports"] },

  // Production, Projects, Maintenance, Transport, Facilities, Property, Assets, BI
  { path: "/production", title: "Production Module", module: "production", aliases: ["production", "manufacturing"] },
  { path: "/production/work-orders", title: "Work Orders", module: "production", aliases: ["work orders", "production orders"] },
  { path: "/production/bom", title: "Bill of Materials (BOM)", module: "production", aliases: ["bom", "bill of materials"] },
  { path: "/project-management", title: "Project Management", module: "projects", aliases: ["projects", "project management"] },
  { path: "/project-management/projects", title: "Projects List", module: "projects", aliases: ["projects list", "all projects"] },
  { path: "/maintenance", title: "Maintenance Module", module: "maintenance", aliases: ["maintenance", "equipment maintenance"] },
  { path: "/maintenance/job-orders", title: "Maintenance Job Orders", module: "maintenance", aliases: ["job orders", "maintenance job orders"] },
  { path: "/facilities", title: "Facilities Management", module: "facilities", aliases: ["facilities", "facilities management"] },
  { path: "/property-management", title: "Property Management", module: "facilities", aliases: ["property management", "properties", "leases"] },
  { path: "/asset-management", title: "Asset Management", module: "assets", aliases: ["assets", "asset management", "fixed assets"] },
  { path: "/transport", title: "Transport & Logistics", module: "transport", aliases: ["transport", "fleet", "logistics"] },
  { path: "/service-management", title: "Service Management", module: "service-management", aliases: ["service management", "crm", "field service"] },
  { path: "/business-intelligence", title: "Business Intelligence", module: "business-intelligence", aliases: ["bi", "business intelligence", "analytics"] },
  { path: "/business-intelligence/banks-ai", title: "Banks AI Studio", module: "general", aliases: ["banks ai", "banks ai studio", "ai studio"] },

  // Administration & System Configuration
  { path: "/administration", title: "Administration Module", module: "administration", aliases: ["administration", "admin"] },
  { path: "/administration/users", title: "User Management", module: "administration", aliases: ["users", "user management"] },
  { path: "/administration/roles", title: "Role Setup", module: "administration", aliases: ["roles", "role setup", "permissions"] },
  { path: "/administration/audit-log", title: "Enterprise Audit Log", module: "administration", aliases: ["audit log", "audit logs", "activity log"] },
  { path: "/administration/workflows", title: "Workflow Configuration", module: "administration", aliases: ["workflows", "workflow configuration", "approvals"] },
  { path: "/system-configuration", title: "System Configuration", module: "administration", aliases: ["system configuration", "system configurations", "system config", "system configs", "sys config", "sys configuration", "configurations", "configuration module"] },
  { path: "/system-configuration/general-settings", title: "General Settings & API Configuration", module: "administration", aliases: ["general settings", "api configuration", "api settings", "banks ai settings", "system settings", "settings"] },
  { path: "/system-configuration/companies", title: "Company Setup", module: "administration", aliases: ["companies", "company setup"] },
  { path: "/system-configuration/branches", title: "Branch Setup", module: "administration", aliases: ["branches", "branch setup"] },
  { path: "/system-configuration/backups", title: "Backup Management", module: "administration", aliases: ["backups", "backup management", "database backup"] },
];

const MODULE_ALIAS_MAP = {
  hr: ["hr", "human-resources", "human_resources", "human-resource", "human_resource"],
  sales: ["sales", "sal"],
  pos: ["pos"],
  inventory: ["inventory", "inv"],
  purchase: ["purchase", "purchases", "pur", "procurement"],
  finance: ["finance", "fin", "accounts", "accounting"],
  production: ["production", "prod"],
  projects: ["projects", "project-management", "project_management", "pm"],
  maintenance: ["maintenance", "maint"],
  facilities: ["facilities", "facilities-management", "property-management"],
  assets: ["assets", "asset-management"],
  transport: ["transport", "trans"],
  "service-management": ["service-management", "service", "svc"],
  "business-intelligence": ["business-intelligence", "business_intelligence", "bi"],
  administration: ["administration", "admin", "system-configuration"],
};

export function isRouteAllowedForScope(route, scope = {}) {
  if (!route || route.module === "general") return true;
  if (
    scope.isSuperAdmin ||
    scope.userContext?.isSuperAdmin ||
    Number(scope.userId || scope.id) === 1
  ) {
    return true;
  }
  const rawAllowed = scope.allowedModules || scope.userContext?.allowedModules || [];
  const allowed = (Array.isArray(rawAllowed) ? rawAllowed : [rawAllowed])
    .map((m) => String(m || "").toLowerCase().trim())
    .filter(Boolean);
  if (allowed.includes("*")) return true;
  const aliases = MODULE_ALIAS_MAP[route.module] || [route.module];
  return aliases.some((a) => allowed.includes(a));
}

function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Matches a spoken/typed prompt against ERP routes for navigation commands.
 * Example: "open prospective customers", "go to employee setup", "take me to new sales invoice".
 */
export function resolveNavigationIntent(prompt, scope = {}) {
  // Strip natural spoken/follow-up preambles like "I said ...", "Can you ...", "Hey Banks, ..."
  const raw = String(prompt || "")
    .trim()
    .replace(/^(?:(?:hey|hi|ok|okay)\s+banks[,!\s]*|banks[,!\s]+)+/i, "")
    .replace(/^(?:i\s+(?:said|asked|told\s+you|meant|want\s+you\s+to|would\s+like\s+you\s+to)|can\s+you|could\s+you|would\s+you|will\s+you|please|kindly)\s+/i, "")
    .replace(/^(?:just|now|also|then)\s+/i, "")
    .trim();

  const navMatch = raw.match(
    /(?:^|\b)(?:open(?:\s+up)?|go(?:\s+to|\s+into|\s+over\s+to)|move(?:\s+me)?(?:\s+to|\s+into|\s+over\s+to)|navigate(?:\s+me)?(?:\s+to|\s+into)|take\s+me(?:\s+to|\s+into|\s+over\s+to)|send\s+me(?:\s+to|\s+into)|direct\s+me\s+to|head(?:\s+over)?\s+to|jump(?:\s+over)?\s+to|launch|switch(?:\s+me)?(?:\s+to|\s+into)|visit|bring(?:\s+me)?(?:\s+up|\s+to)|pull\s+up|enter|show(?:\s+me)?(?:\s+the)?|prepare(?:\s+a)?|record(?:\s+a)?|log(?:\s+a)?|make(?:\s+a)?(?:\s+new)?|add(?:\s+a)?(?:\s+new)?|create(?:\s+a)?(?:\s+new)?)\s+(.+)/i,
  );
  if (!navMatch) return null;

  // Do NOT hijack custom AI form-builder requests ("create a form for ...")
  if (/\b(?:custom\s+)?form\s+for\b/i.test(raw) || /\bgenerate\s+(?:a\s+)?form\b/i.test(raw)) {
    return null;
  }

  // Strip trailing "and fill/click..." or "page/screen/form/module" noise
  let targetPhrase = navMatch[1]
    .split(/\b(?:and\s+(?:fill|set|enter|type|put|populate|update|click|press|tap|hit))\b/i)[0]
    .replace(/\b(?:please|for\s+me|right\s+now|now|page|screen|view|module|tab)\b/gi, " ")
    .trim();

  const normTarget = normalizeText(targetPhrase);
  if (!normTarget || normTarget.length < 2) return null;

  const targetWords = normTarget.split(" ").filter(Boolean);
  const wantsNew = /\b(new|create|add|make|prepare|record|log)\b/i.test(raw.slice(0, 28)) || /\b(new|create|add)\b/.test(normTarget);
  const normVariants = wantsNew && !normTarget.startsWith("new ") ? [normTarget, `new ${normTarget}`] : [normTarget];

  let best = null;
  let bestScore = 0;

  for (const route of ERP_ROUTE_CATALOG) {
    const candidates = [route.title, ...(route.aliases || [])].map(normalizeText);
    let routeScore = 0;

    for (const variant of normVariants) {
      const vWords = variant.split(" ").filter(Boolean);
      for (const cand of candidates) {
        if (cand === variant) {
          routeScore = Math.max(routeScore, 100);
        } else if (cand.includes(variant) || variant.includes(cand)) {
          const overlap = Math.min(cand.length, variant.length) / Math.max(cand.length, variant.length);
          routeScore = Math.max(routeScore, 65 + Math.round(overlap * 30));
        } else {
          const candWords = cand.split(" ").filter(Boolean);
          const matched = vWords.filter((w) => candWords.some((cw) => cw === w || (w.length >= 4 && cw.startsWith(w)))).length;
          if (matched > 0) {
            const ratio = matched / Math.max(vWords.length, candWords.length);
            routeScore = Math.max(routeScore, Math.round(ratio * 80));
          }
        }
      }
    }

    // Prefer /new routes when the user explicitly says "new/create/add", and list routes otherwise
    const isNewRoute = route.path.endsWith("/new") || route.path.endsWith("/create");
    if (wantsNew && isNewRoute) routeScore += 8;
    if (!wantsNew && isNewRoute) routeScore -= 6;

    if (routeScore > bestScore) {
      bestScore = routeScore;
      best = route;
    }
  }

  if (!best || bestScore < 55) return null;

  const allowed = isRouteAllowedForScope(best, scope);
  return {
    matched: true,
    allowed,
    score: bestScore,
    route: best,
  };
}

/**
 * Matches spoken/typed field fill instructions against the currently open page's form fields.
 * Supports natural phrasing like:
 * - "fill customer name as Acme Ltd, email info@acme.com, phone 0241234567"
 * - "set item name to Organic Oats and selling price to 45"
 * - "enter visitor name Kwame Mensah, organisation Stanness"
 */
export function resolveFormFillIntent(prompt, pageContext = null) {
  const fields = Array.isArray(pageContext?.fields) ? pageContext.fields : [];
  if (fields.length === 0) return null;

  const raw = String(prompt || "").trim();
  const hasFillVerb = /\b(fill|set|enter|type|put|populate|update|change|select|choose|check|uncheck|toggle)\b/i.test(raw);
  if (!hasFillVerb) return null;

  // Extract portion after "and fill/set/..." ONLY when combined with a leading navigation verb
  let body = raw;
  const startsWithNav = /^(?:please\s+)?(?:open|go\s+to|navigate\s+to|take\s+me\s+to|launch|switch\s+to|visit|bring\s+up)\b/i.test(raw);
  if (startsWithNav) {
    const afterAndFill = raw.match(/\band\s+(?:fill|set|enter|type|put|populate|update|select|check|uncheck)\b(.*)$/i);
    if (afterAndFill) {
      body = afterAndFill[0].replace(/^and\s+/i, "");
    }
  }

  // Split into clauses by commas, semicolons, newlines, or " and "
  const clauses = body
    .split(/(?:[,;\n]+|\s+and\s+)/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const fills = [];
  const usedKeys = new Set();

  const findBestField = (rawFieldName) => {
    const norm = normalizeText(rawFieldName);
    if (!norm) return null;
    const words = norm.split(" ").filter(Boolean);
    let bestField = null;
    let bestScore = 0;

    for (const f of fields) {
      const candidates = [f.label, f.placeholder, f.name]
        .map(normalizeText)
        .filter(Boolean);
      let score = 0;
      for (const c of candidates) {
        if (c === norm) score = Math.max(score, 100);
        else if (c.includes(norm) || norm.includes(c)) {
          const ratio = Math.min(c.length, norm.length) / Math.max(c.length, norm.length);
          score = Math.max(score, 65 + Math.round(ratio * 30));
        } else {
          const cw = c.split(" ").filter(Boolean);
          const hits = words.filter((w) => cw.some((x) => x === w || (w.length >= 4 && x.startsWith(w)))).length;
          if (hits > 0) {
            score = Math.max(score, Math.round((hits / Math.max(words.length, cw.length)) * 80));
          }
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestField = f;
      }
    }
    return bestScore >= 55 ? bestField : null;
  };

  const cleanFieldCandidate = (rawName) =>
    String(rawName || "")
      .replace(/\b(?:the|field|dropdown|select|box|input|menu|option|column)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

  for (let clause of clauses) {
    // Handle boolean checkbox/toggle commands: "check stockable" / "uncheck sellable"
    const boolMatch = clause.match(/^(check|enable|turn\s+on|uncheck|disable|turn\s+off)\s+(.+)$/i);
    if (boolMatch) {
      const wantTrue = /^(check|enable|turn\s+on)$/i.test(boolMatch[1]);
      const field = findBestField(cleanFieldCandidate(boolMatch[2]));
      if (field && !usedKeys.has(field.key)) {
        usedKeys.add(field.key);
        fills.push({
          key: field.key,
          label: field.label || field.name || field.placeholder,
          value: field.type === "checkbox" ? wantTrue : wantTrue ? "1" : "0",
        });
      }
      continue;
    }

    // Strip leading command verb ("fill", "set", "enter", "type", "put", "select", "choose", "update", "change", "populate")
    clause = clause
      .replace(/^(?:please\s+)?(?:fill(?:\s+in|\s+out)?|set|enter|type|put|populate|update|change|select|choose)\s+(?:the\s+)?(?:form\s+with\s+|fields?\s+with\s+)?/i, "")
      .trim();
    if (!clause) continue;

    let field = null;
    let fieldPart = "";
    let valuePart = "";

    // Pattern 1A: value-first phrasing "<value> in/into/for/under/on <field>" (e.g. "retail in price type field")
    const valFirstMatch = clause.match(/^(.+?)\s+\b(?:in|into|for|under|on)\b\s+(.+)$/i);
    if (valFirstMatch) {
      const left = valFirstMatch[1].trim().replace(/^["']|["']$/g, "");
      const right = valFirstMatch[2].trim().replace(/^["']|["']$/g, "");
      const rightField = findBestField(cleanFieldCandidate(right));
      const leftField = findBestField(cleanFieldCandidate(left));
      if (rightField) {
        field = rightField;
        fieldPart = right;
        valuePart = left;
      } else if (leftField) {
        field = leftField;
        fieldPart = left;
        valuePart = right;
      }
    }

    // Pattern 1B: "<field> to/2/as/is/:/= <value>" with automatic reversed fallback ("retail as price type")
    if (!field) {
      const sepMatch = clause.match(/^(.+?)\s*(?::|=|\b(?:to|2|as|is)\b)\s*(.+)$/i);
      if (sepMatch) {
        const left = sepMatch[1].trim().replace(/^["']|["']$/g, "");
        const right = sepMatch[2].trim().replace(/^["']|["']$/g, "");
        const leftField = findBestField(cleanFieldCandidate(left));
        const rightField = findBestField(cleanFieldCandidate(right));
        if (leftField) {
          field = leftField;
          fieldPart = left;
          valuePart = right;
        } else if (rightField) {
          field = rightField;
          fieldPart = right;
          valuePart = left;
        }
      }
    }

    // Pattern 2: Longest matching field label prefix followed by value (e.g. "customer name Acme Ltd")
    if (!field) {
      const normClause = normalizeText(clause);
      let matchedField = null;
      let matchedPrefixLen = 0;
      for (const f of fields) {
        const labelNorm = normalizeText(f.label || f.name || "");
        if (labelNorm && normClause.startsWith(labelNorm + " ") && labelNorm.length > matchedPrefixLen) {
          matchedField = f;
          matchedPrefixLen = labelNorm.length;
        }
      }
      if (matchedField) {
        field = matchedField;
        fieldPart = matchedField.label || matchedField.name;
        valuePart = clause.slice(matchedPrefixLen).trim().replace(/^["']|["']$/g, "");
      }
    }

    if (!field || !valuePart || usedKeys.has(field.key)) continue;

    // Fuzzy-match <select> options if present
    let finalValue = valuePart;
    if (field.type === "select" && Array.isArray(field.options) && field.options.length > 0) {
      const normVal = normalizeText(valuePart);
      const exactOpt = field.options.find(
        (o) => normalizeText(o.label) === normVal || normalizeText(o.value) === normVal,
      );
      const partialOpt =
        exactOpt ||
        field.options.find(
          (o) =>
            normalizeText(o.label).includes(normVal) ||
            (normVal.length >= 3 && normVal.includes(normalizeText(o.label))),
        );
      if (partialOpt) {
        finalValue = partialOpt.value;
      }
    }

    usedKeys.add(field.key);
    fills.push({
      key: field.key,
      label: field.label || field.name || field.placeholder,
      value: finalValue,
    });
  }

  if (fills.length === 0) return null;
  return { matched: true, fills };
}

/**
 * Matches spoken/typed button-clicking commands on the active ERP page.
 * Example: "click new item", "press export", "tap search", "open sales invoices and click new".
 */
export function resolveButtonClickIntent(prompt) {
  const raw = String(prompt || "").trim();
  const match = raw.match(
    /(?:^|\b(?:and|then)\s+|\b)(?:click|press|tap|hit|push)\s+(?:on\s+)?(?:the\s+)?(.+)/i,
  );
  if (!match) return null;

  const label = match[1]
    .split(/\b(?:and\s+(?:fill|set|enter|type|put|populate|update|open|go))\b/i)[0]
    .replace(/\b(?:button|btn|icon|link|tab|please|for\s+me|right\s+now|now)\b/gi, " ")
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!label || label.length < 2 || label.length > 60) return null;
  return { matched: true, label };
}
