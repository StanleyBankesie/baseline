import React, { useState, useRef, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import ExcelJS from "exceljs";
import * as XLSX from "xlsx";
import { api } from "api/client";
import { Button, SegmentedControl, Badge } from "@/components/ui";
import {
  ArrowLeft,
  BookOpen,
  FolderTree,
  Plus,
  Layers,
  ChevronDown,
  Upload,
  FileSpreadsheet,
  Download,
  X,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FolderPlus,
  Wallet,
} from "lucide-react";
import AccountsPage from "./AccountsPage";
import AccountGroupsPage from "./AccountGroupsPage";
import PettyCashSetupSection from "./PettyCashSetupSection";

/**
 * Enhanced Finance Setup Page: Chart of Accounts & Account Groups
 * Features Apple-inspired UI, Bulk Operations dropdown, client-side template download
 * with Excel dropdown validations, interactive preview modal, and manual creation buttons.
 */
export default function FinanceSetupPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "accounts";
  const actionParam = searchParams.get("action");

  const [showBulkOps, setShowBulkOps] = useState(false);
  const [accountsCount, setAccountsCount] = useState(0);
  const [groupsCount, setGroupsCount] = useState(0);

  const [triggerCreateAccount, setTriggerCreateAccount] = useState(0);
  const [triggerCreateGroup, setTriggerCreateGroup] = useState(0);

  // File upload & preview modal state
  const fileInputRef = useRef(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewRows, setPreviewRows] = useState([]);
  const [uploading, setUploading] = useState(false);

  // Handle URL action trigger (e.g. ?action=create)
  useEffect(() => {
    if (actionParam === "create") {
      if (activeTab === "groups") {
        setTriggerCreateGroup((prev) => prev + 1);
      } else {
        setTriggerCreateAccount((prev) => prev + 1);
      }
      // Remove action param to avoid re-triggering
      const newParams = new URLSearchParams(searchParams);
      newParams.delete("action");
      setSearchParams(newParams, { replace: true });
    }
  }, [actionParam, activeTab, searchParams, setSearchParams]);

  const handleTabChange = (tab) => {
    setSearchParams({ tab });
  };

  const handleManualCreateAccount = () => {
    if (activeTab !== "accounts") {
      setSearchParams({ tab: "accounts" });
    }
    setTriggerCreateAccount((prev) => prev + 1);
  };

  const handleManualCreateGroup = () => {
    if (activeTab !== "groups") {
      setSearchParams({ tab: "groups" });
    }
    setTriggerCreateGroup((prev) => prev + 1);
  };

  /**
   * Generates dynamic Excel template with ExcelJS.
   * Pre-fills Nature / Class, Group Name, and Sub-Group Name directly from database
   * (`fin_account_groups`) with zero hardcoded group/sub-group definitions.
   */
  const handleTemplateDownload = async () => {
    try {
      toast.info("Generating Excel template from Chart of Accounts database...");
      let groups = [];
      let accounts = [];
      let currencies = [];
      let baseCurrency = "GHS";

      try {
        const [grpRes, accRes, curRes] = await Promise.all([
          api.get("/finance/account-groups", { params: { active: "1" } }).catch(() => ({ data: { items: [] } })),
          api.get("/finance/accounts", { params: { active: "1" } }).catch(() => ({ data: { items: [] } })),
          api.get("/finance/currencies").catch(() => ({ data: { items: [] } })),
        ]);
        groups = Array.isArray(grpRes?.data?.items) ? grpRes.data.items : [];
        accounts = Array.isArray(accRes?.data?.items) ? accRes.data.items : [];
        const curItems = Array.isArray(curRes?.data?.items) ? curRes.data.items : [];
        const baseObj = curItems.find((c) => Number(c.is_base) === 1 || c.is_base === true);
        if (baseObj?.code) baseCurrency = String(baseObj.code).trim();
        currencies = curItems
          .map((c) => String(c.code || "").trim())
          .filter(Boolean);
      } catch {
        // Ignore network fallback
      }

      if (!currencies.length) {
        currencies = [baseCurrency];
      }

      const formatNature = (nat) => {
        const n = String(nat || "").trim().toUpperCase();
        if (!n) return "";
        return n.charAt(0) + n.slice(1).toLowerCase();
      };

      const natureOrder = { ASSET: 1, LIABILITY: 2, EQUITY: 3, INCOME: 4, EXPENSE: 5 };
      const groupById = new Map(groups.map((g) => [Number(g.id), g]));

      // Derive Nature / Class list dynamically from DB (fallback to standard 5 if empty)
      const dbNatures = Array.from(
        new Set(
          groups
            .map((g) => String(g.nature || "").trim().toUpperCase())
            .filter(Boolean),
        ),
      ).sort((a, b) => (natureOrder[a] || 99) - (natureOrder[b] || 99));
      const classes = (dbNatures.length ? dbNatures : ["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"]).map(formatNature);
      const postableOpts = ["Yes", "No"];
      const balanceTypes = ["DEBIT", "CREDIT"];

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "ERP Finance System";
      workbook.lastModifiedBy = "ERP Finance System";
      workbook.created = new Date();

      // Single Accounts Sheet
      const acctSheet = workbook.addWorksheet("Accounts");
      acctSheet.columns = [
        { header: "Nature / Class*", key: "NatureClass", width: 20 },
        { header: "Group Name*", key: "GroupName", width: 28 },
        { header: "Sub-Group Name*", key: "SubGroupName", width: 32 },
        { header: "Account Name*", key: "AccountName", width: 34 },
        { header: "Account Code", key: "AccountCode", width: 16 },
        { header: "Currency*", key: "Currency", width: 14 },
        { header: "Postable*", key: "Postable", width: 14 },
        { header: "Balance Type", key: "BalanceType", width: 15 },
        { header: "Description", key: "Description", width: 32 },
      ];

      // Style header
      const acctHeader = acctSheet.getRow(1);
      acctHeader.font = { name: "Calibri", bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
      acctHeader.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0F766E" },
      };
      acctHeader.alignment = { vertical: "middle", horizontal: "center" };
      acctHeader.height = 26;

      // Filter core GL accounts from DB (exclude individual customer/supplier sub-ledger accounts)
      const isCoreGlAccount = (acc) => {
        const sgName = String(acc.sub_group_name || "").trim().toUpperCase();
        if (sgName === "DEBTORS" || sgName === "CREDITORS") return false;
        return /^[0-9]{4}$/.test(String(acc.code || "").trim());
      };

      const coreAccountsBySubGroup = new Map();
      accounts.filter(isCoreGlAccount).forEach((acc) => {
        const key = Number(acc.sub_group_id || 0);
        if (!coreAccountsBySubGroup.has(key)) coreAccountsBySubGroup.set(key, []);
        coreAccountsBySubGroup.get(key).push(acc);
      });

      // Build template rows dynamically from DB fin_account_groups & fin_accounts
      const activeSubGroups = groups
        .filter((g) => g.group_type === "SUB_GROUP")
        .sort((a, b) => {
          const na = natureOrder[String(a.nature || "").toUpperCase()] || 99;
          const nb = natureOrder[String(b.nature || "").toUpperCase()] || 99;
          if (na !== nb) return na - nb;
          const pa = groupById.get(Number(a.parent_id));
          const pb = groupById.get(Number(b.parent_id));
          const pCmp = String(pa?.code || "").localeCompare(String(pb?.code || ""));
          if (pCmp !== 0) return pCmp;
          return String(a.code || "").localeCompare(String(b.code || ""));
        });

      const templateRows = [];
      activeSubGroups.forEach((sg) => {
        const parentGrp = groupById.get(Number(sg.parent_id));
        const nat = String(sg.nature || parentGrp?.nature || "").toUpperCase();
        const sgAccounts = (coreAccountsBySubGroup.get(Number(sg.id)) || []).sort((a, b) =>
          String(a.code || "").localeCompare(String(b.code || "")),
        );

        if (sgAccounts.length > 0) {
          sgAccounts.forEach((acc) => {
            templateRows.push({
              NatureClass: formatNature(nat),
              GroupName: parentGrp?.name || sg.parent_name || acc.group_name || "",
              SubGroupName: sg.name || "",
              AccountName: acc.name || "",
              AccountCode: acc.code || "",
              Currency: acc.currency_code || baseCurrency,
              Postable: Number(acc.is_postable) === 0 ? "No" : "Yes",
              BalanceType: acc.balance_type || (nat === "ASSET" || nat === "EXPENSE" ? "DEBIT" : "CREDIT"),
              Description: "",
            });
          });
        } else {
          // Include a ready-to-fill row for sub-groups without core GL accounts
          templateRows.push({
            NatureClass: formatNature(nat),
            GroupName: parentGrp?.name || sg.parent_name || "",
            SubGroupName: sg.name || "",
            AccountName: "",
            AccountCode: "",
            Currency: baseCurrency,
            Postable: "Yes",
            BalanceType: nat === "ASSET" || nat === "EXPENSE" ? "DEBIT" : "CREDIT",
            Description: "",
          });
        }
      });

      // If no sub-groups exist yet, fall back to Main Groups from DB
      if (!templateRows.length) {
        groups
          .filter((g) => g.group_type === "GROUP")
          .forEach((g) => {
            const nat = String(g.nature || "").toUpperCase();
            templateRows.push({
              NatureClass: formatNature(nat),
              GroupName: g.name || "",
              SubGroupName: "",
              AccountName: "",
              AccountCode: "",
              Currency: baseCurrency,
              Postable: "Yes",
              BalanceType: nat === "ASSET" || nat === "EXPENSE" ? "DEBIT" : "CREDIT",
              Description: "",
            });
          });
      }

      templateRows.forEach((rowObj) => {
        const r = acctSheet.addRow(rowObj);
        r.height = 20;
      });

      // Inline data validations (no LookupData sheet required)
      const currencyListStr = currencies.slice(0, 20).join(",");
      const maxValidationRow = Math.max(templateRows.length + 500, 1000);
      for (let r = 2; r <= maxValidationRow; r++) {
        // Nature / Class dropdown
        acctSheet.getCell(`A${r}`).dataValidation = {
          type: "list",
          allowBlank: false,
          formulae: [`"${classes.join(",")}"`],
          showErrorMessage: true,
          errorTitle: "Invalid Account Class",
          error: "Please select Asset, Liability, Equity, Income, or Expense.",
        };

        // Currency dropdown
        if (currencyListStr.length > 0 && currencyListStr.length <= 240) {
          acctSheet.getCell(`F${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`"${currencyListStr}"`],
            showErrorMessage: false,
          };
        }

        // Postable dropdown
        acctSheet.getCell(`G${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`"${postableOpts.join(",")}"`],
          showErrorMessage: true,
          errorTitle: "Invalid Option",
          error: "Please select Yes or No.",
        };

        // Balance Type dropdown
        acctSheet.getCell(`H${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`"${balanceTypes.join(",")}"`],
          showErrorMessage: true,
          errorTitle: "Invalid Balance Type",
          error: "Please select DEBIT or CREDIT.",
        };
      }

      // Generate file buffer and trigger download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "chart_of_accounts_template.xlsx";
      anchor.click();
      window.URL.revokeObjectURL(url);
      toast.success(`Excel template downloaded with ${templateRows.length} database sub-group row(s)!`);
    } catch (err) {
      console.error("Template generation error:", err);
      toast.error("Failed to generate Excel template: " + (err.message || "Unknown error"));
    }
  };

  /**
   * Export all existing accounts & groups to Excel
   */
  const handleExportExcel = async () => {
    try {
      toast.info("Exporting Chart of Accounts to Excel...");
      const [accRes, grpRes] = await Promise.all([
        api.get("/finance/accounts"),
        api.get("/finance/account-groups"),
      ]);

      const accs = accRes.data?.items || [];
      const grps = grpRes.data?.items || [];

      const workbook = new ExcelJS.Workbook();
      const acctSheet = workbook.addWorksheet("Chart of Accounts");
      acctSheet.columns = [
        { header: "Nature / Class", key: "nature", width: 16 },
        { header: "Group Name", key: "group_name", width: 26 },
        { header: "Sub-Group Name", key: "sub_group_name", width: 28 },
        { header: "Account Name", key: "name", width: 32 },
        { header: "Account Code", key: "code", width: 16 },
        { header: "Currency", key: "currency_code", width: 12 },
        { header: "Postable", key: "is_postable", width: 12 },
        { header: "Balance Type", key: "balance_type", width: 14 },
        { header: "Active", key: "is_active", width: 12 },
      ];

      const header = acctSheet.getRow(1);
      header.font = { bold: true, color: { argb: "FFFFFFFF" } };
      header.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0F766E" },
      };
      header.height = 24;

      accs.forEach((a) => {
        acctSheet.addRow({
          nature: a.nature || "",
          group_name: a.group_name || a.group_code || "",
          sub_group_name: a.sub_group_name || a.sub_group_code || "",
          name: a.name,
          code: a.code,
          currency_code: a.currency_code || "GHS",
          is_postable: Number(a.is_postable) === 1 ? "Yes" : "No",
          balance_type: a.balance_type || "",
          is_active: Number(a.is_active) === 1 ? "Active" : "Inactive",
        });
      });

      const grpSheet = workbook.addWorksheet("Account Groups Hierarchy");
      grpSheet.columns = [
        { header: "Code", key: "code", width: 22 },
        { header: "Name", key: "name", width: 30 },
        { header: "Level", key: "group_type", width: 16 },
        { header: "Nature", key: "nature", width: 16 },
        { header: "Parent Group", key: "parent_name", width: 26 },
        { header: "Active", key: "is_active", width: 12 },
      ];
      const grpHeader = grpSheet.getRow(1);
      grpHeader.font = { bold: true, color: { argb: "FFFFFFFF" } };
      grpHeader.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0F766E" },
      };
      grpHeader.height = 24;

      grps.forEach((g) => {
        grpSheet.addRow({
          code: g.code,
          name: g.name,
          group_type: g.group_type || "GROUP",
          nature: g.nature || "",
          parent_name: g.parent_name || "",
          is_active: Number(g.is_active) === 1 ? "Active" : "Inactive",
        });
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `chart_of_accounts_export_${new Date().toISOString().slice(0, 10)}.xlsx`;
      anchor.click();
      window.URL.revokeObjectURL(url);
      toast.success(`Exported ${accs.length} accounts to Excel!`);
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Failed to export Chart of Accounts");
    }
  };

  /**
   * Handle file selection for bulk upload, parse with XLSX, and open preview modal
   */
  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const wb = XLSX.read(data, { type: "array" });

        const targetSheetName = wb.SheetNames.includes("Accounts") ? "Accounts" : wb.SheetNames[0];
        const ws = wb.Sheets[targetSheetName];
        const rawJson = XLSX.utils.sheet_to_json(ws, { defval: "" });

        if (!rawJson.length) {
          toast.error("The selected file is empty");
          return;
        }

        // Fetch existing groups for validation
        let existingGroups = [];
        try {
          const gRes = await api.get("/finance/account-groups");
          existingGroups = gRes.data?.items || [];
        } catch {}

        const parsed = rawJson.map((row, idx) => {
          const getVal = (aliases) => {
            for (const a of aliases) {
              const cleanA = a.replace(/[*_\s/-]/g, "").toUpperCase();
              for (const [k, v] of Object.entries(row)) {
                const cleanK = k.replace(/[*_\s/-]/g, "").toUpperCase();
                if (cleanK === cleanA && v !== undefined && String(v).trim() !== "") {
                  return String(v).trim();
                }
              }
            }
            return "";
          };

          const rawClass = getVal([
            "NatureClass",
            "Nature / Class",
            "GroupLevel1",
            "AccountGroupLevel1",
            "AccountClass",
            "Class",
            "Nature",
          ]);
          const groupName = getVal([
            "AccountGroupName",
            "GroupName",
            "Group",
            "AccountGroup",
          ]);
          const subGroupName = getVal([
            "SubGroupName",
            "SubGroup",
            "Sub-GroupName",
            "Sub-Group",
          ]);
          const code = getVal([
            "AccountNumber",
            "AccountCode",
            "Code",
            "Number",
          ]);
          const name = getVal([
            "AccountName",
            "Name",
            "Account",
          ]);
          const currency = getVal(["Currency", "CurrencyCode"]) || "Base";
          const isPostable = getVal(["IsPostable", "Postable", "Status"]) || "Yes";
          const balanceType = getVal(["BalanceType", "Balance"]);
          const description = getVal(["Description", "Notes", "Remarks"]);

          // Validation
          const errors = [];
          const validClasses = ["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE", "REVENUE"];
          const normalizedClass = rawClass.toUpperCase();

          if (!name) {
            errors.push("Account Name is required");
          }
          if (!rawClass) {
            errors.push("Account Class (GroupLevel1) is required");
          } else if (!validClasses.some((vc) => normalizedClass.includes(vc))) {
            errors.push(`Invalid class "${rawClass}". Must be Asset, Liability, Equity, Income, or Expense.`);
          }

          const existingGrp = existingGroups.find(
            (g) =>
              String(g.name || "").trim().toUpperCase() === groupName.toUpperCase() ||
              String(g.code || "").trim().toUpperCase() === groupName.toUpperCase()
          );
          const existingSubGrp = subGroupName
            ? existingGroups.find(
                (g) =>
                  String(g.name || "").trim().toUpperCase() === subGroupName.toUpperCase() ||
                  String(g.code || "").trim().toUpperCase() === subGroupName.toUpperCase()
              )
            : null;

          return {
            rowNum: idx + 2,
            rawClass: rawClass || "Asset",
            normalizedClass: normalizedClass.includes("REV") ? "INCOME" : normalizedClass,
            groupName: groupName || "General",
            groupExists: !!existingGrp,
            subGroupName: subGroupName || "",
            subGroupExists: !subGroupName || !!existingSubGrp,
            code,
            name,
            currency,
            isPostable,
            balanceType,
            description,
            isValid: errors.length === 0,
            errors,
          };
        });

        setPreviewRows(parsed);
        setPreviewOpen(true);
      } catch (err) {
        console.error("File parse error:", err);
        toast.error("Failed to parse Excel file: " + (err.message || "Invalid format"));
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    };

    reader.readAsArrayBuffer(file);
  };

  /**
   * Confirm import: creates missing groups and accounts via API
   */
  const handleConfirmImport = async () => {
    const validRows = previewRows.filter((r) => r.isValid);
    if (!validRows.length) {
      toast.error("No valid rows to import");
      return;
    }

    setUploading(true);
    try {
      // 1. Fetch current groups
      const grpRes = await api.get("/finance/account-groups");
      const currentGroups = grpRes.data?.items || [];
      const groupMap = new Map();
      const classByNature = new Map();
      currentGroups.forEach((g) => {
        groupMap.set(String(g.name).trim().toUpperCase(), g);
        if (g.code) groupMap.set(String(g.code).trim().toUpperCase(), g);
        if (g.group_type === "CLASS") classByNature.set(String(g.nature).toUpperCase(), g);
      });

      // 2. Create missing main groups & sub-groups
      let groupsCreated = 0;
      const natureMap = { ASSET: "AST", LIABILITY: "LIA", EQUITY: "EQU", INCOME: "INC", EXPENSE: "EXP" };
      for (const r of validRows) {
        const nat = r.normalizedClass in natureMap ? r.normalizedClass : "ASSET";
        const gKey = r.groupName.toUpperCase();
        if (!groupMap.has(gKey)) {
          try {
            const classGrp = classByNature.get(nat);
            const res = await api.post("/finance/account-groups", {
              name: r.groupName,
              nature: nat,
              parentId: classGrp?.id || null,
              isActive: 1,
            });
            const newGroup = { id: res.data?.id, name: r.groupName, nature: nat, group_type: "GROUP" };
            groupMap.set(gKey, newGroup);
            groupsCreated++;
          } catch (gErr) {
            console.warn(`Could not create group "${r.groupName}":`, gErr);
          }
        }
        if (r.subGroupName) {
          const sgKey = r.subGroupName.toUpperCase();
          if (!groupMap.has(sgKey)) {
            try {
              const parentGrp = groupMap.get(gKey);
              const res = await api.post("/finance/account-groups", {
                name: r.subGroupName,
                nature: nat,
                parentId: parentGrp?.id || null,
                isActive: 1,
              });
              const newSubGroup = { id: res.data?.id, name: r.subGroupName, nature: nat, group_type: "SUB_GROUP" };
              groupMap.set(sgKey, newSubGroup);
              groupsCreated++;
            } catch (sgErr) {
              console.warn(`Could not create sub-group "${r.subGroupName}":`, sgErr);
            }
          }
        }
      }

      // 3. Create accounts
      let accountsCreated = 0;
      let accountErrors = 0;

      for (const r of validRows) {
        const gKey = r.groupName.toUpperCase();
        const grp = groupMap.get(gKey) || currentGroups[0];
        const subGrp = r.subGroupName ? groupMap.get(r.subGroupName.toUpperCase()) : null;
        if (!grp || !grp.id) continue;

        try {
          await api.post("/finance/accounts", {
            groupId: Number(grp.id),
            subGroupId: subGrp?.id ? Number(subGrp.id) : null,
            code: r.code ? r.code.trim() : null,
            name: r.name.trim(),
            isPostable: r.isPostable.toLowerCase().startsWith("n") ? 0 : 1,
            isActive: 1,
          });
          accountsCreated++;
        } catch (aErr) {
          accountErrors++;
          console.warn(`Failed to create account "${r.name}":`, aErr);
        }
      }

      toast.success(
        `Import complete! ${accountsCreated} account(s) created, ${groupsCreated} group(s) created.${
          accountErrors > 0 ? ` (${accountErrors} skipped due to duplicates)` : ""
        }`
      );
      setPreviewOpen(false);
      // Trigger refresh
      setSearchParams({ tab: activeTab });
    } catch (err) {
      console.error("Import error:", err);
      toast.error("Import failed: " + (err?.response?.data?.message || err.message));
    } finally {
      setUploading(false);
    }
  };

  const validCount = previewRows.filter((r) => r.isValid).length;
  const errorCount = previewRows.filter((r) => !r.isValid).length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto p-4 sm:p-6 animate-in fade-in duration-200">
      {/* Hidden file input for bulk upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        className="hidden"
        accept=".xlsx,.xls,.csv"
      />

      {/* Unified Single Section: Header + Actions + Tabs + Content */}
      <div className="card overflow-visible relative z-20">
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div className="flex items-center gap-4">
              <Link
                to="/finance?section=Accounting%20Setup"
                className="btn btn-secondary inline-flex items-center gap-1.5"
              >
                <ArrowLeft size={16} /> Back
              </Link>
              <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <BookOpen size={24} className="text-brand-900 dark:text-brand-400 shrink-0" />
                  Chart of Accounts &amp; Groups
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Maintain financial ledger accounts, classification hierarchy, parent structures, and bulk import or export data.
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-start lg:justify-end">
              {activeTab === "petty-cash" && (
                <Link
                  to="/finance/petty-cash"
                  className="btn btn-secondary inline-flex items-center gap-1.5 text-xs font-semibold"
                >
                  <Wallet size={15} /> Open Petty Cash Book
                </Link>
              )}

              {/* Bulk Operations Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowBulkOps((prev) => !prev)}
                  className="btn btn-secondary inline-flex items-center gap-1.5 text-xs font-semibold"
                >
                  <Layers className="w-4 h-4 text-brand-900 dark:text-brand-400" />
                  <span>Bulk Operations</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      showBulkOps ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {showBulkOps && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setShowBulkOps(false)}
                    />
                    <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 z-50 p-5 animate-in fade-in zoom-in-95 duration-150">
                      <div className="flex items-start justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 flex items-center justify-center font-bold text-lg shadow-apple-xs">
                            <Layers className="w-5 h-5" />
                          </div>
                          <div>
                            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                              Bulk Operations
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Import, export, or download template
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowBulkOps(false)}
                          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          aria-label="Close"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="mt-4 space-y-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShowBulkOps(false);
                            fileInputRef.current?.click();
                          }}
                          className="w-full flex items-center gap-3 p-3 text-left rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-teal-500/50 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-all group active:scale-[0.99] cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                            <Upload className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 group-hover:text-teal-700 dark:group-hover:text-teal-300">
                              Upload Filled Template
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Import Excel template with preview & validation
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowBulkOps(false);
                            handleTemplateDownload();
                          }}
                          className="w-full flex items-center gap-3 p-3 text-left rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-teal-500/50 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-all group active:scale-[0.99] cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                            <FileSpreadsheet className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 group-hover:text-teal-700 dark:group-hover:text-teal-300">
                              Download Excel Template
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Pre-formatted template with class & group dropdowns
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowBulkOps(false);
                            handleExportExcel();
                          }}
                          className="w-full flex items-center gap-3 p-3 text-left rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-teal-500/50 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-all group active:scale-[0.99] cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                            <Download className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 group-hover:text-teal-700 dark:group-hover:text-teal-300">
                              Export Chart of Accounts
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Export current accounts and groups to Excel
                            </div>
                          </div>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Create Group Button */}
              <button
                type="button"
                data-rbac-exempt="true"
                onClick={handleManualCreateGroup}
                className="btn btn-secondary inline-flex items-center gap-1.5 text-xs font-semibold"
              >
                <FolderPlus size={15} /> Create Group
              </button>

              {/* Create Account Button */}
              <button
                type="button"
                data-rbac-exempt="true"
                onClick={handleManualCreateAccount}
                className="btn btn-primary inline-flex items-center gap-1.5 text-xs font-semibold"
              >
                <Plus size={16} /> Create Account
              </button>
            </div>
          </div>

          {/* Integrated Tab Switcher */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between flex-wrap gap-4">
            <SegmentedControl
              options={[
                {
                  value: "accounts",
                  label: `Chart of Accounts ${accountsCount > 0 ? `(${accountsCount})` : ""}`,
                  icon: BookOpen,
                },
                {
                  value: "groups",
                  label: `Account Groups ${groupsCount > 0 ? `(${groupsCount})` : ""}`,
                  icon: FolderTree,
                },
                {
                  value: "petty-cash",
                  label: "Petty Cash Setup",
                  icon: Wallet,
                },
              ]}
              value={activeTab}
              onChange={handleTabChange}
              size="md"
            />

            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-3">
              <span>
                Showing: <strong className="text-slate-800 dark:text-slate-200">{activeTab === "accounts" ? "Ledger Accounts" : activeTab === "groups" ? "Account Groups Hierarchy" : "Petty Cash & Expense Account Configuration"}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Main Content Area inside the same unified section */}
        <div className="p-5 sm:p-6 transition-opacity duration-200">
          {activeTab === "accounts" ? (
            <AccountsPage
              hideBanner={true}
              triggerCreate={triggerCreateAccount}
              onResetTriggerCreate={() => setTriggerCreateAccount(0)}
              onCountChange={(count) => setAccountsCount(count)}
            />
          ) : activeTab === "groups" ? (
            <AccountGroupsPage
              hideBanner={true}
              triggerCreate={triggerCreateGroup}
              onResetTriggerCreate={() => setTriggerCreateGroup(0)}
              onCountChange={(count) => setGroupsCount(count)}
            />
          ) : (
            <PettyCashSetupSection />
          )}
        </div>
      </div>

      {/* Bulk Upload Preview & Validation Modal (Apple-style matching ItemsList) */}
      {previewOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 flex items-center justify-center font-bold text-lg shadow-apple-xs">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Preview Accounts Template Upload
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Review and validate account records before importing into your Chart of Accounts
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Metrics Badges */}
            <div className="px-6 py-3.5 bg-slate-100/70 dark:bg-slate-800/50 flex flex-wrap items-center gap-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Badge variant="neutral" size="md">
                  Total Rows: {previewRows.length}
                </Badge>
                <Badge variant="success" size="md">
                  Valid: {validCount}
                </Badge>
                {errorCount > 0 && (
                  <Badge variant="error" size="md">
                    Attention Needed: {errorCount}
                  </Badge>
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 ml-auto">
                Any non-existent account groups will be automatically created under their designated Class.
              </div>
            </div>

            {/* Preview Table */}
            <div className="p-6 overflow-y-auto flex-1">
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 uppercase font-semibold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="p-3">Row</th>
                      <th className="p-3">Account Class</th>
                      <th className="p-3">Group Name</th>
                      <th className="p-3">Sub-Group Name</th>
                      <th className="p-3">Account Code</th>
                      <th className="p-3">Account Name</th>
                      <th className="p-3">Currency</th>
                      <th className="p-3">Postable</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {previewRows.map((row, idx) => (
                      <tr
                        key={idx}
                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                          !row.isValid ? "bg-red-50/40 dark:bg-red-950/20" : ""
                        }`}
                      >
                        <td className="p-3 font-mono text-slate-500">{row.rowNum}</td>
                        <td className="p-3 font-medium text-slate-900 dark:text-slate-100">
                          <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 font-semibold text-[11px]">
                            {row.rawClass}
                          </span>
                        </td>
                        <td className="p-3 text-slate-700 dark:text-slate-300">
                          {row.groupName}
                          {!row.groupExists && (
                            <span className="ml-1.5 text-[10px] bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 px-1.5 py-0.5 rounded font-medium">
                              New Group
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-slate-700 dark:text-slate-300">
                          {row.subGroupName || <span className="text-slate-400">—</span>}
                          {row.subGroupName && !row.subGroupExists && (
                            <span className="ml-1.5 text-[10px] bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 px-1.5 py-0.5 rounded font-medium">
                              New Sub-Group
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-mono text-slate-600 dark:text-slate-400">
                          {row.code || <em className="text-slate-400">Auto-gen</em>}
                        </td>
                        <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                          {row.name}
                        </td>
                        <td className="p-3 text-slate-600 dark:text-slate-400">{row.currency}</td>
                        <td className="p-3 text-slate-600 dark:text-slate-400">{row.isPostable}</td>
                        <td className="p-3">
                          {row.isValid ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                              <CheckCircle2 size={13} /> Ready
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium" title={row.errors.join("; ")}>
                              <AlertTriangle size={13} /> {row.errors[0]}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/30">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setPreviewOpen(false)}
                disabled={uploading}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="prominent"
                size="md"
                onClick={handleConfirmImport}
                disabled={uploading || validCount === 0}
                icon={uploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                className="bg-teal-700 hover:bg-teal-800 text-white"
              >
                {uploading ? "Importing Records..." : `Confirm Import (${validCount} Accounts)`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
