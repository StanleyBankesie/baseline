import MobileMovingCarousel from "@/components/MobileMovingCarousel";
/**
 * @fileoverview EmployeeList component.
 * Provides functionality for EmployeeList, including Bulk Operations
 * (Bulk Upload with preview, Download Template Excel with lookups, and Export Employees Excel).
 */

import React, { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "api/client";
import { toast } from "react-toastify";
import * as XLSX from "xlsx";
import ExcelJS from "exceljs";
import { autosizeWorksheetColumns } from "../../../../utils/xlsxUtils";
import { usePermission } from "../../../../auth/PermissionContext.jsx";
import { filterAndSort } from "@/utils/searchUtils.js";
import { useViewMode } from "@/hooks/useViewMode";
import ViewToggle from "@/components/ViewToggle";
import { resolveImageUrl } from "@/utils/imageUrl.js";
import DocumentAttachmentsModal from "@/components/attachments/DocumentAttachmentsModal.jsx";
import { ListAttachmentIconButton } from "@/components/list/ListDocActionIconButtons.jsx";
import { Button } from "@/components/ui";
import {
  UserCheck,
  Users,
  Clock,
  Building2,
  ArrowLeft,
  Layers,
  ChevronDown,
  Upload,
  FileSpreadsheet,
  Download,
  X,
} from "lucide-react";

function normalizeBool(val) {
  if (!val) return false;
  if (typeof val === "boolean") return val;
  const s = String(val).trim().toLowerCase();
  return ["1", "true", "yes", "y", "x"].includes(s);
}

function normalizeHeaderKey(h) {
  return String(h || "")
    .replace(/\*/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export default function EmployeeList() {
  const [viewMode, setViewMode] = useViewMode();
  const [showAttach, setShowAttach] = useState(false);
  const [activeDocId, setActiveDocId] = useState(null);
  const navigate = useNavigate();
  const { canPerformAction } = usePermission();
  const fileInputRef = useRef(null);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");

  const [departments, setDepartments] = useState([]);
  const [positions, setPositions] = useState([]);
  const [employmentTypes, setEmploymentTypes] = useState([]);
  const [employeeCategories, setEmployeeCategories] = useState([]);
  const [taxes, setTaxes] = useState([]);
  const [allowances, setAllowances] = useState([]);
  const [locations, setLocations] = useState([]);

  const [showBulkOps, setShowBulkOps] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewRows, setPreviewRows] = useState([]);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetchEmployees();
    loadOptions();
  }, []);

  const loadOptions = async () => {
    try {
      const safeGet = (url) => api.get(url).catch(() => ({ data: {} }));
      const [deptRes, posRes, etRes, catRes, taxRes, allowRes, locRes] =
        await Promise.all([
          safeGet("/hr/setup/departments"),
          safeGet("/hr/setup/positions"),
          safeGet("/hr/setup/employment-types"),
          safeGet("/hr/setup/employee-categories"),
          safeGet("/hr/taxes"),
          safeGet("/hr/setup/allowance-types"),
          safeGet("/hr/setup/locations"),
        ]);

      setDepartments(deptRes.data?.items || []);
      setPositions(posRes.data?.items || []);
      setEmploymentTypes(etRes.data?.items || []);
      setEmployeeCategories(catRes.data?.items || []);
      setTaxes(taxRes.data?.items || []);
      setAllowances(allowRes.data?.items || []);
      setLocations(locRes.data?.items || []);
    } catch (e) {
      console.error("Error loading options:", e);
    }
  };

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await api.get("/hr/employees");
      setEmployees(
        Array.isArray(response.data?.items) ? response.data.items : [],
      );
    } catch (error) {
      setError(error?.response?.data?.message || "Error fetching employees");
      console.error("Error fetching employees:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleBulkUploadTrigger = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  async function downloadTemplateExcel() {
    try {
      const deptNames = (departments || [])
        .map((d) => String(d.dept_name || "").trim())
        .filter(Boolean);
      const posNames = (positions || [])
        .map((p) => String(p.pos_name || "").trim())
        .filter(Boolean);
      const etNames = (employmentTypes || [])
        .map((t) => String(t.name || "").trim())
        .filter(Boolean);
      const catNames = (employeeCategories || [])
        .map((c) => String(c.name || "").trim())
        .filter(Boolean);
      const locNames = (locations || [])
        .map((l) => String(l.location_name || "").trim())
        .filter(Boolean);
      const taxCols = (taxes || [])
        .map((t) => String(t.tax_name || "").trim())
        .filter(Boolean);
      const allowanceCols = (allowances || [])
        .map((a) => String(a.allowance_name || "").trim())
        .filter(Boolean);

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("EmployeesTemplate");

      const lookupSheet = workbook.addWorksheet("LookupData");
      lookupSheet.getCell("A1").value = "DEPARTMENT";
      lookupSheet.getCell("B1").value = "POSITION";
      lookupSheet.getCell("C1").value = "EMPLOYMENT_TYPE";
      lookupSheet.getCell("D1").value = "CATEGORY";
      lookupSheet.getCell("E1").value = "LOCATION";

      deptNames.forEach((v, idx) => {
        lookupSheet.getCell(`A${idx + 2}`).value = v;
      });
      posNames.forEach((v, idx) => {
        lookupSheet.getCell(`B${idx + 2}`).value = v;
      });
      etNames.forEach((v, idx) => {
        lookupSheet.getCell(`C${idx + 2}`).value = v;
      });
      catNames.forEach((v, idx) => {
        lookupSheet.getCell(`D${idx + 2}`).value = v;
      });
      locNames.forEach((v, idx) => {
        lookupSheet.getCell(`E${idx + 2}`).value = v;
      });
      lookupSheet.state = "hidden";

      const baseColumns = [
        { header: "EMP_CODE", key: "emp_code", width: 16 },
        { header: "FIRST_NAME*", key: "first_name", width: 20 },
        { header: "LAST_NAME*", key: "last_name", width: 20 },
        { header: "MIDDLE_NAME", key: "middle_name", width: 18 },
        { header: "GENDER", key: "gender", width: 12 },
        { header: "DOB", key: "dob", width: 14 },
        { header: "JOINING_DATE", key: "joining_date", width: 16 },
        { header: "EMAIL", key: "email", width: 26 },
        { header: "PHONE", key: "phone", width: 18 },
        { header: "DEPARTMENT", key: "department", width: 22 },
        { header: "POSITION", key: "position", width: 22 },
        { header: "MANAGER_EMP_CODE", key: "manager_emp_code", width: 18 },
        { header: "EMPLOYMENT_TYPE", key: "employment_type", width: 20 },
        { header: "CATEGORY", key: "category", width: 20 },
        { header: "LOCATION", key: "location", width: 20 },
        { header: "STATUS", key: "status", width: 14 },
        { header: "BASE_SALARY", key: "base_salary", width: 16 },
        { header: "ADDRESS", key: "address", width: 28 },
        { header: "NATIONAL_ID", key: "national_id", width: 20 },
      ];

      const dynamicColumns = [
        ...taxCols.map((t) => ({ header: t, key: `tax_${t}`, width: 16 })),
        ...allowanceCols.map((a) => ({
          header: a,
          key: `allow_${a}`,
          width: 16,
        })),
      ];

      worksheet.columns = [...baseColumns, ...dynamicColumns];

      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FF1E293B" } };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE2E8F0" },
      };

      const sampleRow = {
        emp_code: "",
        first_name: "Kofi",
        last_name: "Mensah",
        middle_name: "",
        gender: "MALE",
        dob: "1992-05-14",
        joining_date: new Date().toISOString().slice(0, 10),
        email: "kofi.mensah@example.com",
        phone: "+233244123456",
        department: deptNames[0] || "",
        position: posNames[0] || "",
        manager_emp_code: "",
        employment_type: etNames[0] || "PERMANENT",
        category: catNames[0] || "",
        location: locNames[0] || "",
        status: "ACTIVE",
        base_salary: 3500,
        address: "15 Oxford Street, Accra",
        national_id: "GHA-123456789-0",
      };
      taxCols.forEach((t) => {
        sampleRow[`tax_${t}`] = "Y";
      });
      allowanceCols.forEach((a) => {
        sampleRow[`allow_${a}`] = "N";
      });
      worksheet.addRow(sampleRow);

      const maxDeptRow = Math.max(deptNames.length + 1, 2);
      const maxPosRow = Math.max(posNames.length + 1, 2);
      const maxEtRow = Math.max(etNames.length + 1, 2);
      const maxCatRow = Math.max(catNames.length + 1, 2);
      const maxLocRow = Math.max(locNames.length + 1, 2);

      for (let r = 2; r <= 1000; r++) {
        // E: Gender
        worksheet.getCell(`E${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: ['"MALE,FEMALE,OTHER"'],
        };
        // J: Department
        if (deptNames.length > 0) {
          worksheet.getCell(`J${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$A$2:$A$${maxDeptRow}`],
          };
        }
        // K: Position
        if (posNames.length > 0) {
          worksheet.getCell(`K${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$B$2:$B$${maxPosRow}`],
          };
        }
        // M: Employment Type
        if (etNames.length > 0) {
          worksheet.getCell(`M${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$C$2:$C$${maxEtRow}`],
          };
        }
        // N: Category
        if (catNames.length > 0) {
          worksheet.getCell(`N${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$D$2:$D$${maxCatRow}`],
          };
        }
        // O: Location
        if (locNames.length > 0) {
          worksheet.getCell(`O${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$E$2:$E$${maxLocRow}`],
          };
        }
        // P: Status
        worksheet.getCell(`P${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: ['"ACTIVE,INACTIVE"'],
        };
      }

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "employees_bulk_upload_template.xlsx";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      toast.success("Template downloaded");
    } catch (err) {
      console.error("Failed to generate employee template:", err);
      toast.error("Failed to generate template");
    }
  }

  async function processImport(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(ws, { defval: "" });
      if (!rawRows.length) {
        toast.error("Template is empty");
        return;
      }

      const deptByName = new Map(
        departments.map((d) => [String(d.dept_name || "").trim().toLowerCase(), d]),
      );
      const posByName = new Map(
        positions.map((p) => [String(p.pos_name || "").trim().toLowerCase(), p]),
      );
      const locByName = new Map(
        locations.map((l) => [String(l.location_name || "").trim().toLowerCase(), l]),
      );
      const etByName = new Map(
        employmentTypes.map((t) => [String(t.name || "").trim().toLowerCase(), t]),
      );
      const catByName = new Map(
        employeeCategories.map((c) => [String(c.name || "").trim().toLowerCase(), c]),
      );
      const taxByName = new Map(
        taxes.map((t) => [String(t.tax_name || "").trim().toLowerCase(), t.id]),
      );
      const allowanceByName = new Map(
        allowances.map((a) => [
          String(a.allowance_name || "").trim().toLowerCase(),
          a.id,
        ]),
      );

      const parsed = rawRows.map((raw, idx) => {
        const r = {};
        for (const [k, v] of Object.entries(raw)) {
          r[normalizeHeaderKey(k)] = v;
        }

        const first_name = String(r.first_name || "").trim();
        const last_name = String(r.last_name || "").trim();
        const emp_code = String(r.emp_code || "").trim();

        const tax_mappings = [];
        const allowance_mappings = [];
        for (const [origKey, val] of Object.entries(raw)) {
          const lk = String(origKey || "").trim().toLowerCase();
          if (taxByName.has(lk) && normalizeBool(val)) {
            tax_mappings.push(taxByName.get(lk));
          }
          if (allowanceByName.has(lk) && normalizeBool(val)) {
            allowance_mappings.push(allowanceByName.get(lk));
          }
        }

        const deptName = String(r.department || "").trim();
        const matchedDept = deptName ? deptByName.get(deptName.toLowerCase()) : null;
        const dept_id = matchedDept?.id || r.dept_id || null;

        const posName = String(r.position || "").trim();
        const matchedPos = posName ? posByName.get(posName.toLowerCase()) : null;
        const pos_id = matchedPos?.id || r.pos_id || null;

        const locName = String(r.location || "").trim();
        const matchedLoc = locName ? locByName.get(locName.toLowerCase()) : null;
        const location_id = matchedLoc?.id || r.location_id || null;

        const etName = String(r.employment_type || "").trim();
        const matchedEt = etName ? etByName.get(etName.toLowerCase()) : null;
        const employment_type_id = matchedEt?.id || r.employment_type_id || null;

        const catName = String(r.category || "").trim();
        const matchedCat = catName ? catByName.get(catName.toLowerCase()) : null;
        const category_id = matchedCat?.id || r.category_id || null;

        const errors = [];
        if (!first_name) errors.push("First name is required");
        if (!last_name) errors.push("Last name is required");
        if (deptName && !matchedDept && departments.length > 0) {
          errors.push(`Unknown department "${deptName}"`);
        }
        if (posName && !matchedPos && positions.length > 0) {
          errors.push(`Unknown position "${posName}"`);
        }

        const statusRaw = String(r.status || "ACTIVE").trim().toUpperCase();
        const status = statusRaw === "INACTIVE" ? "INACTIVE" : "ACTIVE";

        return {
          index: idx + 1,
          valid: errors.length === 0,
          errors,
          payload: {
            emp_code: emp_code || undefined,
            first_name,
            last_name,
            middle_name: String(r.middle_name || "").trim() || null,
            gender: String(r.gender || "").trim() || null,
            dob: String(r.dob || "").trim() || null,
            joining_date: String(r.joining_date || "").trim() || null,
            email: String(r.email || "").trim() || null,
            phone: String(r.phone || "").trim() || null,
            dept_id,
            pos_id,
            manager_emp_code: String(r.manager_emp_code || "").trim() || null,
            location_id,
            employment_type: etName || null,
            employment_type_id,
            category_id,
            status,
            base_salary: Number(String(r.base_salary || 0).replace(/,/g, "")) || 0,
            address: String(r.address || "").trim() || null,
            picture_url: String(r.picture_url || "").trim() || null,
            national_id: String(r.national_id || "").trim() || null,
            tax_mappings,
            allowance_mappings,
          },
          preview: {
            emp_code,
            full_name: [first_name, last_name].filter(Boolean).join(" "),
            email: String(r.email || "").trim(),
            department: matchedDept?.dept_name || deptName,
            position: matchedPos?.pos_name || posName,
            employment_type: matchedEt?.name || etName,
            status,
          },
        };
      });

      setPreviewRows(parsed);
      setPreviewOpen(true);
    } catch (err) {
      console.error("Failed to parse employee file:", err);
      toast.error(err?.message || "Failed to parse uploaded file");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function confirmUpload() {
    const validRows = previewRows.filter((r) => r.valid);
    if (validRows.length === 0) {
      toast.error("No valid employee rows to upload.");
      return;
    }

    try {
      setUploading(true);
      await api.post("/hr/employees/bulk", {
        items: validRows.map((r) => r.payload),
      });
      toast.success(
        `Uploaded ${validRows.length} employee${validRows.length === 1 ? "" : "s"} successfully`,
      );
      setPreviewOpen(false);
      setPreviewRows([]);
      fetchEmployees();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Bulk upload failed");
    } finally {
      setUploading(false);
    }
  }

  const getStatusBadge = (isActive) => {
    return isActive ? (
      <span className="badge badge-success">ACTIVE</span>
    ) : (
      <span className="badge badge-error">INACTIVE</span>
    );
  };

  const getEmploymentTypeBadge = (type) => {
    const typeClasses = {
      PERMANENT: "badge badge-success",
      CONTRACT: "badge badge-info",
      TEMPORARY: "badge badge-warning",
      INTERN:
        "badge bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300",
    };
    return <span className={typeClasses[type] || "badge"}>{type}</span>;
  };

  const filteredEmployees = (() => {
    const base = employees.filter((emp) => {
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" ? emp.is_active : !emp.is_active);
      const matchesDepartment =
        departmentFilter === "ALL" ||
        (emp.dept_name || emp.department) === departmentFilter;
      return matchesStatus && matchesDepartment;
    });
    if (!searchTerm.trim()) return base;
    return filterAndSort(base, {
      query: searchTerm,
      getKeys: (emp) => [emp.emp_code, emp.full_name, emp.email],
    });
  })();

  const exportEmployeesExcel = () => {
    try {
      const exportList = Array.isArray(filteredEmployees)
        ? filteredEmployees
        : [];
      if (exportList.length === 0) {
        toast.info("No employees available to export");
        return;
      }

      const headers = [
        "EMP_CODE",
        "FULL_NAME",
        "EMAIL",
        "PHONE",
        "DEPARTMENT",
        "POSITION",
        "EMPLOYMENT_TYPE",
        "LOCATION",
        "BASE_SALARY",
        "STATUS",
        "CREATED_BY",
        "CREATED_DATE",
      ];

      const rows = exportList.map((emp) => [
        emp.emp_code ?? "",
        emp.full_name ?? "",
        emp.email ?? "",
        emp.phone ?? "",
        emp.dept_name || emp.department || "",
        emp.pos_name || emp.position || "",
        emp.employment_type_name || emp.employment_type || "",
        emp.location_name || emp.location || "",
        emp.base_salary ? Number(emp.base_salary).toFixed(2) : "0.00",
        emp.is_active ? "ACTIVE" : "INACTIVE",
        emp.created_by_username || emp.created_by_name || "",
        emp.created_at ? new Date(emp.created_at).toLocaleDateString() : "",
      ]);

      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      autosizeWorksheetColumns(ws);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Employees");
      XLSX.writeFile(wb, "employees_export.xlsx");
      toast.success("Employees exported to Excel");
    } catch (err) {
      console.error("Failed to export employees:", err);
      toast.error("Failed to export employees");
    }
  };

  const departmentList = [
    "ALL",
    ...new Set(employees.map((emp) => emp.dept_name).filter(Boolean)),
  ];

  if (loading) {
    return <div className="text-center py-8">Loading employees...</div>;
  }

  return (
    <div className="space-y-4">
      {/* Canonical List Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/human-resources?section=Employee%20Management"
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Users
                size={24}
                className="text-brand-900 dark:text-brand-400"
              />{" "}
              Employee Setup
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 hidden">
              Manage employee records and information
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            ref={fileInputRef}
            onChange={processImport}
            className="hidden"
            accept=".xlsx,.xls,.csv"
          />
          {/* Bulk Operations Dropdown & Popover */}
          <div className="relative">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setShowBulkOps((prev) => !prev)}
              icon={<Layers className="w-4 h-4 text-slate-500" />}
            >
              <span className="inline-flex items-center gap-1.5">
                <span>Bulk Operations</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    showBulkOps ? "rotate-180" : ""
                  }`}
                />
              </span>
            </Button>

            {showBulkOps && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowBulkOps(false)}
                />
                <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl shadow-apple-xl border border-slate-200/80 dark:border-slate-800 z-50 p-5 animate-in fade-in zoom-in-95 duration-150">
                  <div className="flex items-start justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 flex items-center justify-center font-bold text-lg shadow-apple-xs">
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
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      aria-label="Close"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-4 space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowBulkOps(false);
                        handleBulkUploadTrigger();
                      }}
                      className="w-full flex items-center gap-3 p-3 text-left rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-brand-500/50 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-all group active:scale-[0.99]"
                    >
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-brand-700 dark:text-brand-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <Upload className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 group-hover:text-brand-700 dark:group-hover:text-brand-300">
                          Bulk Upload
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Upload Excel or CSV file with employees
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowBulkOps(false);
                        downloadTemplateExcel();
                      }}
                      className="w-full flex items-center gap-3 p-3 text-left rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-brand-500/50 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-all group active:scale-[0.99]"
                    >
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-brand-700 dark:text-brand-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <FileSpreadsheet className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 group-hover:text-brand-700 dark:group-hover:text-brand-300">
                          Download Template (Excel)
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Get pre-formatted spreadsheet with lookups
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowBulkOps(false);
                        exportEmployeesExcel();
                      }}
                      className="w-full flex items-center gap-3 p-3 text-left rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-brand-500/50 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-all group active:scale-[0.99]"
                    >
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-brand-700 dark:text-brand-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <Download className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 group-hover:text-brand-700 dark:group-hover:text-brand-300">
                          Export Employees (Excel)
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Export all employees into an Excel workbook
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
          <Link
            to="/human-resources/employees/new"
            className="btn btn-primary inline-flex items-center gap-2"
          >
            + New Employee
          </Link>
        </div>
      </div>

      {/* Stats Cards */}
      <MobileMovingCarousel
        data-page-carousel
        gridColsClass="md:grid-cols-4"
        gapClass="gap-4"
      >
        {[
          {
            label: "Active Employees",
            val: employees.filter(
              (e) =>
                e.is_active &&
                e.status !== "TERMINATED" &&
                e.status !== "INACTIVE",
            ).length,
            icon: <UserCheck size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 dark:bg-sky-500",
          },
          {
            label: "Total Staff Roster",
            val: employees.length,
            icon: <Users size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700",
          },
          {
            label: "On Leave / Inactive",
            val: employees.filter(
              (e) =>
                !e.is_active ||
                e.status === "ON_LEAVE" ||
                e.status === "INACTIVE",
            ).length,
            icon: <Clock size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500",
          },
          {
            label: "Active Departments",
            val: new Set(
              employees
                .map((e) => e.dept_name || e.department)
                .filter(Boolean),
            ).size,
            icon: <Building2 size={20} className="stroke-[2.5]" />,
            color: "bg-emerald-600",
          },
        ].map((stat, i) => {
          const colors = [
            "bg-sky-600 dark:bg-sky-500 text-white",
            "bg-brand-900 dark:bg-brand-700 text-white",
            "bg-amber-500 text-white",
            "bg-emerald-600 text-white",
          ];
          const colorClass = stat.color || colors[i % 4];

          return (
            <div
              key={i}
              className="card p-6 min-h-[160px] flex items-center justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm"
            >
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  {stat.label}
                </p>
                <p className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-1">
                  {stat.val}
                </p>
              </div>
              <div
                className={`p-3 rounded-full text-white ${colorClass} shadow-sm`}
              >
                {stat.icon}
              </div>
            </div>
          );
        })}
      </MobileMovingCarousel>

      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
        </div>
      )}

      <div className="card">
        <div className="card-body">
          <div className="flex flex-col md:flex-row gap-4 mb-6">
            <div className="flex-1">
              <input
                type="text"
                placeholder="Search by employee code, name, or email..."
                className="input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="w-full md:w-48">
              <select
                className="input"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
              >
                {departmentList.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept === "ALL" ? "All Departments" : dept}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-full md:w-48">
              <select
                className="input"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Status</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-brand"></div>
              <p className="mt-2">Loading employees...</p>
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-slate-600 dark:text-slate-400">
                No employees found.
              </p>
            </div>
          ) : (
            <>
              <div className="flex justify-end mb-4">
                <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
              </div>
              <div className="overflow-x-auto">
                <table
                  className={
                    "table " + (viewMode === "grid" ? "table-grid-mode" : "")
                  }
                >
                  <thead className="bg-[var(--table-header-bg)] dark:bg-slate-900/50">
                    <tr>
                      <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-14 text-center">
                        Photo
                      </th>
                      <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-24">
                        Code
                      </th>
                      <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 min-w-[170px]">
                        Name
                      </th>
                      <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 min-w-[130px]">
                        Position
                      </th>
                      <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 min-w-[130px]">
                        Department
                      </th>
                      <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-28 text-center">
                        Type
                      </th>
                      <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-24 text-center">
                        Status
                      </th>
                      <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center w-36">
                        Actions
                      </th>
                      <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-28">
                        Created By
                      </th>
                      <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 w-28 whitespace-nowrap">
                        Created Date
                      </th>
                      <th className="px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center w-24">
                        Attachments
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEmployees.map((emp) => (
                      <tr
                        key={emp.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition"
                      >
                        <td className="text-center">
                          <div className="w-10 h-10 rounded-full bg-slate-100 overflow-hidden border border-slate-200 inline-block">
                            {emp.picture_url ? (
                              <img
                                src={resolveImageUrl(emp.picture_url)}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-slate-400">
                                👤
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="font-semibold text-slate-800 dark:text-slate-200">
                          {emp.emp_code}
                        </td>
                        <td>
                          <div>
                            <div className="font-medium text-slate-900 dark:text-white">
                              {emp.full_name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {emp.email || "-"}
                            </div>
                          </div>
                        </td>
                        <td className="text-sm">{emp.pos_name || "-"}</td>
                        <td className="text-sm">{emp.dept_name || "-"}</td>
                        <td className="text-center">
                          {getEmploymentTypeBadge(
                            emp.employment_type_name || emp.employment_type,
                          )}
                        </td>
                        <td className="text-center">
                          {getStatusBadge(emp.is_active)}
                        </td>
                        <td className="text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              className="inline-flex items-center justify-center px-3 py-1 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors h-8"
                              onClick={() =>
                                navigate(`/human-resources/employees/${emp.id}`)
                              }
                            >
                              View
                            </button>
                            {canPerformAction(
                              "human-resources:employees",
                              "edit",
                            ) && (
                              <button
                                type="button"
                                className="inline-flex items-center justify-center px-3 py-1 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors h-8"
                                onClick={() =>
                                  navigate(
                                    `/human-resources/employees/${emp.id}`,
                                  )
                                }
                              >
                                Edit
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="text-xs text-slate-600 dark:text-slate-400">
                          {emp.created_by_username || emp.created_by_name || "-"}
                        </td>
                        <td className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {emp.created_at
                            ? new Date(emp.created_at).toLocaleDateString()
                            : "-"}
                        </td>
                        <td className="text-center">
                          <ListAttachmentIconButton
                            onClick={() => {
                              setActiveDocId(emp.id);
                              setShowAttach(true);
                            }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {previewOpen && (
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/60 backdrop-blur-sm flex justify-center items-start p-4 sm:p-6 md:p-10 animate-fadeIn">
          <div className="w-[96vw] max-w-[1100px] max-h-[85vh] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 my-auto sm:my-8 transition-all flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-900/30 text-brand-900 dark:text-brand-400 flex items-center justify-center font-bold flex-shrink-0 border border-brand-200/50 dark:border-brand-800/50">
                  <Upload size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Bulk Upload Preview
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Review parsed rows. Only valid rows will be uploaded.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                onClick={() => {
                  setPreviewOpen(false);
                  setPreviewRows([]);
                }}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div className="text-sm">
                {(() => {
                  const total = previewRows.length;
                  const invalid = previewRows.filter((r) => !r.valid).length;
                  if (invalid > 0) {
                    return (
                      <div className="mb-2 text-red-700 dark:text-red-400">
                        {invalid} of {total} rows have issues. Fix them or proceed to upload only valid rows.
                      </div>
                    );
                  }
                  return (
                    <div className="mb-2 text-green-700 dark:text-green-400">
                      All {total} rows look valid.
                    </div>
                  );
                })()}
              </div>
              <div className="overflow-auto" style={{ maxHeight: "55vh" }}>
                <div className="min-w-[860px]">
                  <table className="table w-full">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Code</th>
                        <th>Full Name</th>
                        <th>Email</th>
                        <th>Department</th>
                        <th>Position</th>
                        <th>Type</th>
                        <th>Status</th>
                        <th>Validation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.map((r) => (
                        <tr
                          key={r.index}
                          className={
                            r.valid ? "" : "bg-red-50 dark:bg-red-950/30"
                          }
                        >
                          <td>{r.index}</td>
                          <td>{r.preview.emp_code || "(Auto)"}</td>
                          <td className="font-medium">
                            {r.preview.full_name || "-"}
                          </td>
                          <td>{r.preview.email || "-"}</td>
                          <td>{r.preview.department || "-"}</td>
                          <td>{r.preview.position || "-"}</td>
                          <td>{r.preview.employment_type || "-"}</td>
                          <td>{r.preview.status}</td>
                          <td>
                            {r.valid ? (
                              <span className="text-green-700 dark:text-green-400 font-medium">
                                OK
                              </span>
                            ) : (
                              <span className="text-red-700 dark:text-red-400 text-sm">
                                {r.errors.join("; ")}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="flex justify-end gap-2.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    setPreviewOpen(false);
                    setPreviewRows([]);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="prominent"
                  size="md"
                  onClick={confirmUpload}
                  loading={uploading}
                >
                  {uploading ? "Uploading..." : "Upload Valid Rows"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <DocumentAttachmentsModal
        open={showAttach}
        onClose={() => {
          setShowAttach(false);
          setActiveDocId(null);
        }}
        docType="employee"
        docId={activeDocId}
      />
    </div>
  );
}
