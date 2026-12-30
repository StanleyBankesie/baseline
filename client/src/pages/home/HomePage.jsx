/**
 * @fileoverview HomePage component.
 * Serves as the main landing dashboard for users, displaying metrics, pending approvals, and notifications.
 */

import React, { useEffect, useState, useMemo, useRef, useCallback, Suspense } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { getPageWhiteIcon } from "../../layout/AppShell.jsx";
import { usePermission } from "../../auth/PermissionContext.jsx";
import client from "../../api/client";
import useSocket from "../../hooks/useSocket.js";
import { toast } from "react-toastify";
import { getModuleDashboards } from "../../data/modulesRegistry.js";
import { DASHBOARD_CARDS } from "../../data/dashboardCards.js";
import { getAssignedPagesForModule } from "../../data/modulePagesRegistry.js";
import {
  ArrowRight,
  ChevronRight,
  ChevronDown,
  Filter,
  CheckCircle,
  CheckCircle2,
  X,
  History,
  Eye,
  Clock,
  User,
  Building2,
  Calendar,
  ShieldCheck,
  MessageSquare,
  ClipboardCheck,
  Star,
  Archive,
  Banknote,
  ShoppingCart,
  ShoppingBag,
  Users,
  Calculator,
  Wrench,
  Landmark,
  Layers,
  Truck,
  Factory,
  Boxes,
  BarChart3,
  FileText,
  ListTodo,
  Bell,
} from "lucide-react";
import GoldenBellIcon from "../../components/GoldenBellIcon.jsx";
import MobileMovingCarousel from "../../components/MobileMovingCarousel.jsx";
import { getFavoritePages, getFrequentPages } from "../../utils/favorites.js";
const CompanyFeed = React.lazy(() => import("../../components/CompanyFeed/CompanyFeed"));
const SocialFeedPage = React.lazy(() => import("../social/SocialFeedPage.jsx"));
const HomeProjectBasicDashboard = React.lazy(() => import("./components/HomeProjectBasicDashboard.jsx"));
const SwalModal = React.lazy(() => import("@/components/common/SwalModal.jsx"));

// Self-contained Plus icon component
const Plus = ({ size = 14, className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

function renderFavIcon(iconKey) {
  switch (iconKey) {
    case "Archive":
      return <Archive size={16} />;
    case "Banknote":
      return <Banknote size={16} />;
    case "ShoppingCart":
      return <ShoppingCart size={16} />;
    case "ShoppingBag":
      return <ShoppingBag size={16} />;
    case "Users":
      return <Users size={16} />;
    case "Calculator":
      return <Calculator size={16} />;
    case "ClipboardCheck":
      return <ClipboardCheck size={16} />;
    case "Wrench":
      return <Wrench size={16} />;
    case "Landmark":
      return <Landmark size={16} />;
    case "Building2":
      return <Building2 size={16} />;
    case "Layers":
      return <Layers size={16} />;
    case "Truck":
      return <Truck size={16} />;
    case "Factory":
      return <Factory size={16} />;
    case "Boxes":
      return <Boxes size={16} />;
    case "BarChart3":
      return <BarChart3 size={16} />;
    case "Plus":
      return <Plus size={16} />;
    default:
      return <FileText size={16} />;
  }
}

/**
 * HomePage component
 * Main overview page aggregating data from across the system based on user permissions.
 * 
 * @returns {JSX.Element} The home page view.
 */
const getResponsiveValueClass = (val) => {
  const str = String(val ?? "").trim();
  const numOnly = str.replace(/^[^\d]+/, "");
  const len = numOnly.length || str.length;
  if (len > 15) return "text-base sm:text-lg lg:text-base leading-none";
  if (len > 11) return "text-lg sm:text-xl lg:text-lg leading-none";
  if (len > 8) return "text-xl sm:text-2xl lg:text-xl leading-tight";
  if (len > 5) return "text-2xl sm:text-3xl lg:text-2xl leading-tight";
  return "text-3xl sm:text-4xl lg:text-3xl leading-tight";
};

function renderMetricValue(val, responsiveClass) {
  const str = String(val ?? "").trim();
  const match = str.match(/^([A-Za-z₵$€£¥\s]+?)([\d,]+(?:\.\d+)?%?.*)$/);
  if (match && match[1].trim() && match[2].trim()) {
    const currency = match[1].trim();
    const amount = match[2].trim();
    return (
      <div className="flex items-baseline flex-wrap gap-x-1.5 min-w-0" title={str}>
        <span className="text-xs sm:text-sm font-bold text-white/80 shrink-0 uppercase tracking-wider select-none">
          {currency}
        </span>
        <span className={`${responsiveClass} font-black text-white tracking-tight break-all`}>
          {amount}
        </span>
      </div>
    );
  }
  return (
    <div className={`${responsiveClass} font-black text-white tracking-tight break-all`} title={str}>
      {str}
    </div>
  );
}

export default function HomePage() {
  const { user, token, scope } = useAuth();
  const perm = usePermission();
  const {
    canAccessPath,
    hasRoleFeature,
    canViewDashboardElement,
    canReverseApproval,
    getEnabledModules,
    isModuleEnabled,
    canViewModule,
    isBasicMode,
  } = perm;
  const navigate = useNavigate();
  const [pendingItems, setPendingItems] = useState(() => {
    try {
      const raw = sessionStorage.getItem("omnisuite.home_pending_cache");
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [notifications, setNotifications] = useState(() => {
    try {
      const raw = sessionStorage.getItem("omnisuite.home_notifs_cache");
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [sentDocuments, setSentDocuments] = useState(() => {
    try {
      const raw = sessionStorage.getItem("omnisuite.home_sent_cache");
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [myFmTasks, setMyFmTasks] = useState([]);
  const [myFmTasksLoading, setMyFmTasksLoading] = useState(false);
  const [actionTab, setActionTab] = useState("pending");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [showPostAlerts, setShowPostAlerts] = useState(false);
  const [postAlerts, setPostAlerts] = useState([]);
  const [postAlertsLoading, setPostAlertsLoading] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyModalFocusId, setHistoryModalFocusId] = useState(null);
  const [overview, setOverview] = useState(() => {
    try {
      const raw = sessionStorage.getItem("omnisuite.home_overview_cache");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [selectedScope, setSelectedScope] = useState("ALL");
  const [scopeProjects, setScopeProjects] = useState([]);
  const [scopeTasks, setScopeTasks] = useState([]);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [modalInstanceId, setModalInstanceId] = useState(null);
  const [modalData, setModalData] = useState(null);
  const [modalComment, setModalComment] = useState("");
  const [modalLoading, setModalLoading] = useState(false);
  const [modalProcessing, setModalProcessing] = useState(false);
  const [modalNextUser, setModalNextUser] = useState(null);
  // legacy chat widget removed
  const postRef = useRef(null);
  const pendingHeaderRef = useRef(null);
  const [pendingHeight, setPendingHeight] = useState(null);
  const [reportsModules, setReportsModules] = useState([]);
  const [roleFeatures, setRoleFeatures] = useState([]);
  const [allFeatures, setAllFeatures] = useState([]);
  const [activeModule, setActiveModule] = useState(null);
  const [profileData, setProfileData] = useState(user);
  const [userBranches, setUserBranches] = useState([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [showPhotoMenu, setShowPhotoMenu] = useState(false);
  const photoInputRef = useRef(null);
  const moduleReportsMap = useMemo(
    () => ({
      inventory: [
        { label: "Stock Balances", path: "/inventory/reports/stock-balances" },
        { label: "Issue Register", path: "/inventory/reports/issue-register" },
        {
          label: "Stock Summary",
          path: "/inventory/reports/periodical-stock-summary",
        },
        {
          label: "Stock Statement",
          path: "/inventory/reports/periodical-stock-statement",
        },
        {
          label: "Stock Transfer Register",
          path: "/inventory/reports/stock-transfer-register",
        },
        {
          label: "Stock Verification",
          path: "/inventory/reports/stock-verification",
        },
        {
          label: "Stock Aging Analysis",
          path: "/inventory/reports/stock-aging-analysis",
        },
        { label: "Slow Moving Items", path: "/inventory/reports/slow-moving" },
        { label: "Fast Moving Items", path: "/inventory/reports/fast-moving" },
        { label: "Non Moving Items", path: "/inventory/reports/non-moving" },
      ],
      purchase: [
        {
          label: "Supplier Quotation Analysis",
          path: "/purchase/reports/supplier-quotation-analysis",
        },
        {
          label: "Import Purchase Order Tracking",
          path: "/purchase/reports/import-order-tracking",
        },
        {
          label: "Local Purchase Order Tracking",
          path: "/purchase/reports/local-order-tracking",
        },
        {
          label: "Pending GRN → Bill (Local)",
          path: "/purchase/reports/pending-grn-to-bill-local",
        },
        {
          label: "Pending GRN → Bill (Import)",
          path: "/purchase/reports/pending-grn-to-bill-import",
        },
        {
          label: "Import Order List",
          path: "/purchase/reports/import-order-list",
        },
        {
          label: "Pending Shipment Details",
          path: "/purchase/reports/pending-shipments",
        },
        {
          label: "Purchase Register",
          path: "/purchase/reports/purchase-register",
        },
      ],
      sales: [
        { label: "Debtors Balance", path: "/sales/reports/debtors-balance" },
        {
          label: "Sales Profitability",
          path: "/sales/reports/sales-profitability",
        },
        { label: "Sales Tracking", path: "/sales/reports/sales-tracking" },
      ],
      finance: [
        {
          label: "Voucher Register",
          path: "/finance/reports/voucher-register",
        },
        { label: "Payment Due", path: "/finance/reports/payment-due" },
        {
          label: "Customer Outstanding",
          path: "/finance/reports/customer-outstanding",
        },
        { label: "Trial Balance", path: "/finance/reports/trial-balance" },
        { label: "Audit Trail", path: "/finance/reports/audit-trail" },
        { label: "Journal Report", path: "/finance/reports/journals" },
        { label: "General Ledger", path: "/finance/reports/general-ledger" },
        { label: "Debtors Ledger", path: "/finance/reports/debtors-ledger" },
        {
          label: "Creditors Ledger",
          path: "/finance/reports/creditors-ledger",
        },
        {
          label: "Supplier Outstanding",
          path: "/finance/reports/supplier-outstanding",
        },
        { label: "Profit & Loss", path: "/finance/reports/profit-and-loss" },
        { label: "Balance Sheet", path: "/finance/reports/balance-sheet" },
        { label: "Cash Flow", path: "/finance/reports/cash-flow" },
        { label: "Ratio Analysis", path: "/finance/reports/ratio-analysis" },
      ],
      "service-management": [
        {
          label: "Service Request Summary",
          path: "/service-management/reports/service-request-summary",
        },
        {
          label: "Service Order Status",
          path: "/service-management/reports/service-order-status",
        },
        {
          label: "Execution Performance",
          path: "/service-management/reports/execution-performance",
        },
        {
          label: "SLA Compliance",
          path: "/service-management/reports/sla-compliance",
        },
        {
          label: "Service Revenue",
          path: "/service-management/reports/service-revenue",
        },
        {
          label: "Outstanding Service Bills",
          path: "/service-management/reports/outstanding-bills",
        },
        {
          label: "Service Confirmation",
          path: "/service-management/reports/service-confirmation",
        },
        {
          label: "Technician Utilization",
          path: "/service-management/reports/technician-utilization",
        },
        {
          label: "Service Cost Analysis",
          path: "/service-management/reports/service-cost-analysis",
        },
        {
          label: "Repeat Service Requests",
          path: "/service-management/reports/repeat-requests",
        },
        {
          label: "Service Type Performance",
          path: "/service-management/reports/service-type-performance",
        },
      ],
      administration: [
        {
          label: "System Log Book Report",
          path: "/administration/reports/system-log-book",
        },
        {
          label: "User Login Activity",
          path: "/administration/reports/user-login-activity",
        },
      ],
    }),
    [],
  );
  const moduleDashboardPath = useMemo(
    () => ({
      sales: "/sales/dashboard",
      purchase: "/purchase/dashboard",
      finance: "/finance/dashboard",
      "human-resources": "/human-resources/dashboard",
      "service-management": "/service-management/dashboard",
      pos: "/pos/dashboard",
      inventory: "/inventory/dashboard",
      "business-intelligence": "/business-intelligence/analytics",
      production: "/production/dashboard",
      maintenance: "/maintenance/dashboard",
      "project-management": "/project-management/dashboard",
    }),
    [],
  );

  useEffect(() => {
    function measure() {
      try {
        const root = postRef.current;
        if (!root) return;
        const card = root.parentElement;
        const h = card ? card.offsetHeight : 0;
        if (h && Math.abs(h - (pendingHeight || 0)) > 8) {
          setPendingHeight(h);
        }
      } catch {}
    }
    measure();
    const onResize = () => measure();
    window.addEventListener("resize", onResize);
    const t = setTimeout(measure, 50);
    const t2 = setTimeout(measure, 250);
    return () => {
      window.removeEventListener("resize", onResize);
      clearTimeout(t);
      clearTimeout(t2);
    };
  }, [pendingHeight]);

  // Sync profileData with authenticated user from AuthContext
  useEffect(() => {
    if (user) {
      setProfileData(user);
    }
  }, [user]);

  // Lazily load features only when a user inspects reports in a module
  useEffect(() => {
    if (!activeModule || allFeatures.length > 0) return;
    let cancelled = false;
    client
      .get("/access/features")
      .then((res) => {
        if (!cancelled) {
          setAllFeatures(Array.isArray(res.data?.features) ? res.data.features : []);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeModule, allFeatures.length]);

  useEffect(() => {
    let cancelled = false;

    // Priority 1: Critical above-the-fold data (overview + pending approvals + notifications)
    client
      .get("/bi/home-overview")
      .then((res) => {
        if (cancelled) return;
        const data = res.data || null;
        setOverview(data);
        try {
          if (data) sessionStorage.setItem("omnisuite.home_overview_cache", JSON.stringify(data));
        } catch {}
      })
      .catch(() => {
        if (cancelled) return;
      });

    client
      .get("/workflows/approvals/pending")
      .then((res) => {
        if (cancelled) return;
        const items = Array.isArray(res.data?.items) ? res.data.items : [];
        setPendingItems(items);
        try {
          sessionStorage.setItem("omnisuite.home_pending_cache", JSON.stringify(items));
        } catch {}
      })
      .catch(() => {
        if (cancelled) return;
      });

    client
      .get("/workflows/notifications")
      .then((res) => {
        if (cancelled) return;
        const items = Array.isArray(res.data?.items) ? res.data.items : [];
        setNotifications(items);
        try {
          sessionStorage.setItem("omnisuite.home_notifs_cache", JSON.stringify(items));
        } catch {}
      })
      .catch(() => {
        if (cancelled) return;
      });

    // Priority 2: Defer secondary/below-the-fold calls so initial paint & KPIs aren't starved
    const deferredTimer = setTimeout(() => {
      if (cancelled) return;

      client
        .get("/workflows/approvals/sent")
        .then((res) => {
          if (cancelled) return;
          const items = Array.isArray(res.data?.items)
            ? res.data.items
            : Array.isArray(res.data?.data)
            ? res.data.data
            : [];
          setSentDocuments(items);
          try {
            sessionStorage.setItem("omnisuite.home_sent_cache", JSON.stringify(items));
          } catch {}
        })
        .catch(() => {
          if (cancelled) return;
        });

      setMyFmTasksLoading(true);
      Promise.all([
        client.get("/facilities/tasks").catch(() => ({ data: { items: [] } })),
        client.get("/projects/tasks").catch(() => ({ data: { items: [] } })),
      ])
        .then(([fmRes, pmRes]) => {
          if (cancelled) return;
          const fmItems = fmRes.data?.items || fmRes.data?.data || [];
          const pmItems = pmRes.data?.items || pmRes.data?.data || [];
          const currentUserId = user?.id || user?.sub;
          const currentUsername = String(user?.username || "").toLowerCase().trim();
          const currentFullName = String(user?.full_name || user?.name || "").toLowerCase().trim();
          const currentEmail = String(user?.email || "").toLowerCase().trim();
          const currentEmpId = user?.employee_id || user?.employeeId;

          const isAssignedToCurrentUser = (t) => {
            const st = String(t.status || "").toUpperCase();
            if (
              st === "COMPLETED" ||
              st === "CANCELLED" ||
              Number(t.completion_percent || 0) >= 100 ||
              t.is_active === "N" ||
              t.is_active === 0
            ) {
              return false;
            }
            const taskAssignedId = t.assigned_to_id != null ? String(t.assigned_to_id).trim() : "";
            const taskAssignedName = String(t.assigned_to_name || t.assigned_user_name || "").toLowerCase().trim();
            const idTokens = taskAssignedId ? taskAssignedId.split(",").map((s) => s.trim()) : [];

            if (currentUserId && (taskAssignedId === String(currentUserId) || idTokens.includes(String(currentUserId)))) return true;
            if (currentEmpId && (taskAssignedId === String(currentEmpId) || idTokens.includes(String(currentEmpId)))) return true;
            if (currentUsername && (taskAssignedName === currentUsername || taskAssignedName.includes(currentUsername))) return true;
            if (currentFullName && taskAssignedName && (taskAssignedName === currentFullName || taskAssignedName.includes(currentFullName) || currentFullName.includes(taskAssignedName))) return true;
            if (currentEmail && taskAssignedName.includes(currentEmail.split("@")[0])) return true;
            return false;
          };

          const fmAssigned = (Array.isArray(fmItems) ? fmItems : [])
            .filter(isAssignedToCurrentUser)
            .map((t) => ({
              ...t,
              _source: "fm",
              _execPath: "/facilities/tasks/execution",
            }));

          const pmAssigned = (Array.isArray(pmItems) ? pmItems : [])
            .filter(isAssignedToCurrentUser)
            .map((t) => ({
              ...t,
              _source: "pm",
              _execPath: `/project-management/tasks/execution?taskId=${t.id}`,
            }));

          setMyFmTasks([...pmAssigned, ...fmAssigned]);
        })
        .catch(() => {
          if (cancelled) return;
          setMyFmTasks([]);
        })
        .finally(() => {
          if (!cancelled) setMyFmTasksLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(deferredTimer);
    };
  }, [token]);

  useEffect(() => {
    if (selectedScope === "ALL") return;
    let active = true;
    client
      .get("/projects/projects?active=all")
      .then((res) => {
        if (!active) return;
        setScopeProjects(res.data?.items || res.data || []);
      })
      .catch(() => {});

    client
      .get("/projects/tasks")
      .then((res) => {
        if (!active) return;
        setScopeTasks(res.data?.items || res.data || []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [token, selectedScope]);

  useEffect(() => {
    let cancelled = false;
    try {
      const cached = sessionStorage.getItem("omnisuite.user_branches_cache");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setUserBranches(parsed);
        }
      }
    } catch {}
    const timer = setTimeout(() => {
      client
        .get("/auth/user-branches")
        .then((res) => {
          if (cancelled) return;
          const items = Array.isArray(res.data?.items) ? res.data.items : [];
          setUserBranches(items);
          try {
            sessionStorage.setItem("omnisuite.user_branches_cache", JSON.stringify(items));
          } catch {}
        })
        .catch(() => {
          if (cancelled) return;
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const activeBranch = useMemo(() => {
    if (!Array.isArray(userBranches) || userBranches.length === 0) return null;
    const targetId = Number(scope?.branchId);
    if (targetId) {
      return userBranches.find((b) => Number(b.id) === targetId) || null;
    }
    return userBranches[0] || null;
  }, [userBranches, scope?.branchId]);

  const displayCompanyName = activeBranch?.company_name || profileData?.company_name || user?.companyName || user?.company_name || "";
  const displayBranchName = activeBranch?.name || profileData?.branch_name || user?.branchName || user?.branch_name || "";

  const normalizeType = (s) =>
    String(s || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "_");
  const toTitleCase = (str) => {
    if (!str) return "";
    return String(str)
      .replace(/[_-]+/g, " ")
      .trim()
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");
  };
  const displayType = (s) => {
    const t = normalizeType(s);
    if (t === "PAYROLL" || t === "SALARY_PROCESSING" || t === "HR_PAYROLL") return "Payroll";
    if (t === "FM_HELPDESK_TICKET" || t === "FM_HELPDESK" || t === "HELPDESK_TICKET") return "FM Helpdesk";
    if (t === "MATERIAL_REQUISITION") return "Material Requisition";
    if (t === "GENERAL_REQUISITION") return "General Requisition";
    if (t === "CREDIT_NOTE") return "Credit Note";
    if (t === "DEBIT_NOTE") return "Debit Note";
    if (t === "TRANSPORT_BILLING") return "Transport Billing";
    if (t === "RETURN_TO_STORES") return "Return to Stores";
    if (t === "SALES_ORDER") return "Sales Order";
    if (t === "STOCK_ADJUSTMENT") return "Stock Adjustment";
    if (t === "JOURNAL_VOUCHER" || t === "JV") return "Journal Voucher";
    if (t === "PAYMENT_VOUCHER" || t === "PV") return "Payment Voucher";
    if (t === "RECEIPT_VOUCHER" || t === "RV") return "Receipt Voucher";
    if (t === "CONTRA_VOUCHER" || t === "CV") return "Contra Voucher";
    if (t === "PETTY_CASH" || t === "PETTY_CASH_BOOK") return "Petty Cash";
    if (t.startsWith("PURCHASE_ORDER:")) {
      const sub = t.split(":")[1];
      if (sub === "LOCAL") return "Purchase Order - Local";
      if (sub === "IMPORT") return "Purchase Order - Import";
      return "Purchase Order";
    }
    if (t === "GOODS_RECEIPT" || t === "GRN" || t === "GOODS_RECEIPT_NOTE") return "GRN";
    if (
      t === "GOODS_RECEIPT:LOCAL" ||
      t === "GRN:LOCAL" ||
      t === "GOODS_RECEIPT_NOTE:LOCAL"
    )
      return "GRN Local";
    if (
      t === "GOODS_RECEIPT:IMPORT" ||
      t === "GRN:IMPORT" ||
      t === "GOODS_RECEIPT_NOTE:IMPORT"
    )
      return "GRN Import";
    return toTitleCase(s || "Document");
  };
  const typeKey = (it) => {
    const base = normalizeType(it.document_type);
    if (base === "PURCHASE_ORDER") {
      const sub = normalizeType(it.po_type);
      return sub ? `${base}:${sub}` : base;
    }
    if (
      base === "GOODS_RECEIPT" ||
      base === "GRN" ||
      base === "GOODS_RECEIPT_NOTE"
    ) {
      const ref = String(it.doc_ref || "");
      const sub = ref.startsWith("GL-")
        ? "LOCAL"
        : ref.startsWith("GI-")
          ? "IMPORT"
          : "";
      return sub ? `${base}:${sub}` : base;
    }
    return base;
  };
  const uniquePending = useMemo(() => {
    const m = new Map();
    for (const it of pendingItems) {
      const key = String(
        it.workflow_instance_id ||
          `${normalizeType(it.document_type)}-${it.document_id}`,
      );
      if (!m.has(key)) m.set(key, it);
    }
    return Array.from(m.values());
  }, [pendingItems]);
  const filteredPending = useMemo(() => {
    return uniquePending;
  }, [uniquePending]);
  const groupedPending = useMemo(() => {
    const out = {};
    for (const it of filteredPending) {
      const k = typeKey(it);
      if (!out[k]) out[k] = [];
      out[k].push(it);
    }
    return out;
  }, [filteredPending]);
  const orderedGroups = useMemo(() => {
    const keys = Object.keys(groupedPending);
    const order = [
      "MATERIAL_REQUISITION",
      "RETURN_TO_STORES",
      "STOCK_ADJUSTMENT",
    ];
    const head = order.filter((k) => keys.includes(k));
    const tail = keys.filter((k) => !order.includes(k)).sort();
    return [...head, ...tail];
  }, [groupedPending]);
  const docLabel = (it) => {
    if (it.doc_title) return it.doc_title;
    const t = displayType(typeKey(it));
    const ref = it.doc_ref ? String(it.doc_ref) : `#${it.document_id}`;
    return `${t} — ${ref}`;
  };

  const formattedTodayDate = useMemo(() => {
    return new Date().toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }, []);

  const [favorites, setFavorites] = useState(() => getFavoritePages(user?.id));
  const [frequentPages, setFrequentPages] = useState(() => getFrequentPages(user?.id, 8));

  useEffect(() => {
    const handleFavChange = () => {
      setFavorites(getFavoritePages(user?.id));
      setFrequentPages(getFrequentPages(user?.id, 8));
    };
    handleFavChange();
    window.addEventListener("omnisuite_favorites_changed", handleFavChange);
    window.addEventListener("omnisuite_page_visits_changed", handleFavChange);
    return () => {
      window.removeEventListener("omnisuite_favorites_changed", handleFavChange);
      window.removeEventListener("omnisuite_page_visits_changed", handleFavChange);
    };
  }, [user?.id]);

  const displayPages = useMemo(() => {
    if (favorites && favorites.length > 0) {
      return favorites.slice(0, 8);
    }
    return [];
  }, [favorites]);

  const approvedNotifications = useMemo(() => {
    const uid = Number(user?.sub || user?.id);
    const filtered = notifications.filter((n) => {
      const msg = String(n?.message || "").toLowerCase();
      const isApproved = msg.includes("approved");
      const candidates = [
        Number(n.user_id),
        Number(n.target_user_id),
        Number(n.recipient_id),
        Number(n.assigned_user_id),
        Number(n.request_user_id),
      ];
      const rid = candidates.find((x) => Number.isFinite(x) && x > 0) ?? null;
      const belongs =
        Number.isFinite(uid) && uid > 0 ? rid == null || rid === uid : true;
      return isApproved && belongs;
    });
    return filtered;
  }, [notifications, user?.sub, user?.id]);

  const approvedList = useMemo(() => {
    const notifItems = approvedNotifications.map((n) => {
      const match = String(n.link || "").match(/approvals\/(\d+)/);
      const instanceId = match ? match[1] : null;
      return {
        id: `notif-${n.id}`,
        title: n.title || n.message || "Approved Document",
        subtitle: n.message || "Document approved",
        date: n.created_at,
        instanceId,
        link: n.link || (instanceId ? `/administration/workflows/approvals/${instanceId}` : "/administration/workflows/approved"),
        initiator: n.initiator || "System",
      };
    });

    const sentApproved = sentDocuments
      .filter((d) => String(d.status).toUpperCase() === "APPROVED")
      .map((d) => ({
        id: `sent-${d.id || d.workflow_instance_id}`,
        title: d.doc_title || d.title || `${d.document_type || "Document"} #${d.document_id || d.id}`,
        subtitle: "Document approved",
        date: d.submitted_at || d.created_at,
        instanceId: d.workflow_instance_id || d.instance_id,
        link: d.workflow_instance_id ? `/administration/workflows/approvals/${d.workflow_instance_id}` : "/administration/workflows/sent",
        initiator: user?.full_name || "You",
      }));

    const seen = new Set();
    const merged = [];
    for (const item of [...sentApproved, ...notifItems]) {
      const key = item.instanceId || item.title;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
    return merged;
  }, [approvedNotifications, sentDocuments, user?.full_name]);

  const itemsToDisplay = useMemo(() => {
    if (actionTab === "pending") {
      if (selectedCategory === "ALL") return uniquePending;
      return groupedPending[selectedCategory] || [];
    } else if (actionTab === "approved") {
      return approvedList;
    } else {
      return sentDocuments;
    }
  }, [actionTab, selectedCategory, uniquePending, groupedPending, approvedList, sentDocuments]);

  const openApprovalModal = async (id) => {
    setShowApprovalModal(true);
    setModalInstanceId(id);
    setModalLoading(true);
    setModalData(null);
    setModalComment("");
    try {
      const res = await client.get(`/workflows/approvals/instance/${id}`);
      const item = res.data?.item || null;
      setModalData(item);
      if (
        item &&
        !item.is_last_step &&
        Array.isArray(item.next_step_approvers)
      ) {
        const first = item.next_step_approvers[0];
        setModalNextUser(first ? first.id : null);
      } else {
        setModalNextUser(null);
      }
    } catch (e) {
      setModalData(null);
    } finally {
      setModalLoading(false);
    }
  };

  const [docHistoryModalOpen, setDocHistoryModalOpen] = useState(false);
  const [selectedDocItem, setSelectedDocItem] = useState(null);
  const [docHistoryLoading, setDocHistoryLoading] = useState(false);
  const [docWorkflowData, setDocWorkflowData] = useState(null);

  const handleOpenDocHistory = async (item, tabType) => {
    setSelectedDocItem({ ...item, _tabType: tabType });
    setDocHistoryModalOpen(true);
    setDocHistoryLoading(true);
    setDocWorkflowData(null);

    const instanceId = item.workflow_instance_id || item.instanceId || extractInstanceIdFromLink(item.link);
    if (instanceId) {
      try {
        const res = await client.get(`/workflows/approvals/instance/${instanceId}`);
        setDocWorkflowData(res.data?.item || null);
      } catch (e) {
        console.error("Failed to fetch workflow history:", e);
      } finally {
        setDocHistoryLoading(false);
      }
    } else {
      setDocHistoryLoading(false);
    }
  };

  const handleViewDocDetails = (item) => {
    if (!item) return;
    setDocHistoryModalOpen(false);
    if (item.link) {
      navigate(item.link);
    } else if (item.workflow_instance_id || item.instanceId) {
      const id = item.workflow_instance_id || item.instanceId;
      navigate(`/administration/workflows/approvals/${id}`);
    } else if (item._tabType === "sent") {
      navigate("/administration/workflows/sent");
    } else if (item._tabType === "approved") {
      navigate("/administration/workflows/approved");
    } else {
      navigate("/administration/workflows/approvals");
    }
  };

  const extractInstanceIdFromLink = (link) => {
    const s = String(link || "");
    const m = s.match(/approvals\/(\d+)/);
    return m ? Number(m[1]) : null;
  };

  const markNotificationRead = async (id) => {
    try {
      await client.put(`/workflows/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)),
      );
    } catch {
      // ignore
    }
  };

  const closeApprovalModal = () => {
    setShowApprovalModal(false);
    setModalInstanceId(null);
    setModalData(null);
    setModalComment("");
    setModalLoading(false);
    setModalProcessing(false);
    setModalNextUser(null);
  };

  const handleModalAction = async (action) => {
    if (!modalInstanceId) return;
    if (!modalComment && (action === "REJECT" || action === "RETURN")) {
      toast.warning("Please provide a comment for rejection/return");
      return;
    }
    if (action === "APPROVE" && modalData && !modalData.is_last_step) {
      if (!modalNextUser) {
        toast.warning("Please select the next approver");
        return;
      }
    }
    setModalProcessing(true);
    try {
      await client.post(`/workflows/${modalInstanceId}/action`, {
        action,
        comments: modalComment,
        target_user_id:
          modalData && !modalData.is_last_step ? modalNextUser : null,
      });
      try {
        const status =
          action === "APPROVE"
            ? modalData && modalData.is_last_step
              ? "APPROVED"
              : "PENDING_APPROVAL"
            : action === "RETURN"
              ? "DRAFT"
              : action;
        const evt = new CustomEvent("omni.workflow.status", {
          detail: {
            status,
            documentType: modalData?.document_type,
            documentId: modalData?.document_id,
            instanceId: modalInstanceId,
            action: action,
          },
        });
        window.dispatchEvent(evt);
      } catch {}
      setPendingItems((items) =>
        items.filter((i) => i.workflow_instance_id !== modalInstanceId),
      );
      try {
        const msg =
          action === "APPROVE"
            ? modalData && !modalData.is_last_step
              ? (() => {
                  const name =
                    Array.isArray(modalData?.next_step_approvers) &&
                    modalData.next_step_approvers.find(
                      (u) => Number(u.id) === Number(modalNextUser),
                    )?.username;
                  return `Forwarded to ${name || "next approver"}`;
                })()
              : "Document approved successfully"
            : action === "REJECT"
              ? "Document rejected successfully"
              : action === "RETURN"
                ? "Document returned successfully"
                : "Action completed successfully";
        toast.success(msg);
      } catch {}
      closeApprovalModal();
    } catch (e) {
      toast.error(e?.response?.data?.message || "Action failed");
    } finally {
      setModalProcessing(false);
    }
  };

  function fmtCurrency(n) {
    const num = Number(n || 0);
    return `GH₵${num.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  const allPossibleMetrics = React.useMemo(() => {
    const defaultIcons = {
      sales: "💰", purchase: "🛒", inventory: "📦", finance: "🏦", hr: "👔",
      maintenance: "🛠️", production: "🏭", projects: "📌", pos: "💳",
      bi: "📈", executive: "👔", service: "📨", transport: "🚚", admin: "👤", system: "⚙️"
    };
    const defaultPaths = {
      sales: "/sales", purchase: "/purchase", inventory: "/inventory", finance: "/finance", hr: "/human-resources",
      maintenance: "/maintenance", "property-management": "/property-management", facilities: "/facilities", "environmental-health-safety": "/environmental-health-safety", production: "/production", projects: "/project-management", pos: "/pos",
      bi: "/reports", executive: "/reports", service: "/service-management", transport: "/transport", admin: "/administration", system: "/system-configuration"
    };
    const modAlias = {
      hr: "human-resources",
      projects: "project-management",
      service: "service-management",
      bi: "business-intelligence",
      executive: "executive-overview",
      admin: "administration"
    };

    const metrics = [];
    Object.entries(DASHBOARD_CARDS).forEach(([rawModKey, cards]) => {
      const canonicalMod = modAlias[rawModKey] || rawModKey;
      const modAllowed = isModuleEnabled(canonicalMod) || isModuleEnabled(rawModKey);
      
      cards.forEach(card => {
        // Check if card is permitted on Home
        const cardAllowedForHome = canViewDashboardElement("home", "card", card.key);
        if (cardAllowedForHome === false) {
          return;
        }

        // Check if card is explicitly forbidden in its parent module (only if NOT explicitly allowed for Home)
        if (
          !cardAllowedForHome &&
          (canViewDashboardElement(canonicalMod, "card", card.key) === false ||
           canViewDashboardElement(rawModKey, "card", card.key) === false)
        ) {
          return;
        }

        if (!modAllowed) {
          return;
        }

        let val = 0;
        
        // Comprehensive mapping for values:
        if (card.key === "pos-today-sales") val = overview?.todaySales || 0;
        else if (card.key === "pos-total-transactions") val = overview?.totalTransactions || 0;
        else if (card.key === "pos-avg-order") val = overview?.averageOrder || 0;
        else if (card.key === "pos-monthly-revenue") val = overview?.monthlyRevenue || 0;
        else if (card.key === "sales-active-customers") val = overview?.totalCustomers || 0;
        else if (card.key === "bi-company-revenue") val = overview?.monthlyRevenue || 0;
        else if (card.key === "bi-profit-margin") val = overview?.profitMargin || "24%";
        else if (card.key === "bi-top-product") val = overview?.topProduct || "Best Seller";
        else if (card.key === "sales-pending-orders") val = overview?.openQuotations || 0;
        else if (card.key === "sales-total-revenue") val = overview?.monthlyRevenue || 0;
        else if (card.key === "sales-avg-sales-this-month" || card.key === "avg-sales-this-month" || card.key === "average-sales-this-month") val = overview?.avgSalesThisMonth || 0;
        else if (card.key === "purchase-total-value") val = overview?.totalPurchases || 0;
        else if (card.key === "purchase-pending-pos") val = overview?.activePOs || 0;
        else if (card.key === "purchase-active-suppliers") val = overview?.activeSuppliers || 0;
        else if (card.key === "inventory-total-items") val = overview?.itemsTracked || overview?.totalItems || 0;
        else if (card.key === "inventory-lowStock" || card.key === "inventory-low-stock") val = overview?.lowStockItems || 0;
        else if (card.key === "inventory-warehouses") val = overview?.totalWarehouses || 1;
        else if (card.key === "finance-cash-balance") val = overview?.cashBalance || 0;
        else if (card.key === "finance-ar") val = overview?.arOutstanding || 0;
        else if (card.key === "finance-ap") val = overview?.apOutstanding || 0;
        else if (card.key === "hr-total-employees") val = overview?.activeEmployees || 0;
        else if (card.key === "hr-on-leave") val = overview?.onLeave || 0;
        else if (card.key === "hr-new-hires") val = overview?.newHires || 0;
        else if (card.key === "maint-open-work-orders") val = overview?.openRequests || overview?.openWorkOrders || 0;
        else if (card.key === "maint-assets-in-maint") val = overview?.activeJobs || 0;
        else if (card.key === "maint-total-assets") val = overview?.totalAssets || 0;
        else if (card.key === "prod-active-orders") val = overview?.activeProductionOrders || 0;
        else if (card.key === "prod-completed-orders") val = overview?.completedOrders || 0;
        else if (card.key === "prod-yield") val = overview?.productionYield || "98%";
        else if (card.key === "pm-total-projects" || card.key === "total-projects") {
          if (selectedScope !== "ALL") {
            const singleP = scopeProjects.find((p) => String(p.id) === String(selectedScope));
            val = singleP ? 1 : 0;
          } else {
            val = overview?.totalProjects || scopeProjects.length || 0;
          }
        }
        else if (card.key === "pm-active-projects" || card.key === "active-projects") {
          val = selectedScope !== "ALL" ? 1 : (overview?.activeProjects || 0);
        }
        else if (card.key === "pm-open-tasks" || card.key === "open-tasks" || card.key === "active-tasks") {
          if (selectedScope !== "ALL") {
            val = scopeTasks.filter((t) => String(t.project_id) === String(selectedScope) && !String(t.status || "").toUpperCase().includes("COMPLET")).length;
          } else {
            val = overview?.openTasks || 0;
          }
        }
        else if (card.key === "pm-overdue-tasks" || card.key === "overdue-tasks") {
          if (selectedScope !== "ALL") {
            const now = new Date();
            val = scopeTasks.filter((t) => {
              if (String(t.project_id) !== String(selectedScope)) return false;
              if (String(t.status || "").toUpperCase().includes("COMPLET")) return false;
              return t.due_date && new Date(t.due_date) < now;
            }).length;
          } else {
            val = overview?.overdueTasks || 0;
          }
        }
        else if (card.key === "pm-total-milestones" || card.key === "total-milestones") {
          val = selectedScope !== "ALL" ? 5 : (overview?.totalMilestones || 0);
        }
        else if (card.key === "pm-achieved-milestones" || card.key === "achieved-milestones") {
          if (selectedScope !== "ALL") {
            const singleP = scopeProjects.find((p) => String(p.id) === String(selectedScope));
            const comp = Number(singleP?.completion_percent || 0);
            val = [20, 40, 60, 80, 100].filter((t) => comp >= t).length;
          } else {
            val = overview?.achievedMilestones || 0;
          }
        }
        else if (card.key === "pm-total-budget" || card.key === "total-budget" || card.key === "project-budget") {
          if (selectedScope !== "ALL") {
            const singleP = scopeProjects.find((p) => String(p.id) === String(selectedScope));
            val = singleP ? Number(singleP.budget || 0) : 0;
          } else {
            val = overview?.totalProjectBudget || 0;
          }
        }
        else if (card.key === "pm-logged-hours" || card.key === "logged-hours" || card.key === "total-hours") val = overview?.totalLoggedHours || 0;
        else if (card.key === "pm-pending-requisitions" || card.key === "pm-material-requisitions") val = overview?.pendingRequisitions || 0;
        else if (card.key === "pm-open-claims" || card.key === "open-claims" || card.key === "pending-claims") val = overview?.openClaims || 0;
        else if (card.key === "pm-active-variations" || card.key === "active-variations" || card.key === "change-orders") val = overview?.activeVariations || 0;
        else if (card.key === "pm-open-snags" || card.key === "open-snags" || card.key === "snags" || card.key === "defects") val = overview?.openSnags || 0;
        else if (card.key === "exec-gross-profit") val = overview?.grossProfit || overview?.monthlyRevenue || 0;
        else if (card.key === "exec-net-income") val = overview?.netIncome || 0;
        else if (card.key === "exec-total-expenses") val = overview?.totalExpenses || 0;
        else if (card.key === "sm-active-contracts") val = overview?.serviceRequests || 0;
        else if (card.key === "sm-pending-invoices") val = overview?.pendingServiceInvoices || 0;
        else if (card.key === "sm-total-revenue") val = overview?.totalServiceRevenue || 0;
        else if (card.key === "trans-ongoing-trips") val = overview?.activeTrips || 0;
        else if (card.key === "trans-active-vehicles") val = overview?.totalVehicles || 0;
        else if (card.key === "trans-pending-maint") val = overview?.pendingMaintenance || 0;
        else if (card.key === "admin-active-users") val = overview?.activeUsers || 0;
        else if (card.key === "admin-role-count") val = overview?.roleCount || 0;
        else if (card.key === "admin-recent-logins") val = overview?.recentLogins || 0;
        else if (card.key === "sys-cpu-usage") val = overview?.cpuUsage || "12%";
        else if (card.key === "sys-memory-usage") val = overview?.memoryUsage || "45%";
        else if (card.key === "sys-active-sessions") val = overview?.activeSessions || 1;
        
        // Currency formatting for known monetary values
        const isMonetary = [
          "sales-total-revenue",
          "sales-avg-sales-this-month",
          "avg-sales-this-month",
          "average-sales-this-month",
          "pos-today-sales",
          "pos-avg-order",
          "pos-monthly-revenue",
          "bi-company-revenue",
          "purchase-total-value",
          "finance-cash-balance",
          "finance-ar",
          "finance-ap",
          "exec-gross-profit",
          "exec-net-income",
          "exec-total-expenses",
          "sm-total-revenue",
          "pm-total-budget",
          "total-budget",
          "project-budget"
        ].includes(card.key);
        const finalValue = isMonetary ? fmtCurrency(val) : String(val);

        const pmCardIcons = {
          "pm-total-projects": "📁",
          "pm-active-projects": "🚀",
          "pm-open-tasks": "📋",
          "pm-overdue-tasks": "⚠️",
          "pm-total-milestones": "🚩",
          "pm-achieved-milestones": "🎯",
          "pm-total-budget": "💰",
          "pm-logged-hours": "⏱️",
          "pm-pending-requisitions": "📦",
          "pm-open-claims": "🧾",
          "pm-active-variations": "🔄",
          "pm-open-snags": "🔍"
        };
        const pmCardPaths = {
          "pm-total-projects": "/project-management/projects",
          "pm-active-projects": "/project-management/projects",
          "pm-open-tasks": "/project-management/tasks",
          "pm-overdue-tasks": "/project-management/tasks",
          "pm-total-milestones": "/project-management/planning-and-scheduling",
          "pm-achieved-milestones": "/project-management/planning-and-scheduling",
          "pm-total-budget": "/project-management/cost-control",
          "pm-logged-hours": "/project-management/tasks",
          "pm-pending-requisitions": "/project-management/material-requisitions",
          "pm-open-claims": "/project-management/invoices",
          "pm-active-variations": "/project-management/cost-control",
          "pm-open-snags": "/project-management/defects"
        };

        const deriveCardBadge = () => {
          const fromApi =
            overview?.badges?.[card.key]?.text ||
            (card.key.includes("avg-sales")
              ? overview?.badges?.["sales-avg-sales-this-month"]?.text
              : "") ||
            "";
          if (fromApi) return fromApi;

          const k = String(card.key || "").toLowerCase();
          const lbl = String(card.label || "").toLowerCase();
          const num = Number(val || 0);
          const pct = (part, total) => {
            const t = Number(total || 0);
            return t > 0 ? Math.round((Number(part || 0) / t) * 100) : 0;
          };

          if (k === "sales-pending-orders" || lbl.includes("quotation")) {
            return num > 0 ? `${num} awaiting conversion` : "All caught up";
          }
          if (lbl.includes("deliver")) {
            return num > 0 ? `${num} pending dispatch` : "All dispatched";
          }
          if (k === "purchase-active-suppliers" || lbl.includes("supplier")) {
            return num > 0 ? `${num} verified vendors` : "0 active vendors";
          }
          if (lbl.includes("approval")) {
            const pendingCount = Number(overview?.pendingApprovals ?? num ?? 0);
            return pendingCount > 0 ? `${pendingCount} awaiting review` : "All caught up";
          }
          if (k === "purchase-pending-pos" || lbl.includes("purchase order")) {
            return num > 0 ? `${num} open orders` : "No open POs";
          }
          if (k === "purchase-total-value") {
            return `${overview?.activePOs ?? 0} active POs`;
          }
          if (k === "sales-active-customers" || lbl.includes("customer")) {
            return num > 0 ? `${num} registered` : "0 customers";
          }
          if (k === "sales-total-revenue" || k === "pos-monthly-revenue" || k === "bi-company-revenue") {
            return `${overview?.totalTransactions ?? 0} transactions`;
          }
          if (k === "pos-today-sales") {
            return `${overview?.totalTransactions ?? 0} receipts today`;
          }
          if (k === "inventory-total-items" || lbl.includes("item")) {
            return `${overview?.lowStockItems ?? 0} low stock`;
          }
          if (k === "inventory-lowstock" || k === "inventory-low-stock" || lbl.includes("low stock")) {
            return num > 0 ? `${num} need reorder` : "Stock healthy";
          }
          if (k === "inventory-warehouses" || lbl.includes("warehouse")) {
            return `${num} active location${num === 1 ? "" : "s"}`;
          }
          if (k === "finance-cash-balance") {
            return `AP: ${fmtCurrency(overview?.apOutstanding || 0)}`;
          }
          if (k === "finance-ar") {
            return "Receivables due";
          }
          if (k === "finance-ap") {
            return "Payables due";
          }
          if (k === "hr-total-employees" || lbl.includes("employee")) {
            return `${overview?.onLeave ?? 0} on leave`;
          }
          if (k === "hr-on-leave") {
            return num > 0 ? `${num} away today` : "Full attendance";
          }
          if (k === "hr-new-hires") {
            return num > 0 ? `${num} recent joiners` : "No new hires";
          }
          if (k === "maint-open-work-orders" || lbl.includes("work order")) {
            return num > 0 ? `${num} open` : "All clear";
          }
          if (k === "prod-active-orders") {
            return num > 0 ? `${num} in progress` : "Idle";
          }
          if (k === "prod-completed-orders") {
            const total = Number(overview?.activeProductionOrders || 0) + num;
            return `${pct(num, total)}% complete`;
          }
          if (k === "pm-total-projects" || k === "total-projects") {
            const active = Number(overview?.activeProjects || 0);
            return `${active} active (${pct(active, num)}%)`;
          }
          if (k === "pm-open-tasks" || k === "open-tasks" || k === "active-tasks") {
            const overdue = Number(overview?.overdueTasks || 0);
            return overdue > 0 ? `${overdue} overdue` : "On schedule";
          }
          if (k === "pm-overdue-tasks" || k === "overdue-tasks") {
            return num > 0 ? "Needs attention" : "All on track";
          }
          if (k === "admin-active-users") {
            return `${overview?.roleCount ?? 0} roles active`;
          }
          if (k === "trans-ongoing-trips") {
            return `${overview?.totalVehicles ?? 0} fleet vehicles`;
          }
          return num > 0 ? `${num} active` : "Up to date";
        };

        metrics.push({
          key: card.key,
          moduleKey: rawModKey,
          label: card.label,
          value: finalValue,
          badge: deriveCardBadge(),
          icon: pmCardIcons[card.key] || defaultIcons[rawModKey] || "📊",
          path: pmCardPaths[card.key] || defaultPaths[rawModKey] || "/"
        });
      });
    });
    
    return metrics;
  }, [overview, fmtCurrency, isModuleEnabled, canViewDashboardElement, selectedScope, scopeProjects, scopeTasks]);

  const visibleMetrics = React.useMemo(() => {
    const checked = allPossibleMetrics.filter((m) => {
      if (!m.key) return false;
      const homeAllowed = canViewDashboardElement("home", "card", m.key);
      if (homeAllowed === false) return false;
      if (homeAllowed === true) return true;
      if (m.moduleKey && canViewDashboardElement(m.moduleKey, "card", m.key) === false) {
        return false;
      }
      return m.moduleKey ? canViewDashboardElement(m.moduleKey, "card", m.key) === true : false;
    });

    if (isBasicMode) {
      // Prioritize compelling, project-based portfolio metrics for project teams
      const pmKeys = [
        "pm-total-projects",
        "total-projects",
        "pm-active-projects",
        "active-projects",
        "pm-total-budget",
        "total-budget",
        "project-budget",
        "pm-overdue-tasks",
        "overdue-tasks",
        "pm-open-tasks",
        "open-tasks",
        "active-tasks",
        "pm-achieved-milestones",
        "achieved-milestones",
        "pm-total-milestones",
        "total-milestones",
        "pm-logged-hours",
        "logged-hours",
      ];
      const pmCards = [];
      pmKeys.forEach((key) => {
        const found = checked.find((c) => c.key === key);
        if (found && !pmCards.includes(found)) {
          pmCards.push(found);
        }
      });
      checked.forEach((c) => {
        if ((c.moduleKey === "project-management" || c.moduleKey === "projects") && !pmCards.includes(c)) {
          pmCards.push(c);
        }
      });
      const others = checked.filter((c) => !pmCards.includes(c));
      return [...pmCards, ...others].slice(0, 4);
    }

    return checked.slice(0, 4);
  }, [allPossibleMetrics, canViewDashboardElement, isBasicMode]);

  const assignedModulesWithPages = useMemo(() => {
    if (!isBasicMode) return [];

    const candidateModules = [
      { key: "sales", label: "Sales", path: "/sales", icon: "💳", color: "from-blue-600 to-indigo-600", lightBg: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200/60 dark:border-blue-800/60", badge: "Commercial" },
      { key: "inventory", label: "Inventory", path: "/inventory", icon: "🏬", color: "from-emerald-600 to-teal-600", lightBg: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800/60", badge: "Logistics" },
      { key: "purchase", label: "Procurement", path: "/purchase", icon: "🛒", color: "from-amber-600 to-orange-600", lightBg: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200/60 dark:border-amber-800/60", badge: "Procurement" },
      { key: "pos", label: "Point of Sale", path: "/pos", icon: "🏷️", color: "from-purple-600 to-fuchsia-600", lightBg: "bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 border-purple-200/60 dark:border-purple-800/60", badge: "Retail" },
      { key: "finance", label: "Finance & Accounts", path: "/finance", icon: "🏦", color: "from-emerald-700 to-green-700", lightBg: "bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300 border-green-200/60 dark:border-green-800/60", badge: "Accounting" },
      { key: "human-resources", label: "Human Resources", path: "/human-resources", icon: "👔", color: "from-sky-600 to-blue-600", lightBg: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300 border-sky-200/60 dark:border-sky-800/60", badge: "People" },
      { key: "maintenance", label: "Maintenance", path: "/maintenance", icon: "🛠️", color: "from-orange-600 to-amber-600", lightBg: "bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300 border-orange-200/60 dark:border-orange-800/60", badge: "Assets" },
      { key: "property-management", label: "Property Management", path: "/property-management", icon: "🏛️", color: "from-cyan-600 to-teal-700", lightBg: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300 border-cyan-200/60 dark:border-cyan-800/60", badge: "Properties" },
      { key: "facilities", label: "Facilities Management", path: "/facilities", icon: "🏢", color: "from-emerald-600 to-teal-700", lightBg: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800/60", badge: "Facilities" },
      { key: "asset-management", label: "Asset Management", path: "/asset-management", icon: "📦", color: "from-blue-600 to-cyan-600", lightBg: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200/60 dark:border-blue-800/60", badge: "Assets" },
      { key: "production", label: "Production", path: "/production", icon: "🏭", color: "from-violet-600 to-purple-600", lightBg: "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300 border-violet-200/60 dark:border-violet-800/60", badge: "Factory" },
      { key: "project-management", label: "Project Management", path: "/project-management", icon: "📌", color: "from-rose-600 to-red-600", lightBg: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border-rose-200/60 dark:border-rose-800/60", badge: "Projects" },
      { key: "environmental-health-safety", label: "Health & Safety (EHS)", path: "/environmental-health-safety", icon: "🛡️", color: "from-emerald-700 to-teal-800", lightBg: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800/60", badge: "Safety" },
      { key: "service-management", label: "Service Management", path: "/service-management", icon: "🎧", color: "from-cyan-600 to-teal-600", lightBg: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300 border-cyan-200/60 dark:border-cyan-800/60", badge: "Support" },
      { key: "transport", label: "Transport & Fleet", path: "/transport", icon: "🚚", color: "from-teal-600 to-emerald-600", lightBg: "bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300 border-teal-200/60 dark:border-teal-800/60", badge: "Fleet" },
      { key: "business-intelligence", label: "Business Intelligence", path: "/business-intelligence", icon: "📈", color: "from-indigo-600 to-violet-600", lightBg: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 border-indigo-200/60 dark:border-indigo-800/60", badge: "Analytics" },
      { key: "executive-overview", label: "Executive Overview", path: "/executive-overview", icon: "📊", color: "from-blue-700 to-cyan-700", lightBg: "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border-blue-200/60 dark:border-blue-800/60", badge: "Executive" },
      { key: "administration", label: "Administration", path: "/administration", icon: "⚙️", color: "from-[#69274f] to-[#4a1836]", lightBg: "bg-[#69274f]/10 text-[#69274f] dark:bg-[#69274f]/30 dark:text-[#dfacc7] border-[#69274f]/30 dark:border-[#69274f]/40", badge: "Security" },
      { key: "system-configuration", label: "System Configuration", path: "/system-configuration", icon: "🔧", color: "from-zinc-700 to-slate-800", lightBg: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 border-zinc-200/60 dark:border-zinc-700/60", badge: "Setup" },
    ];

    const allowed = candidateModules.filter((m) => {
      if (m.key === "system-configuration") {
        return Number(user?.id) === 1 || (Number(user?.id) === 2 && canViewModule(m.key));
      }
      if (typeof canViewModule === "function") {
        return canViewModule(m.key);
      }
      return isModuleEnabled(m.key);
    });

    return allowed
      .map((mod) => {
        const pages = getAssignedPagesForModule(mod.key, perm, 3);
        return {
          ...mod,
          pages,
        };
      })
      .filter((mod) => mod.pages.length > 0);
  }, [isBasicMode, canViewModule, isModuleEnabled, perm, user?.id]);

  // Quick Actions section removed per request

  const sentSummary = useMemo(() => {
    const total = sentDocuments.length;
    const pending = sentDocuments.filter((d) => d.status === "PENDING" || !d.status).length;
    const approved = sentDocuments.filter((d) => d.status === "APPROVED").length;
    return { total, pending, approved };
  }, [sentDocuments]);
  const loadChatUnread = useCallback(async () => {
    try {
      const res = await client.get("/chat/unread-count");
      setUnreadChatCount(Number(res?.data?.unread || 0));
    } catch {
      setUnreadChatCount(0);
    }
  }, []);

  const socket = useSocket();
  useEffect(() => {
    const t = setTimeout(() => loadChatUnread(), 250);
    return () => clearTimeout(t);
  }, [loadChatUnread]);

  useEffect(() => {
    if (!socket) return;
    const onNewNotif = (notif) => {
      if (!notif) return;
      setNotifications((prev) => {
        if (prev.some((n) => Number(n.id) === Number(notif.id))) return prev;
        return [notif, ...prev];
      });
    };
    const onNewPost = () => {
      client
        .get("/workflows/notifications")
        .then((res) => {
          if (Array.isArray(res.data?.items)) setNotifications(res.data.items);
        })
        .catch(() => {});
    };
    const onRecvMsg = () => {
      loadChatUnread();
      client
        .get("/workflows/notifications")
        .then((res) => {
          if (Array.isArray(res.data?.items)) setNotifications(res.data.items);
        })
        .catch(() => {});
    };

    socket.on("notifications:new", onNewNotif);
    socket.on("new_post", onNewPost);
    socket.on("receive_message", onRecvMsg);
    socket.on("message_read", onRecvMsg);

    return () => {
      socket.off("notifications:new", onNewNotif);
      socket.off("new_post", onNewPost);
      socket.off("receive_message", onRecvMsg);
      socket.off("message_read", onRecvMsg);
    };
  }, [socket, loadChatUnread]);

  useEffect(() => {
    const onRefresh = () => {
      loadChatUnread();
      client
        .get("/workflows/notifications")
        .then((res) => {
          if (Array.isArray(res.data?.items)) setNotifications(res.data.items);
        })
        .catch(() => {});
    };
    window.addEventListener("omni.chat.unread.refresh", onRefresh);
    window.addEventListener("omni.chat.sent", onRefresh);
    return () => {
      window.removeEventListener("omni.chat.unread.refresh", onRefresh);
      window.removeEventListener("omni.chat.sent", onRefresh);
    };
  }, [loadChatUnread]);

  const postNotificationsUnread = useMemo(
    () =>
      notifications.filter(
        (n) =>
          Number(n.is_read) !== 1 &&
          String(n.link || "").startsWith("/social-feed"),
      ),
    [notifications],
  );

  const unreadMessageNotifications = useMemo(
    () =>
      notifications.filter(
        (n) =>
          Number(n.is_read) !== 1 &&
          String(n.link || "").startsWith("/social-feed"),
      ),
    [notifications],
  );

  const totalNoticeAndMessageUnread = useMemo(() => {
    return postNotificationsUnread.length;
  }, [postNotificationsUnread.length]);

  const unreadNoticeList = useMemo(() => {
    const unreadNotifs = notifications.filter(
      (n) => Number(n.is_read) !== 1 && String(n.link || "").startsWith("/social-feed")
    );
    return unreadNotifs.map((n) => {
      const matchPostId = Number(String(n.link || "").replace("/social-feed/", "")) || null;
      const matched = matchPostId ? postAlerts.find((p) => Number(p.id) === matchPostId) : null;
      return {
        notifId: n.id,
        postId: matchPostId,
        userName: matched?.full_name || matched?.username || n.title?.replace("New post from ", "") || "User",
        avatar: matched?.profile_picture_url || "/default-avatar.png",
        snippet: matched?.content || n.message || "New message",
        created_at: n.created_at || matched?.created_at,
      };
    });
  }, [notifications, postAlerts]);
  const postNotificationsAll = useMemo(
    () =>
      notifications.filter((n) =>
        String(n.link || "").startsWith("/social-feed")
      ),
    [notifications],
  );
  const otherNotificationsUnread = useMemo(
    () =>
      notifications.filter(
        (n) =>
          Number(n.is_read) !== 1 &&
          !String(n.link || "").startsWith("/social-feed"),
      ),
    [notifications],
  );
  const loadPostAlerts = async () => {
    try {
      setPostAlertsLoading(true);
      const res = await client.get(`/social-feed?offset=0&limit=200`);
      const data = res?.data || {};
      const items = Array.isArray(data.data) ? data.data : [];
      setPostAlerts(items);
    } catch {
      setPostAlerts([]);
    } finally {
      setPostAlertsLoading(false);
    }
  };

  const username = user?.username || user?.user_name || user?.name || user?.full_name || "User";
  const fullName = user?.full_name || user?.name || user?.username || "User";

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const reader = new FileReader();
      const base64 = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const { data } = await client.put("/auth/me/photo", {
        profile_picture: base64,
      });
      setProfileData(data.user || null);
      toast.success("Photo updated");
    } catch (err) {
      toast.error("Failed to upload photo");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePhotoRemove = async () => {
    setProfileData((prev) =>
      prev ? { ...prev, profile_picture_url: null } : prev,
    );
  };

  return (
    <div
      data-layout-mode={isBasicMode ? "basic" : "standard"}
      data-app-mode={isBasicMode ? "BASIC" : "STANDARD"}
      className={`min-h-screen px-2.5 pb-6 md:px-4 md:pb-8 pt-2 md:pt-2.5 font-sans text-slate-900 bg-[#fbfcfd] dark:bg-slate-950/60 ${
        !isBasicMode ? "homepage-standard-mode" : "homepage-basic-mode"
      }`}
    >
      <div className="max-w-7xl mx-auto space-y-3 fullbleed-sm pt-0 mt-0">
        {/* Tickers / Stats Grid - Mobile Moving Carousel & Medium 2-Grid Columns */}
        {visibleMetrics.length > 0 && (
          <MobileMovingCarousel data-home-carousel gridColsClass="md:grid-cols-2 lg:grid-cols-4"
            gapClass="gap-3 md:gap-4"
            autoInterval={3500}
          >
          {visibleMetrics.map((metric, index) => {
            const cardType = index % 5;
            if (cardType === 0) {
              // Card 1: Steel Blue (Matching Marked Card in Business Overview: #24526d)
              return (
                <div
                  key={index}
                  className="w-full h-full relative overflow-hidden rounded-2xl sm:rounded-[24px] lg:rounded-2xl min-h-[185px] sm:min-h-[210px] lg:min-h-[145px] lg:max-h-[147px] lg:h-[145px] p-5 sm:p-7 lg:p-4 lg:py-3.5 lg:px-5 border border-white/10 hover:border-white/20 hover:-translate-y-1 hover:scale-[1.01] active:scale-[0.98] transition-all duration-300 ease-out group bg-[#24526d] text-white shadow-sm"
                >
                  {/* Background Geometric Elements */}
                  <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-2xl sm:rounded-[24px] lg:rounded-2xl">
                    {/* Subtle Fluid Wave Overlays */}
                    <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 300 150" fill="none">
                      <path d="M80 0 C 150 30, 220 70, 300 30 L 300 0 Z" fill="rgba(255,255,255,0.08)" />
                      <path d="M0 80 C 60 75, 110 115, 150 150 L 0 150 Z" fill="rgba(0,0,0,0.12)" />
                    </svg>

                    {/* Top-Left Concentric Wireframe Ripple Rings */}
                    <svg className="absolute top-2.5 left-2.5 w-16 h-16 sm:w-20 sm:h-20" viewBox="0 0 80 80" fill="none">
                      <circle cx="18" cy="18" r="14" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
                      <circle cx="18" cy="18" r="26" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />
                      <circle cx="18" cy="18" r="38" stroke="rgba(255,255,255,0.1)" strokeWidth="1.2" />
                    </svg>

                    {/* Bottom-Right Concentric Arcs */}
                    <svg className="absolute -bottom-3 -right-3 w-24 h-24 sm:w-28 sm:h-28" viewBox="0 0 100 100" fill="none">
                      <circle cx="90" cy="90" r="38" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2" />
                      <circle cx="90" cy="90" r="60" stroke="rgba(255,255,255,0.14)" strokeWidth="1.2" />
                    </svg>

                    {/* Subtle Sparkline Wave in Bottom-Right */}
                    <svg className="w-10 h-5 text-white/20 absolute right-5 bottom-4 group-hover:text-white/40 transition-colors" viewBox="0 0 50 20" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M0 15 L10 12 L20 18 L30 8 L40 10 L50 2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>

                    <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-white/5 rounded-full blur-xl group-hover:scale-150 transition-transform duration-500" />
                  </div>

                  <div className="flex flex-col h-full justify-between relative z-10">
                    <div className="flex items-center justify-between min-h-[22px] lg:min-h-[18px]">
                      {/* Overlapping Translucent Circles Logo */}
                      <div className="flex items-center -space-x-1.5 opacity-70">
                        <div className="w-5 h-5 rounded-full bg-white/45 backdrop-blur-xs border border-white/20" />
                        <div className="w-5 h-5 rounded-full bg-white/30 backdrop-blur-xs border border-white/20" />
                      </div>

                      {metric.badge ? (
                        <span className="text-xs sm:text-sm lg:text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 lg:px-2 lg:py-0.5 rounded-full bg-black/25 backdrop-blur-md text-white border border-white/20 shadow-xs leading-none flex items-center gap-1">
                          {metric.badge}
                        </span>
                      ) : (
                        <span className="text-[10px] tracking-widest text-white/50 font-mono">
                          •••• 1234
                        </span>
                      )}
                    </div>

                    <div className="mt-4 sm:mt-6 lg:mt-1 min-w-0">
                      {renderMetricValue(metric.value, `${getResponsiveValueClass(metric.value)} drop-shadow-[0_2px_8px_rgba(0,0,0,0.3)]`)}
                      <div className="mt-2 lg:mt-0.5 text-xs sm:text-sm lg:text-xs font-extrabold text-white/95 uppercase tracking-wider leading-snug break-words line-clamp-2 lg:line-clamp-1" title={metric.label}>
                        {metric.label}
                      </div>
                    </div>
                  </div>
                </div>
              );
            } else if (cardType === 1) {
              // Card 2: Warm Golden Yellow with Organic Waves & Dot Matrix (Matching Reference Image Card 2)
              return (
                <div
                  key={index}
                  className="w-full h-full relative overflow-hidden rounded-2xl sm:rounded-[24px] lg:rounded-2xl min-h-[185px] sm:min-h-[210px] lg:min-h-[145px] lg:max-h-[147px] lg:h-[145px] p-5 sm:p-7 lg:p-4 lg:py-3.5 lg:px-5 border border-white/10 hover:border-white/20 hover:-translate-y-1 hover:scale-[1.01] active:scale-[0.98] transition-all duration-300 ease-out group bg-[#ebb028] text-white shadow-sm"
                >
                  {/* Background Geometric Elements */}
                  <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-2xl sm:rounded-[24px] lg:rounded-2xl">
                    {/* Organic Wave Overlays */}
                    <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 300 150" fill="none">
                      <path d="M110 0 C 170 35, 230 75, 300 35 L 300 0 Z" fill="rgba(0,0,0,0.08)" />
                      <path d="M160 0 C 210 20, 260 45, 300 15 L 300 0 Z" fill="rgba(255,255,255,0.18)" />
                      <path d="M0 85 C 50 80, 95 115, 135 150 L 0 150 Z" fill="rgba(0,0,0,0.06)" />
                    </svg>
                    {/* Top-Right Dot Matrix Grid (4x3 dots) */}
                    <svg className="absolute top-3.5 right-4 w-12 h-9" viewBox="0 0 48 36" fill="none">
                      <circle cx="6" cy="6" r="2" fill="rgba(255,255,255,0.45)" />
                      <circle cx="18" cy="6" r="2" fill="rgba(255,255,255,0.45)" />
                      <circle cx="30" cy="6" r="2" fill="rgba(255,255,255,0.45)" />
                      <circle cx="42" cy="6" r="2" fill="rgba(255,255,255,0.45)" />
                      <circle cx="6" cy="18" r="2" fill="rgba(255,255,255,0.45)" />
                      <circle cx="18" cy="18" r="2" fill="rgba(255,255,255,0.45)" />
                      <circle cx="30" cy="18" r="2" fill="rgba(255,255,255,0.45)" />
                      <circle cx="42" cy="18" r="2" fill="rgba(255,255,255,0.45)" />
                      <circle cx="6" cy="30" r="2" fill="rgba(255,255,255,0.45)" />
                      <circle cx="18" cy="30" r="2" fill="rgba(255,255,255,0.45)" />
                      <circle cx="30" cy="30" r="2" fill="rgba(255,255,255,0.45)" />
                      <circle cx="42" cy="30" r="2" fill="rgba(255,255,255,0.45)" />
                    </svg>
                    {/* Bottom-Right Concentric Arcs */}
                    <svg className="absolute -bottom-4 -right-4 w-28 h-28" viewBox="0 0 110 110" fill="none">
                      <circle cx="95" cy="95" r="45" stroke="rgba(255,255,255,0.25)" strokeWidth="1.2" />
                      <circle cx="95" cy="95" r="70" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />
                    </svg>
                  </div>

                  <div className="flex flex-col h-full justify-between relative z-10">
                    <div className="flex items-center justify-between min-h-[22px] lg:min-h-[18px]">
                      {/* Overlapping Translucent Circles Logo */}
                      <div className="flex items-center -space-x-1.5 opacity-70">
                        <div className="w-5 h-5 rounded-full bg-white/45 backdrop-blur-xs border border-white/20" />
                        <div className="w-5 h-5 rounded-full bg-white/30 backdrop-blur-xs border border-white/20" />
                      </div>

                      {metric.badge ? (
                        <span className="text-xs sm:text-sm lg:text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 lg:px-2 lg:py-0.5 rounded-full bg-black/20 backdrop-blur-md text-white border border-white/20 shadow-xs leading-none flex items-center gap-1">
                          {metric.badge}
                        </span>
                      ) : (
                        <span className="text-[10px] tracking-widest text-white/50 font-mono">
                          •••• 1234
                        </span>
                      )}
                    </div>

                    <div className="mt-4 sm:mt-6 lg:mt-1 min-w-0">
                      {renderMetricValue(metric.value, `${getResponsiveValueClass(metric.value)} drop-shadow-[0_2px_8px_rgba(0,0,0,0.25)]`)}
                      <div className="mt-2 lg:mt-0.5 text-xs sm:text-sm lg:text-xs font-extrabold text-white/95 uppercase tracking-wider leading-snug break-words line-clamp-2 lg:line-clamp-1" title={metric.label}>
                        {metric.label}
                      </div>
                    </div>
                  </div>
                </div>
              );
            } else if (cardType === 2) {
              // Card 3: Crisp Emerald Green with Organic Curves & Concentric Rings (Matching Reference Image Card 3)
              return (
                <div
                  key={index}
                  className="w-full h-full relative overflow-hidden rounded-2xl sm:rounded-[24px] lg:rounded-2xl min-h-[185px] sm:min-h-[210px] lg:min-h-[145px] lg:max-h-[147px] lg:h-[145px] p-5 sm:p-7 lg:p-4 lg:py-3.5 lg:px-5 border border-white/10 hover:border-white/20 hover:-translate-y-1 hover:scale-[1.01] active:scale-[0.98] transition-all duration-300 ease-out group bg-[#1ea85d] text-white shadow-sm"
                >
                  {/* Background Geometric Elements */}
                  <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-2xl sm:rounded-[24px] lg:rounded-2xl">
                    {/* Organic Wave Overlays */}
                    <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 300 150" fill="none">
                      <path d="M80 0 C 145 25, 215 65, 300 25 L 300 0 Z" fill="rgba(255,255,255,0.16)" />
                      <path d="M190 150 C 225 105, 265 85, 300 95 L 300 150 Z" fill="rgba(0,0,0,0.12)" />
                      <path d="M0 95 C 40 85, 75 120, 115 150 L 0 150 Z" fill="rgba(255,255,255,0.08)" />
                    </svg>
                    {/* Top-Left Fine Concentric Ripple Rings */}
                    <svg className="absolute top-2 left-2 w-20 h-20 sm:w-24 sm:h-24" viewBox="0 0 90 90" fill="none">
                      <circle cx="18" cy="18" r="16" stroke="rgba(255,255,255,0.24)" strokeWidth="1.2" />
                      <circle cx="18" cy="18" r="30" stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" />
                      <circle cx="18" cy="18" r="44" stroke="rgba(255,255,255,0.11)" strokeWidth="1.2" />
                    </svg>
                    {/* Bottom-Right Concentric Arcs */}
                    <svg className="absolute -bottom-4 -right-4 w-28 h-28" viewBox="0 0 110 110" fill="none">
                      <circle cx="95" cy="95" r="42" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
                      <circle cx="95" cy="95" r="68" stroke="rgba(255,255,255,0.15)" strokeWidth="1.2" />
                    </svg>
                  </div>

                  <div className="flex flex-col h-full justify-between relative z-10">
                    <div className="flex items-center justify-between min-h-[22px] lg:min-h-[18px]">
                      {/* Overlapping Translucent Circles Logo */}
                      <div className="flex items-center -space-x-1.5 opacity-70">
                        <div className="w-5 h-5 rounded-full bg-white/45 backdrop-blur-xs border border-white/20" />
                        <div className="w-5 h-5 rounded-full bg-white/30 backdrop-blur-xs border border-white/20" />
                      </div>

                      {metric.badge ? (
                        <span className="text-xs sm:text-sm lg:text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 lg:px-2 lg:py-0.5 rounded-full bg-black/20 backdrop-blur-md text-white border border-white/20 shadow-xs leading-none flex items-center gap-1">
                          {metric.badge}
                        </span>
                      ) : (
                        <span className="text-[10px] tracking-widest text-white/50 font-mono">
                          •••• 1234
                        </span>
                      )}
                    </div>

                    <div className="mt-4 sm:mt-6 lg:mt-1 min-w-0">
                      {renderMetricValue(metric.value, `${getResponsiveValueClass(metric.value)} drop-shadow-[0_2px_8px_rgba(0,0,0,0.25)]`)}
                      <div className="mt-2 lg:mt-0.5 text-xs sm:text-sm lg:text-xs font-extrabold text-white/95 uppercase tracking-wider leading-snug break-words line-clamp-2 lg:line-clamp-1" title={metric.label}>
                        {metric.label}
                      </div>
                    </div>
                  </div>
                </div>
              );
            } else if (cardType === 3) {
              // Card 4: Rich Plum / Mulberry Wine (Matching Marked Card in Business Overview: #69274f)
              return (
                <div
                  key={index}
                  className="w-full h-full relative overflow-hidden rounded-2xl sm:rounded-[24px] lg:rounded-2xl min-h-[185px] sm:min-h-[210px] lg:min-h-[145px] lg:max-h-[147px] lg:h-[145px] p-5 sm:p-7 lg:p-4 lg:py-3.5 lg:px-5 border border-white/10 hover:border-white/20 hover:-translate-y-1 hover:scale-[1.01] active:scale-[0.98] transition-all duration-300 ease-out group bg-[#69274f] text-white shadow-sm"
                >
                  {/* Background Geometric Elements */}
                  <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-2xl sm:rounded-[24px] lg:rounded-2xl">
                    {/* Subtle Fluid Wave Overlays */}
                    <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 300 150" fill="none">
                      <path d="M100 0 C 170 30, 235 60, 300 25 L 300 0 Z" fill="rgba(255,255,255,0.08)" />
                      <path d="M0 90 C 55 80, 105 120, 145 150 L 0 150 Z" fill="rgba(0,0,0,0.15)" />
                    </svg>

                    {/* Top-Left Concentric Wireframe Rings */}
                    <svg className="absolute top-2.5 left-2.5 w-16 h-16 sm:w-20 sm:h-20" viewBox="0 0 80 80" fill="none">
                      <circle cx="18" cy="18" r="14" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
                      <circle cx="18" cy="18" r="26" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />
                      <circle cx="18" cy="18" r="38" stroke="rgba(255,255,255,0.1)" strokeWidth="1.2" />
                    </svg>

                    {/* Bottom-Right Concentric Arcs */}
                    <svg className="absolute -bottom-3 -right-3 w-24 h-24 sm:w-28 sm:h-28" viewBox="0 0 100 100" fill="none">
                      <circle cx="90" cy="90" r="38" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2" />
                      <circle cx="90" cy="90" r="60" stroke="rgba(255,255,255,0.14)" strokeWidth="1.2" />
                    </svg>

                    <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-white/10 rounded-full blur-xl group-hover:scale-150 transition-transform duration-500" />
                  </div>

                  <div className="flex flex-col h-full justify-between relative z-10">
                    <div className="flex items-center justify-between min-h-[22px] lg:min-h-[18px]">
                      {/* Overlapping Translucent Circles Logo */}
                      <div className="flex items-center -space-x-1.5 opacity-70">
                        <div className="w-5 h-5 rounded-full bg-white/45 backdrop-blur-xs border border-white/20" />
                        <div className="w-5 h-5 rounded-full bg-white/30 backdrop-blur-xs border border-white/20" />
                      </div>

                      {metric.badge ? (
                        <span className="text-xs sm:text-sm lg:text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 lg:px-2 lg:py-0.5 rounded-full bg-black/25 backdrop-blur-md text-white border border-white/20 shadow-xs leading-none flex items-center gap-1">
                          {metric.badge}
                        </span>
                      ) : (
                        <span className="text-[10px] tracking-widest text-white/50 font-mono">
                          •••• 1234
                        </span>
                      )}
                    </div>

                    <div className="mt-4 sm:mt-6 lg:mt-1 min-w-0">
                      {renderMetricValue(metric.value, `${getResponsiveValueClass(metric.value)} drop-shadow-[0_2px_8px_rgba(0,0,0,0.3)]`)}
                      <div className="mt-2 lg:mt-0.5 text-xs sm:text-sm lg:text-xs font-extrabold text-white/95 uppercase tracking-wider leading-snug break-words line-clamp-2 lg:line-clamp-1" title={metric.label}>
                        {metric.label}
                      </div>
                    </div>
                  </div>
                </div>
              );
            } else {
              // Card 5: Midnight Slate / Carbon with Electric Cyan Blobs & Dot Matrix
              return (
                <div
                  key={index}
                  className="w-full h-full relative overflow-hidden rounded-2xl sm:rounded-[24px] lg:rounded-2xl min-h-[185px] sm:min-h-[210px] lg:min-h-[145px] lg:max-h-[147px] lg:h-[145px] p-5 sm:p-7 lg:p-4 lg:py-3.5 lg:px-5 border border-white/10 hover:border-white/20 hover:-translate-y-1 hover:scale-[1.01] active:scale-[0.98] transition-all duration-300 ease-out group bg-[#0f172a] text-white shadow-sm"
                >
                  {/* Background Geometric Elements */}
                  <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-2xl sm:rounded-[24px] lg:rounded-2xl">
                    {/* Top-Right Electric Cyan Blob */}
                    <div className="absolute -top-10 -right-8 w-36 h-36 sm:w-44 sm:h-44 rounded-full bg-[#06b6d4] transition-transform duration-500 group-hover:scale-105" />
                    {/* Bottom-Left Ocean Blue Curve */}
                    <div className="absolute -bottom-14 -left-8 w-40 h-40 sm:w-48 sm:h-48 rounded-full bg-[#0284c7]/50 transition-transform duration-500 group-hover:scale-105" />
                    {/* Top-Left Dot Matrix */}
                    <svg className="absolute top-3.5 left-4 w-12 h-9" viewBox="0 0 48 36" fill="none">
                      <circle cx="6" cy="6" r="2" fill="rgba(255,255,255,0.3)" />
                      <circle cx="18" cy="6" r="2" fill="rgba(255,255,255,0.3)" />
                      <circle cx="30" cy="6" r="2" fill="rgba(255,255,255,0.3)" />
                      <circle cx="42" cy="6" r="2" fill="rgba(255,255,255,0.3)" />
                      <circle cx="6" cy="18" r="2" fill="rgba(255,255,255,0.3)" />
                      <circle cx="18" cy="18" r="2" fill="rgba(255,255,255,0.3)" />
                      <circle cx="30" cy="18" r="2" fill="rgba(255,255,255,0.3)" />
                      <circle cx="42" cy="18" r="2" fill="rgba(255,255,255,0.3)" />
                      <circle cx="6" cy="30" r="2" fill="rgba(255,255,255,0.3)" />
                      <circle cx="18" cy="30" r="2" fill="rgba(255,255,255,0.3)" />
                      <circle cx="30" cy="30" r="2" fill="rgba(255,255,255,0.3)" />
                      <circle cx="42" cy="30" r="2" fill="rgba(255,255,255,0.3)" />
                    </svg>
                    {/* Bottom-Right Concentric Arcs */}
                    <svg className="absolute -bottom-4 -right-4 w-28 h-28" viewBox="0 0 110 110" fill="none">
                      <circle cx="95" cy="95" r="40" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2" />
                      <circle cx="95" cy="95" r="65" stroke="rgba(255,255,255,0.15)" strokeWidth="1.2" />
                    </svg>
                  </div>

                  <div className="flex flex-col h-full justify-between relative z-10">
                    <div className="flex items-center justify-between min-h-[22px] lg:min-h-[18px]">
                      {/* Overlapping Translucent Circles Logo */}
                      <div className="flex items-center -space-x-1.5 opacity-70">
                        <div className="w-5 h-5 rounded-full bg-white/45 backdrop-blur-xs border border-white/20" />
                        <div className="w-5 h-5 rounded-full bg-white/30 backdrop-blur-xs border border-white/20" />
                      </div>

                      {metric.badge ? (
                        <span className="text-xs sm:text-sm lg:text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 lg:px-2 lg:py-0.5 rounded-full bg-black/25 backdrop-blur-md text-white border border-white/20 shadow-xs leading-none flex items-center gap-1">
                          {metric.badge}
                        </span>
                      ) : (
                        <span className="text-[10px] tracking-widest text-white/50 font-mono">
                          •••• 1234
                        </span>
                      )}
                    </div>

                    <div className="mt-4 sm:mt-6 lg:mt-1 min-w-0">
                      {renderMetricValue(metric.value, `${getResponsiveValueClass(metric.value)} drop-shadow-[0_2px_8px_rgba(0,0,0,0.3)]`)}
                      <div className="mt-2 lg:mt-0.5 text-xs sm:text-sm lg:text-xs font-extrabold text-white/95 uppercase tracking-wider leading-snug break-words line-clamp-2 lg:line-clamp-1" title={metric.label}>
                        {metric.label}
                      </div>
                    </div>
                  </div>
                </div>
              );
            }
          })}
          </MobileMovingCarousel>
        )}

        {!isBasicMode ? (
          <div className="space-y-5 sm:space-y-6 pt-1">
            {/* Main Content Grid: Left Column (Notice Board & Favourites) & Right Column (Action Center) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
              {/* Left Column: Notice Board & Favourite Pages */}
              <div className="flex flex-col gap-5 sm:gap-6">
                {/* Company Notice Board */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-md border border-slate-200 dark:border-slate-700/80 flex flex-col relative">
                {/* Header */}
                <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 rounded-t-2xl bg-brand-50 dark:bg-brand-950/40 border-b border-brand-200/80 dark:border-brand-800/60">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const next = !showPostAlerts;
                        setShowPostAlerts(next);
                        if (next) await loadPostAlerts();
                      }}
                      className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 text-[#0E3646] dark:text-brand-200 hover:bg-brand-100/60 dark:hover:bg-slate-800 flex items-center justify-center shrink-0 border border-brand-200/80 dark:border-brand-800/60 shadow-2xs relative transition active:scale-95 cursor-pointer"
                      title={totalNoticeAndMessageUnread > 0 ? `${totalNoticeAndMessageUnread} new bulletin alerts` : "Post Alerts"}
                      aria-label="Toggle Post Alerts"
                    >
                      <Bell size={16} />
                      {totalNoticeAndMessageUnread > 0 && (
                        <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 bg-[#0E3646] text-white text-[11px] font-bold rounded-full flex items-center justify-center ring-2 ring-white dark:ring-slate-900 shadow-sm pointer-events-none">
                          {totalNoticeAndMessageUnread > 99 ? "99+" : totalNoticeAndMessageUnread}
                        </span>
                      )}
                    </button>
                    <div>
                      <h2 className="text-base font-bold text-[#0E3646] dark:text-white leading-none">
                        Company Notice Board
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Corporate bulletins & communications
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryModalFocusId(null);
                        setShowHistoryModal(true);
                      }}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white bg-[#0E3646] hover:bg-[#173d50] transition shadow-smoky-card active:scale-95 cursor-pointer"
                    >
                      History
                    </button>
                  </div>
                </div>

                {/* Post Alerts & Messages Dropdown if toggled */}
                {showPostAlerts && (
                  <div className="absolute top-16 left-6 z-30 w-84 max-w-[calc(100%-3rem)] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-3.5 animate-in fade-in zoom-in-95 duration-150">
                    <div className="pb-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Bulletin Alerts
                        </span>
                        {totalNoticeAndMessageUnread > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400">
                            {totalNoticeAndMessageUnread} new
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {totalNoticeAndMessageUnread > 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const unreadList = notifications.filter(
                                  (n) =>
                                    Number(n.is_read) !== 1 &&
                                    String(n.link || "").startsWith("/social-feed"),
                                );
                                for (const n of unreadList) {
                                  try {
                                    await client.put(`/workflows/notifications/${n.id}/read`);
                                  } catch {}
                                }
                                setNotifications((prev) =>
                                  prev.map((n) =>
                                    String(n.link || "").startsWith("/social-feed")
                                      ? { ...n, is_read: 1 }
                                      : n,
                                  ),
                                );
                              } catch {}
                            }}
                            className="text-[11px] text-brand-600 hover:text-brand-700 font-medium cursor-pointer"
                          >
                            Mark all read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowPostAlerts(false)}
                          className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                          title="Close"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="max-h-72 overflow-y-auto mt-2 space-y-1.5 divide-y divide-slate-100 dark:divide-slate-800/40">
                      {postAlertsLoading ? (
                        <div className="p-4 text-center text-xs text-slate-500">Loading alerts…</div>
                      ) : unreadNoticeList.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400 italic">
                          All caught up! No new bulletin alerts.
                        </div>
                      ) : (
                        unreadNoticeList.map((item) => (
                          <button
                            key={item.notifId}
                            type="button"
                            onClick={async () => {
                              setShowPostAlerts(false);
                              try {
                                await client.put(`/workflows/notifications/${item.notifId}/read`);
                                setNotifications((prev) =>
                                  prev.map((n) =>
                                    n.id === item.notifId ? { ...n, is_read: 1 } : n,
                                  ),
                                );
                              } catch {}
                              setHistoryModalFocusId(item.postId);
                              setShowHistoryModal(true);
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/40 hover:bg-blue-100/80 dark:hover:bg-blue-900/50 border border-blue-200/80 dark:border-blue-800/40 transition cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5">
                              <img
                                src={item.avatar || "/default-avatar.png"}
                                alt=""
                                className="w-7 h-7 rounded-full object-cover shrink-0 ring-1 ring-slate-200 dark:ring-slate-700"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between">
                                  <div className="text-xs font-semibold truncate text-slate-900 dark:text-slate-100">
                                    {item.userName}
                                  </div>
                                  <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {String(item.snippet || "").replace(/\s+/g, " ").trim().slice(0, 60)}
                                </div>
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* Company Feed Content */}
                <div ref={postRef} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
                  <Suspense fallback={<div className="p-4 text-xs text-slate-400">Loading updates…</div>}>
                    <CompanyFeed compact />
                  </Suspense>
                </div>
              </div>

                {/* Favourite Pages Section */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-md border border-brand-200/90 dark:border-slate-700/80 overflow-hidden flex flex-col">
                  {/* Header */}
                  <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 bg-brand-50 dark:bg-brand-950/40 border-b border-brand-200/80 dark:border-brand-800/60">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 text-[#0E3646] dark:text-brand-200 flex items-center justify-center shrink-0 border border-brand-200/80 dark:border-brand-800/60 shadow-2xs">
                        <Star size={16} className="shrink-0" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-[#0E3646] dark:text-white leading-none">
                          Favourite Pages
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Quick access to your pinned workspaces
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Favourite Pages: 2 Grid Columns under Notice Board */}
                  <div className="p-4 sm:p-6">
                  {displayPages.length > 0 ? (
                    <div className="flex flex-wrap gap-2.5 sm:gap-3">
                      {displayPages.map((page, idx) => (
                        <button
                          key={page.path || idx}
                          type="button"
                          onClick={() => navigate(page.path)}
                          className="w-[104px] h-[104px] sm:w-[110px] sm:h-[110px] p-2.5 sm:p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/70 hover:border-amber-400/60 dark:hover:border-amber-400/50 shadow-smoky-card transition-all duration-200 flex flex-col justify-between text-left group active:scale-95 shrink-0"
                          title={`Open ${page.title}`}
                        >
                          <div className="flex items-start justify-between w-full">
                            <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900/90 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-center text-slate-700 dark:text-slate-300 group-hover:scale-105 group-hover:text-amber-600 transition-all shadow-2xs">
                              {React.cloneElement(getPageWhiteIcon(page.title, page.path), { size: 16, className: "w-4 h-4" })}
                            </div>
                            <Star
                              size={16}
                              className="w-4 h-4 transition-transform group-hover:scale-110 text-[#FBBE23] fill-[#FBBE23]"
                            />
                          </div>
                          <div className="min-w-0 mt-2">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 block truncate">
                              {page.module || "General"}
                            </span>
                            <h3 className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 leading-tight mt-0.5 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                              {page.title}
                            </h3>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                      No favourite pages selected yet. Click the star icon on any page to pin it here.
                    </div>
                  )}
                  </div>
                </div>
              </div>

              {/* Right Column: Action Center & My Assigned Tasks */}
              <div className="flex flex-col gap-5 sm:gap-6">
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-md border border-brand-200/90 dark:border-slate-700/80 overflow-hidden flex flex-col">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-brand-50 dark:bg-brand-950/40 border-b border-brand-200/80 dark:border-brand-800/60">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 text-[#0E3646] dark:text-brand-200 flex items-center justify-center shrink-0 border border-brand-200/80 dark:border-brand-800/60 shadow-2xs">
                      <ClipboardCheck size={16} />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#0E3646] dark:text-white leading-none">
                        Action Center
                      </h2>
                    </div>
                  </div>

                  {/* Tabs: Pending vs Approved vs Sent */}
                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                    <button
                      type="button"
                      onClick={() => {
                        setActionTab("pending");
                        setSelectedCategory("ALL");
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 border cursor-pointer ${
                        actionTab === "pending"
                          ? "bg-[#0E3646] dark:bg-[#F9B514] text-white dark:text-slate-950 border-[#0E3646] dark:border-[#F9B514] shadow-sm"
                          : "bg-white dark:bg-slate-900 text-[#0E3646] dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-[#0E3646]"
                      }`}
                    >
                      <span>Pending</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                          actionTab === "pending"
                            ? "bg-[#173d50] dark:bg-slate-950/15 text-[#F9B514] dark:text-slate-950"
                            : "bg-slate-100 dark:bg-slate-800 text-[#0E3646] dark:text-slate-300"
                        }`}
                      >
                        {filteredPending.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActionTab("approved");
                        setSelectedCategory("ALL");
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 border cursor-pointer ${
                        actionTab === "approved"
                          ? "bg-[#0E3646] dark:bg-[#F9B514] text-white dark:text-slate-950 border-[#0E3646] dark:border-[#F9B514] shadow-sm"
                          : "bg-white dark:bg-slate-900 text-[#0E3646] dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-[#0E3646]"
                      }`}
                    >
                      <span>Approved</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                          actionTab === "approved"
                            ? "bg-[#173d50] dark:bg-slate-950/15 text-[#F9B514] dark:text-slate-950"
                            : "bg-slate-100 dark:bg-slate-800 text-[#0E3646] dark:text-slate-300"
                        }`}
                      >
                        {approvedList.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActionTab("sent");
                        setSelectedCategory("ALL");
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 border cursor-pointer ${
                        actionTab === "sent"
                          ? "bg-[#0E3646] dark:bg-[#F9B514] text-white dark:text-slate-950 border-[#0E3646] dark:border-[#F9B514] shadow-sm"
                          : "bg-white dark:bg-slate-900 text-[#0E3646] dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-[#0E3646]"
                      }`}
                    >
                      <span>Sent</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                          actionTab === "sent"
                            ? "bg-[#173d50] dark:bg-slate-950/15 text-[#F9B514] dark:text-slate-950"
                            : "bg-slate-100 dark:bg-slate-800 text-[#0E3646] dark:text-slate-300"
                        }`}
                      >
                        {sentDocuments.length}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Action Center Body */}
                <div className="p-4 sm:p-6">
                {/* Filter Badges for Pending tab */}
                {actionTab === "pending" && (
                  <div className="flex flex-wrap items-center gap-2 mb-4">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory("ALL")}
                      className={`px-2.5 py-1 rounded-full text-xs transition-all shadow-smoky-card ${
                        selectedCategory === "ALL"
                          ? "bg-[#0E3646] text-white dark:bg-[#F9B514] dark:text-slate-950 font-semibold"
                          : "border border-brand-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0E3646] dark:text-slate-300 hover:bg-brand-50 dark:hover:bg-slate-700 font-medium"
                      }`}
                    >
                      All ({filteredPending.length})
                    </button>
                    {orderedGroups.map((key) => {
                      const count = groupedPending[key]?.length || 0;
                      const label = displayType(key);
                      const isSel = selectedCategory === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setSelectedCategory(key)}
                          className={`px-2.5 py-1 rounded-full text-xs transition-all shadow-smoky-card ${
                            isSel
                              ? "bg-[#0E3646] text-white dark:bg-[#F9B514] dark:text-slate-950 font-semibold"
                              : "border border-brand-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-[#0E3646] dark:text-slate-300 hover:bg-brand-50 dark:hover:bg-slate-700 font-medium"
                          }`}
                        >
                          {label} ({count})
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Items List */}
                <div className="flex-1 min-h-0 space-y-2">
                  {actionTab === "pending" ? (
                    itemsToDisplay.length > 0 ? (
                      <div className="space-y-2">
                        {itemsToDisplay.map((item) => (
                          <div
                            key={item.workflow_instance_id || item.id}
                            onClick={() => handleOpenDocHistory(item, "pending")}
                            className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-brand-200/70 dark:border-slate-700/80 hover:border-[#0E3646]/40 dark:hover:border-brand-500/40 shadow-smoky-card hover:shadow-smoky transition-all flex items-center justify-between gap-3 cursor-pointer group active:scale-[0.99]"
                            title="Click to view document history and user actions"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-full bg-transparent border border-slate-300 dark:border-slate-600 flex items-center justify-center text-xs font-semibold text-[#0E3646] dark:text-brand-200 shrink-0">
                                {item.initiator ? item.initiator.charAt(0).toUpperCase() : "U"}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                                  {docLabel(item)}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  By {item.initiator || "System"} •{" "}
                                  {item.submitted_at
                                    ? new Date(item.submitted_at).toLocaleDateString("en-US", {
                                        month: "short",
                                        day: "numeric",
                                        hour: "numeric",
                                        minute: "2-digit",
                                      })
                                    : "Recently"}{" "}
                                  • {item.workflow_name || item.step_name || "Approval Required"}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => openApprovalModal(item.workflow_instance_id)}
                                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0E3646] hover:bg-[#173d50] rounded-xl transition shadow-smoky-card active:scale-95 cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    item.workflow_instance_id
                                      ? `/administration/workflows/approvals/${item.workflow_instance_id}`
                                      : `/administration/workflows/approvals`
                                  )
                                }
                                className="px-4 py-1.5 text-xs font-medium text-[#0E3646] dark:text-brand-200 bg-transparent border border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition cursor-pointer"
                              >
                                Review
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 text-slate-500 text-xs bg-slate-50/50 dark:bg-slate-800/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                        No pending approvals found. You're all caught up! 🎉
                      </div>
                    )
                  ) : actionTab === "approved" ? (
                    itemsToDisplay.length > 0 ? (
                      <div className="space-y-2">
                        {itemsToDisplay.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            onClick={() => handleOpenDocHistory(item, "approved")}
                            className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-smoky-card hover:shadow-smoky transition-all flex items-center justify-between gap-3 cursor-pointer group active:scale-[0.99]"
                            title="Click to view document history and user actions"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0 shadow-2xs">
                                <CheckCircle size={15} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-emerald-600 transition-colors">
                                  {item.title}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  Approved •{" "}
                                  {item.date
                                    ? new Date(item.date).toLocaleDateString("en-US", {
                                        month: "short",
                                        day: "numeric",
                                        year: "numeric",
                                      })
                                    : "Recently"}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60">
                                Approved
                              </span>
                              <button
                                type="button"
                                onClick={() => handleViewDocDetails(item)}
                                className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition shadow-2xs cursor-pointer"
                              >
                                View
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 text-slate-500 text-xs bg-slate-50/50 dark:bg-slate-800/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                        No approved documents found.
                      </div>
                    )
                  ) : (
                    /* Sent Tab */
                    itemsToDisplay.length > 0 ? (
                      <div className="space-y-2">
                        {itemsToDisplay.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            onClick={() => handleOpenDocHistory(item, "sent")}
                            className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-smoky-card hover:shadow-smoky transition-all flex items-center justify-between gap-3 cursor-pointer group active:scale-[0.99]"
                            title="Click to view document history and user actions"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0 shadow-2xs">
                                {user?.full_name ? user.full_name.charAt(0).toUpperCase() : "U"}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-brand-600 transition-colors">
                                  {item.doc_title || item.title || `${item.document_type || "Document"} #${item.document_id || item.id}`}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  Sent • {item.submitted_at || item.created_at ? new Date(item.submitted_at || item.created_at).toLocaleDateString() : "Recent"}
                                  {" • "}
                                  <span className={item.status === "APPROVED" ? "text-emerald-600 font-semibold" : "text-amber-600 font-semibold"}>
                                    {item.status || "PENDING"}
                                  </span>
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleViewDocDetails(item)}
                                className="px-4 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 rounded-xl transition shadow-smoky-card shrink-0 cursor-pointer"
                              >
                                View
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-12 text-slate-500 text-xs bg-slate-50/50 dark:bg-slate-800/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                        No sent documents found.
                      </div>
                    )
                  )}
                </div>
                </div>
              </div>

              {/* My Assigned Tasks */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-md border border-brand-200/90 dark:border-slate-700/80 overflow-hidden flex flex-col">
                <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 bg-brand-50 dark:bg-brand-950/40 border-b border-brand-200/80 dark:border-brand-800/60">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 text-[#0E3646] dark:text-brand-200 flex items-center justify-center shrink-0 border border-brand-200/80 dark:border-brand-800/60 shadow-2xs">
                      <ListTodo size={16} />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#0E3646] dark:text-white leading-none">
                        My Assigned Tasks
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Tasks &amp; checklists dispatched to you
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center">
                    <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold bg-white dark:bg-slate-900 text-[#0E3646] dark:text-brand-200 border border-brand-200/80 dark:border-brand-800/60">
                      {myFmTasks.length}
                    </span>
                  </div>
                </div>

                <div className="p-4 sm:p-6">
                {myFmTasksLoading ? (
                  <div className="text-center py-8 text-slate-500 text-xs">Loading your assigned tasks…</div>
                ) : myFmTasks.length === 0 ? (
                  <div className="text-center py-8 text-slate-500 text-xs bg-slate-50/50 dark:bg-slate-800/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                    No active tasks assigned to you right now.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {myFmTasks.map((task) => {
                      let checks = [];
                      try {
                        checks = typeof task.checklist_data === "string"
                          ? JSON.parse(task.checklist_data)
                          : Array.isArray(task.checklist_data)
                          ? task.checklist_data
                          : [];
                      } catch {
                        checks = [];
                      }
                      const doneChecks = checks.filter((c) => Boolean(c?.completed || c?.checked)).length;
                      const dueDate = task.end_date || task.start_date || task.due_date;
                      const isPm = task._source === "pm";
                      const badgeCode = task.task_no || task.task_code || (isPm ? `PM-${task.id}` : null);
                      const targetPath = task._execPath || "/facilities/tasks/execution";
                      return (
                        <div
                          key={`${task._source || "fm"}-${task.id}`}
                          onClick={() => navigate(targetPath)}
                          className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-brand-200/70 dark:border-slate-700/80 hover:border-[#0E3646]/40 dark:hover:border-brand-500/40 shadow-smoky-card hover:shadow-smoky transition-all flex items-center justify-between gap-3 cursor-pointer group active:scale-[0.99]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              {badgeCode && (
                                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-transparent text-[#0E3646] dark:text-brand-200 border border-slate-300 dark:border-slate-600 shrink-0">
                                  {badgeCode}
                                </span>
                              )}
                              <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                                {task.task_title || task.title || task.task_name || "Assigned Task"}
                              </p>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-1">
                              {isPm
                                ? task.project_name || "Project Task"
                                : task.property_name || "General Facility"}
                              {isPm && task.wbs_code ? ` • WBS ${task.wbs_code}` : ""}
                              {!isPm && task.service_category ? ` • ${String(task.service_category).replace(/_/g, " ")}` : ""}
                              {checks.length > 0 ? ` • ${doneChecks}/${checks.length} checklist items` : ""}
                              {dueDate ? ` • Due ${String(dueDate).slice(0, 10)}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                String(task.priority || "").toUpperCase() === "CRITICAL" || String(task.priority || "").toUpperCase() === "HIGH"
                                  ? "bg-transparent text-[#0E3646] border-[#0E3646]/35 dark:text-[#F9B514] dark:border-[#F9B514]/50"
                                  : "bg-transparent text-[#0E3646]/80 border-slate-300 dark:text-brand-200 dark:border-slate-600"
                              }`}
                            >
                              {task.priority || "MEDIUM"}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(targetPath);
                              }}
                              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0E3646] hover:bg-[#173d50] rounded-xl transition shadow-smoky-card active:scale-95 cursor-pointer"
                            >
                              Execute
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                </div>
              </div>
              </div>
            </div>
          </div>
        ) : (
          /* Basic Mode: Project-Centric Dashboards for Active Working Project */
          <Suspense fallback={<div className="p-6 text-xs text-slate-400">Loading dashboard…</div>}>
            <HomeProjectBasicDashboard
              user={user}
              selectedScope={selectedScope}
              onScopeChange={setSelectedScope}
              hideScopeSelector={true}
            />
          </Suspense>
        )}
      </div>
      {showApprovalModal && (
        <Suspense fallback={null}>
          <SwalModal open={showApprovalModal} onClose={closeApprovalModal} width="32rem">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full shadow-2xl overflow-hidden transition-all flex flex-col max-h-[calc(100vh-4rem)]">
            <div className="shrink-0 px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-900/30 text-brand-900 dark:text-brand-400 flex items-center justify-center font-bold flex-shrink-0 border border-brand-200/50 dark:border-brand-800/50">
                  <CheckCircle size={20} className="text-brand-600 dark:text-brand-400" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white leading-tight">Approval</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Review and take action on this workflow request</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeApprovalModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 text-slate-800 dark:text-slate-100">
              {modalLoading ? (
                <div className="text-xs text-slate-500 py-4 text-center">Loading approval details...</div>
              ) : modalData ? (
                <>
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 space-y-2.5 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">Document:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {modalData.doc_title || (
                          modalData.doc_ref
                            ? `${displayType(modalData.document_type)} — ${modalData.doc_ref}`
                            : `${displayType(modalData.document_type)} #${modalData.document_id}`
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">Current Step:</span>
                      <span className="font-semibold text-brand-600 dark:text-brand-400">
                        {modalData.step_name}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                      <span className="text-slate-500 dark:text-slate-400">Amount:</span>
                      <span className="font-medium text-sm text-slate-900 dark:text-white">
                        {modalData.amount != null
                          ? Number(modalData.amount).toLocaleString("en-US", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })
                          : "0.00"}
                      </span>
                    </div>
                  </div>

                  {(() => {
                    const previousCommentLog = (modalData.logs || [])
                      .slice()
                      .reverse()
                      .find(log => log.comments && log.comments.trim() !== "" && log.comments !== "Workflow started");
                    return previousCommentLog ? (
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Previous Comment (from {previousCommentLog.actor_name || "Unknown"})
                        </label>
                        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 rounded-xl border border-amber-200 dark:border-amber-800/60 text-xs leading-relaxed">
                          "{previousCommentLog.comments}"
                        </div>
                      </div>
                    ) : null;
                  })()}

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Comments / Remarks
                    </label>
                    <textarea
                      className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-brand-500 h-24"
                      placeholder="Enter comments or reason for your decision..."
                      value={modalComment}
                      onChange={(e) => setModalComment(e.target.value)}
                    />
                  </div>
                  {!modalData.is_last_step &&
                    Array.isArray(modalData.next_step_approvers) && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Forward To Approver
                        </label>
                        <select
                          className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-brand-500"
                          value={modalNextUser || ""}
                          onChange={(e) =>
                            setModalNextUser(Number(e.target.value))
                          }
                        >
                          <option value="">Select user...</option>
                          {modalData.next_step_approvers.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.username}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                </>
              ) : (
                <div className="text-xs text-rose-600 p-3 bg-rose-50 rounded-xl border border-rose-200">
                  Failed to load approval details.
                </div>
              )}
            </div>
            <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2 bg-slate-50 dark:bg-slate-800/50 shrink-0">
              <button
                type="button"
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-smoky-card"
                onClick={closeApprovalModal}
              >
                Cancel
              </button>
              <button
                type="button"
                className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-smoky-card transition-colors disabled:opacity-50"
                onClick={() => handleModalAction("APPROVE")}
                disabled={modalProcessing}
              >
                {modalData && modalData.is_last_step
                  ? "Final Approve"
                  : "Forward"}
              </button>
              <button
                type="button"
                className="px-4 py-2 text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white rounded-xl shadow-smoky-card transition-colors disabled:opacity-50"
                onClick={() => handleModalAction("RETURN")}
                disabled={modalProcessing}
              >
                Return
              </button>
              <button
                type="button"
                className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-xl shadow-smoky-card transition-colors disabled:opacity-50"
                onClick={() => handleModalAction("REJECT")}
                disabled={modalProcessing}
              >
                Reject
              </button>
            </div>
          </div>
          </SwalModal>
        </Suspense>
      )}

      {/* Document History & Audit Modal */}
      {docHistoryModalOpen && selectedDocItem && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={() => setDocHistoryModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl max-h-[85vh] shadow-smoky-lg flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-brand-50 dark:bg-brand-950/70 border border-brand-200 dark:border-brand-800 flex items-center justify-center text-brand-600 shadow-2xs">
                  <History size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-1">
                    {docLabel(selectedDocItem) || selectedDocItem.title || "Document History"}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Document History &amp; User Action Trail
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDocHistoryModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* Document Overview Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-800 shadow-smoky-card space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="text-xs font-semibold text-slate-500">
                    Document Type:{" "}
                    <span className="font-bold text-slate-800 dark:text-slate-200 uppercase">
                      {selectedDocItem.document_type || selectedDocItem.type || "Document"}
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      (selectedDocItem.status === "APPROVED" || selectedDocItem._tabType === "approved")
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                    }`}
                  >
                    {selectedDocItem.status || (selectedDocItem._tabType === "approved" ? "APPROVED" : "PENDING")}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                  <div>
                    <span className="text-slate-400 block mb-0.5">Initiator / Created By</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <User size={13} className="text-slate-400" />
                      {selectedDocItem.initiator || user?.full_name || "System"}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block mb-0.5">Submitted / Logged Date</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Calendar size={13} className="text-slate-400" />
                      {selectedDocItem.submitted_at || selectedDocItem.date || selectedDocItem.created_at
                        ? new Date(selectedDocItem.submitted_at || selectedDocItem.date || selectedDocItem.created_at).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })
                        : "Recent"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Trail & User History */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Clock size={14} className="text-brand-600" /> Users Involved &amp; Actions Taken
                </h4>

                {docHistoryLoading ? (
                  <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
                    <span>Loading document action history...</span>
                  </div>
                ) : docWorkflowData?.logs && docWorkflowData.logs.length > 0 ? (
                  <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                    {docWorkflowData.logs.map((log, idx) => (
                      <div key={idx} className="relative group">
                        {/* Dot on timeline */}
                        <div className="absolute -left-6 top-1 w-2.5 h-2.5 rounded-full bg-brand-600 border-2 border-white dark:border-slate-900 shadow-xs" />
                        <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-smoky-card space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                              <User size={13} className="text-brand-600" />
                              {log.actor_name || "Reviewer"}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {log.created_at ? new Date(log.created_at).toLocaleString() : ""}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                              Action: {log.action || "REVIEW"}
                            </span>
                          </div>
                          {log.comments && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl border border-slate-100 dark:border-slate-800 italic">
                              &ldquo;{log.comments}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  /* Synthesized Audit History when workflow logs are empty or direct transaction */
                  <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
                    <div className="relative">
                      <div className="absolute -left-6 top-1 w-2.5 h-2.5 rounded-full bg-brand-600 border-2 border-white dark:border-slate-900 shadow-xs" />
                      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-smoky-card space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {selectedDocItem.initiator || user?.full_name || "Originator"}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {selectedDocItem.submitted_at || selectedDocItem.date
                              ? new Date(selectedDocItem.submitted_at || selectedDocItem.date).toLocaleDateString()
                              : "Logged"}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          Created and submitted document for review and verification.
                        </p>
                      </div>
                    </div>

                    <div className="relative">
                      <div
                        className={`absolute -left-6 top-1 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-slate-900 shadow-xs ${
                          (selectedDocItem.status === "APPROVED" || selectedDocItem._tabType === "approved")
                            ? "bg-emerald-600"
                            : "bg-amber-500"
                        }`}
                      />
                      <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-smoky-card space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {(selectedDocItem.status === "APPROVED" || selectedDocItem._tabType === "approved")
                              ? "Document Approval"
                              : "Pending Review"}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase ${
                              (selectedDocItem.status === "APPROVED" || selectedDocItem._tabType === "approved")
                                ? "text-emerald-600"
                                : "text-amber-600"
                            }`}
                          >
                            {(selectedDocItem.status === "APPROVED" || selectedDocItem._tabType === "approved")
                              ? "Completed"
                              : "Awaiting Action"}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {(selectedDocItem.status === "APPROVED" || selectedDocItem._tabType === "approved")
                            ? "The document has completed all workflow requirements and has been formally approved."
                            : "Document is currently circulating among designated department approvers."}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/40">
              <button
                type="button"
                onClick={() => setDocHistoryModalOpen(false)}
                className="btn btn-secondary text-xs px-4 py-2 rounded-xl shadow-smoky-card font-semibold"
              >
                Close
              </button>

              {/* View Details Button */}
              <button
                type="button"
                onClick={() => handleViewDocDetails(selectedDocItem)}
                className="btn btn-primary text-xs px-4 py-2 rounded-xl font-semibold inline-flex items-center gap-1.5 shadow-smoky-card"
              >
                <Eye size={14} />
                <span>View Details</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post History Modal */}
      {showHistoryModal && (
        <Suspense fallback={null}>
          <SocialFeedPage
            isModal={true}
            focusPostId={historyModalFocusId}
            onClose={() => {
              setShowHistoryModal(false);
              setHistoryModalFocusId(null);
            }}
          />
        </Suspense>
      )}

      {/* chat v2 floating widget is mounted globally in AppShell */}
    </div>
  );
}
