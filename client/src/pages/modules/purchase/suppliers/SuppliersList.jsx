import MobileMovingCarousel from "@/components/MobileMovingCarousel";
/**
 * @fileoverview SuppliersList component.
 * Provides functionality for SuppliersList, including Bulk Operations
 * (Bulk Upload with preview, Download Template Excel, and Export Suppliers Excel).
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { toast } from "react-toastify";
import * as XLSX from "xlsx";
import ExcelJS from "exceljs";

import { api } from "../../../../api/client";
import { autosizeWorksheetColumns } from "../../../../utils/xlsxUtils";
import {
  GHANA_REGIONS,
  fetchGhanaCities,
  fetchWorldCountries,
} from "../../../../utils/locationLookups";
import { usePermission } from "../../../../auth/PermissionContext.jsx";
import { filterAndSort } from "@/utils/searchUtils.js";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";
import { useViewMode } from "@/hooks/useViewMode";
import ViewToggle from "@/components/ViewToggle";
import { Button } from "@/components/ui";
import {
  Users,
  Building2,
  UserCheck,
  ShieldCheck,
  ArrowLeft,
  Layers,
  ChevronDown,
  Upload,
  FileSpreadsheet,
  Download,
  X,
} from "lucide-react";

/**
 * SuppliersList component
 *
 * @returns {JSX.Element} The rendered component
 */
export default function SuppliersList() {
  const [viewMode, setViewMode] = useViewMode();
  const [searchTerm, setSearchTerm] = useState("");
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { canPerformAction } = usePermission();
  const location = useLocation();
  const fileInputRef = useRef(null);
  const [showBulkOps, setShowBulkOps] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewRows, setPreviewRows] = useState([]);
  const [uploading, setUploading] = useState(false);

  const loadSuppliers = () => {
    let mounted = true;
    setLoading(true);
    setError("");
    api
      .get("/purchase/suppliers?active=all")
      .then((res) => {
        if (!mounted) return;
        setSuppliers(Array.isArray(res.data?.items) ? res.data.items : []);
      })
      .catch((e) => {
        if (!mounted) return;
        setError(e?.response?.data?.message || "Failed to load suppliers");
      })
      .finally(() => {
        if (!mounted) return;
        setLoading(false);
      });
    return () => {
      mounted = false;
    };
  };

  useEffect(() => {
    const cleanup = loadSuppliers();
    return cleanup;
  }, []);

  useEffect(() => {
    const s = location.state && location.state.afterSave;
    if (!s || s.entity !== "suppliers") return;
    loadSuppliers();
    setTimeout(() => loadSuppliers(), 500);
    try {
      window.history.replaceState({}, "");
    } catch {}
  }, [location.state]);

  const filtered = useMemo(() => {
    if (!searchTerm.trim()) return suppliers.slice();
    return filterAndSort(suppliers, {
      query: searchTerm,
      getKeys: (s) => [s.supplier_code, s.supplier_name, s.phone, s.email],
    });
  }, [suppliers, searchTerm]);

  const { sorted: sortedFiltered, sortKey, sortDir, toggle } = useSort(
    filtered,
    "created_at",
    "desc",
  );

  const handleBulkUpload = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const normalizeHeaderKey = (h) =>
    String(h || "")
      .replace(/\*/g, "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");

  const parseBooleanFlag = (val, defaultVal = false) => {
    if (val === undefined || val === null || String(val).trim() === "") {
      return defaultVal;
    }
    const s = String(val).trim().toUpperCase();
    if (["Y", "YES", "TRUE", "1", "ACTIVE"].includes(s)) return true;
    if (["N", "NO", "FALSE", "0", "INACTIVE"].includes(s)) return false;
    return defaultVal;
  };

  const processImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const data = await file.arrayBuffer();
      const wb = XLSX.read(data, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const aoa = XLSX.utils.sheet_to_json(ws, {
        header: 1,
        blankrows: false,
      });

      if (!Array.isArray(aoa) || aoa.length < 2) {
        toast.error("The selected file has no data rows to import.");
        return;
      }

      const rawHeaders = aoa[0].map((h) => normalizeHeaderKey(h));
      const dataRows = aoa
        .slice(1)
        .filter(
          (row) =>
            Array.isArray(row) &&
            row.some((cell) => String(cell ?? "").trim() !== ""),
        );

      if (dataRows.length === 0) {
        toast.error("No non-empty supplier rows found in the file.");
        return;
      }

      let supplierTypes = [];
      let currencies = [];
      try {
        const [stRes, curRes] = await Promise.all([
          api
            .get("/purchase/supplier-types")
            .catch(() => ({ data: { items: [] } })),
          api.get("/finance/currencies").catch(() => ({ data: { items: [] } })),
        ]);
        supplierTypes = (
          Array.isArray(stRes?.data?.items) ? stRes.data.items : []
        )
          .filter((st) => st.is_active !== 0 && st.is_active !== false)
          .map((st) => String(st.name || "").trim())
          .filter(Boolean);
        currencies = Array.isArray(curRes?.data?.items) ? curRes.data.items : [];
      } catch {
        // ignore lookup failures
      }

      const existingCodes = new Set(
        (Array.isArray(suppliers) ? suppliers : [])
          .map((s) => String(s.supplier_code || "").trim().toUpperCase())
          .filter(Boolean),
      );
      const seenCodesInFile = new Set();

      const getVal = (rowObj, aliases) => {
        for (const key of aliases) {
          if (rowObj[key] !== undefined && String(rowObj[key]).trim() !== "") {
            return String(rowObj[key]).trim();
          }
        }
        return "";
      };

      const parsed = dataRows.map((row, idx) => {
        const rowObj = {};
        rawHeaders.forEach((h, colIdx) => {
          if (h) rowObj[h] = row[colIdx] ?? "";
        });

        const supplier_code = getVal(rowObj, ["SUPPLIER_CODE", "CODE"]);
        const supplier_name = getVal(rowObj, ["SUPPLIER_NAME", "NAME"]);
        const supplierTypeRaw = getVal(rowObj, ["SUPPLIER_TYPE", "TYPE"]);
        let supplier_type = supplierTypeRaw || supplierTypes[0] || "LOCAL";
        const contact_person = getVal(rowObj, ["CONTACT_PERSON", "CONTACT"]);
        const email = getVal(rowObj, ["EMAIL", "EMAIL_ADDRESS"]);
        const phone = getVal(rowObj, ["PHONE", "TELEPHONE", "PHONE_NUMBER"]);
        const address = getVal(rowObj, ["ADDRESS", "STREET_ADDRESS"]);
        const city = getVal(rowObj, ["CITY"]);
        const state = getVal(rowObj, ["STATE", "REGION"]);
        const country = getVal(rowObj, ["COUNTRY"]);
        const currencyRaw = getVal(rowObj, [
          "CURRENCY",
          "CURRENCY_CODE",
          "CURRENCY_ID",
        ]);
        const payment_terms = getVal(rowObj, ["PAYMENT_TERMS"]) || "Net 30";
        const serviceContractorRaw = getVal(rowObj, ["SERVICE_CONTRACTOR"]);
        const statusRaw = getVal(rowObj, ["STATUS", "IS_ACTIVE"]);

        const errors = [];
        if (!supplier_name) {
          errors.push("Supplier name is required");
        }

        if (supplier_code) {
          const upperCode = supplier_code.toUpperCase();
          if (existingCodes.has(upperCode)) {
            errors.push(`Code "${supplier_code}" already exists`);
          } else if (seenCodesInFile.has(upperCode)) {
            errors.push(`Duplicate code "${supplier_code}" in file`);
          }
          seenCodesInFile.add(upperCode);
        }

        if (supplierTypeRaw && supplierTypes.length > 0) {
          const matchedSt = supplierTypes.find(
            (st) => st.toLowerCase() === supplierTypeRaw.toLowerCase(),
          );
          if (matchedSt) {
            supplier_type = matchedSt;
          } else {
            errors.push(`Unknown supplier type "${supplierTypeRaw}"`);
          }
        }

        let currency_id = null;
        let currency_label = currencyRaw;
        if (currencyRaw) {
          const matchedCur = currencies.find(
            (cur) =>
              String(cur.id) === currencyRaw ||
              String(cur.code || cur.currency_code || "")
                .trim()
                .toLowerCase() === currencyRaw.toLowerCase() ||
              String(cur.name || "").trim().toLowerCase() ===
                currencyRaw.toLowerCase(),
          );
          if (matchedCur) {
            currency_id = matchedCur.id;
            currency_label =
              matchedCur.code || matchedCur.currency_code || matchedCur.name;
          } else if (currencies.length > 0) {
            errors.push(`Unknown currency "${currencyRaw}"`);
          }
        }

        const service_contractor = parseBooleanFlag(serviceContractorRaw, false)
          ? "Y"
          : "N";
        const is_active =
          statusRaw !== "" ? parseBooleanFlag(statusRaw, true) : true;

        return {
          index: idx + 1,
          valid: errors.length === 0,
          errors,
          payload: {
            supplier_code: supplier_code || undefined,
            supplier_name,
            supplier_type,
            contact_person: contact_person || undefined,
            email: email || undefined,
            phone: phone || undefined,
            address: address || undefined,
            city: city || undefined,
            state: state || undefined,
            country: country || undefined,
            currency_id,
            payment_terms,
            service_contractor,
            is_active,
          },
          preview: {
            supplier_code,
            supplier_name,
            supplier_type,
            contact_person,
            email,
            phone,
            city,
            state,
            country,
            currency_label,
            status: is_active ? "ACTIVE" : "INACTIVE",
          },
        };
      });

      setPreviewRows(parsed);
      setPreviewOpen(true);
    } catch (err) {
      console.error("Error parsing supplier upload file:", err);
      toast.error(err?.message || "Failed to parse the uploaded file");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const confirmUpload = async () => {
    const validRows = previewRows.filter((r) => r.valid);
    if (validRows.length === 0) {
      toast.error("No valid supplier rows to upload.");
      return;
    }

    setUploading(true);
    let successCount = 0;
    let failCount = 0;
    const failureMessages = [];

    try {
      for (const row of validRows) {
        try {
          await api.post("/purchase/suppliers", row.payload);
          successCount += 1;
        } catch (err) {
          failCount += 1;
          const msg =
            err?.response?.data?.message ||
            err?.message ||
            "Failed to create supplier";
          failureMessages.push(`Row ${row.index}: ${msg}`);
        }
      }

      if (successCount > 0) {
        toast.success(
          `Uploaded ${successCount} supplier${successCount === 1 ? "" : "s"} successfully${
            failCount > 0 ? ` (${failCount} failed)` : ""
          }`,
        );
        setPreviewOpen(false);
        setPreviewRows([]);
        loadSuppliers();
      } else {
        toast.error(failureMessages[0] || "Failed to upload suppliers");
      }
    } finally {
      setUploading(false);
    }
  };

  const downloadTemplateExcel = async () => {
    try {
      let supplierTypes = [];
      let currencies = [];
      let ghanaCities = [];
      let countries = [];

      try {
        const [stRes, curRes, citiesList, countriesList] = await Promise.all([
          api
            .get("/purchase/supplier-types")
            .catch(() => ({ data: { items: [] } })),
          api.get("/finance/currencies").catch(() => ({ data: { items: [] } })),
          fetchGhanaCities(api),
          fetchWorldCountries(),
        ]);

        supplierTypes = (
          Array.isArray(stRes?.data?.items) ? stRes.data.items : []
        )
          .filter((st) => st.is_active !== 0 && st.is_active !== false)
          .map((st) => String(st.name || "").trim())
          .filter(Boolean);
        currencies = (
          Array.isArray(curRes?.data?.items) ? curRes.data.items : []
        )
          .map((c) => String(c.code || c.currency_code || "").trim())
          .filter(Boolean);
        ghanaCities = Array.isArray(citiesList) ? citiesList : [];
        countries = Array.isArray(countriesList) ? countriesList : [];
      } catch {
        ghanaCities = await fetchGhanaCities(null);
        countries = await fetchWorldCountries();
      }

      if (!supplierTypes.length) {
        supplierTypes = ["LOCAL", "IMPORT", "BOTH"];
      }
      if (!currencies.length) {
        currencies = ["GHS", "USD", "EUR", "GBP"];
      }

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("SuppliersTemplate");

      const lookupSheet = workbook.addWorksheet("LookupData");
      lookupSheet.getCell("A1").value = "SUPPLIER_TYPE";
      lookupSheet.getCell("B1").value = "CURRENCY";
      lookupSheet.getCell("C1").value = "CITY";
      lookupSheet.getCell("D1").value = "STATE";
      lookupSheet.getCell("E1").value = "COUNTRY";

      supplierTypes.forEach((t, idx) => {
        lookupSheet.getCell(`A${idx + 2}`).value = t;
      });
      currencies.forEach((c, idx) => {
        lookupSheet.getCell(`B${idx + 2}`).value = c;
      });
      ghanaCities.forEach((c, idx) => {
        lookupSheet.getCell(`C${idx + 2}`).value = c;
      });
      GHANA_REGIONS.forEach((r, idx) => {
        lookupSheet.getCell(`D${idx + 2}`).value = r;
      });
      countries.forEach((c, idx) => {
        lookupSheet.getCell(`E${idx + 2}`).value = c;
      });
      lookupSheet.state = "hidden";

      worksheet.columns = [
        { header: "SUPPLIER_CODE", key: "SUPPLIER_CODE", width: 18 },
        { header: "SUPPLIER_NAME*", key: "SUPPLIER_NAME", width: 28 },
        { header: "SUPPLIER_TYPE", key: "SUPPLIER_TYPE", width: 18 },
        { header: "CONTACT_PERSON", key: "CONTACT_PERSON", width: 22 },
        { header: "EMAIL", key: "EMAIL", width: 26 },
        { header: "PHONE", key: "PHONE", width: 18 },
        { header: "ADDRESS", key: "ADDRESS", width: 30 },
        { header: "CITY", key: "CITY", width: 18 },
        { header: "STATE", key: "STATE", width: 20 },
        { header: "COUNTRY", key: "COUNTRY", width: 20 },
        { header: "CURRENCY", key: "CURRENCY", width: 14 },
        { header: "PAYMENT_TERMS", key: "PAYMENT_TERMS", width: 16 },
        { header: "SERVICE_CONTRACTOR", key: "SERVICE_CONTRACTOR", width: 20 },
        { header: "STATUS", key: "STATUS", width: 14 },
      ];

      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FF1E293B" } };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE2E8F0" },
      };

      worksheet.addRow({
        SUPPLIER_CODE: "",
        SUPPLIER_NAME: "Global Industrial Supplies Ltd",
        SUPPLIER_TYPE: supplierTypes[0] || "LOCAL",
        CONTACT_PERSON: "Daniel Mensah",
        EMAIL: "sales@globalindustrial.com",
        PHONE: "+233302654321",
        ADDRESS: "18 Spintex Road",
        CITY: ghanaCities.find((c) => /^accra$/i.test(c)) || ghanaCities[0] || "Accra",
        STATE: "Greater Accra",
        COUNTRY: countries.find((c) => /^ghana$/i.test(c)) || countries[0] || "Ghana",
        CURRENCY: currencies[0] || "GHS",
        PAYMENT_TERMS: "Net 30",
        SERVICE_CONTRACTOR: "N",
        STATUS: "ACTIVE",
      });

      worksheet.addRow({
        SUPPLIER_CODE: "",
        SUPPLIER_NAME: "Apex Overseas Trading",
        SUPPLIER_TYPE: supplierTypes[1] || supplierTypes[0] || "IMPORT",
        CONTACT_PERSON: "Mei Lin",
        EMAIL: "export@apexoverseas.com",
        PHONE: "+862155551234",
        ADDRESS: "88 Century Avenue",
        CITY: ghanaCities.find((c) => /^tema$/i.test(c)) || ghanaCities[0] || "Tema",
        STATE: "Greater Accra",
        COUNTRY: countries.find((c) => /^china$/i.test(c)) || countries[0] || "China",
        CURRENCY: currencies.find((c) => /^usd$/i.test(c)) || currencies[0] || "USD",
        PAYMENT_TERMS: "Net 60",
        SERVICE_CONTRACTOR: "N",
        STATUS: "ACTIVE",
      });

      const maxTypeRow = Math.max(supplierTypes.length + 1, 2);
      const maxCurRow = Math.max(currencies.length + 1, 2);
      const maxCityRow = Math.max(ghanaCities.length + 1, 2);
      const maxStateRow = Math.max(GHANA_REGIONS.length + 1, 2);
      const maxCountryRow = Math.max(countries.length + 1, 2);

      for (let r = 2; r <= 1000; r++) {
        // C: Supplier Type (from Purchase Setup -> Supplier Types)
        worksheet.getCell(`C${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`LookupData!$A$2:$A$${maxTypeRow}`],
          showErrorMessage: true,
          errorTitle: "Invalid Supplier Type",
          error: "Please select a valid Supplier Type from the list.",
        };
        // H: City (from Sales Setup -> Cities / City API)
        if (ghanaCities.length > 0) {
          worksheet.getCell(`H${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$C$2:$C$${maxCityRow}`],
            showErrorMessage: true,
            errorTitle: "Invalid City",
            error: "Please select a valid City from the list.",
          };
        }
        // I: State (16 Ghana Regions)
        worksheet.getCell(`I${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`LookupData!$D$2:$D$${maxStateRow}`],
          showErrorMessage: true,
          errorTitle: "Invalid State / Region",
          error: "Please select a valid region from the list.",
        };
        // J: Country (All countries from Countries API)
        if (countries.length > 0) {
          worksheet.getCell(`J${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$E$2:$E$${maxCountryRow}`],
            showErrorMessage: true,
            errorTitle: "Invalid Country",
            error: "Please select a valid Country from the list.",
          };
        }
        // K: Currency
        worksheet.getCell(`K${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`LookupData!$B$2:$B$${maxCurRow}`],
        };
        // M: Service Contractor
        worksheet.getCell(`M${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: ['"Y,N"'],
        };
        // N: Status
        worksheet.getCell(`N${r}`).dataValidation = {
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
      a.download = "suppliers_bulk_upload_template.xlsx";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Error downloading supplier template:", err);
      toast.error(err?.response?.data?.message || "Failed to download template");
    }
  };

  const exportSuppliersExcel = async () => {
    try {
      const exportList = Array.isArray(sortedFiltered) ? sortedFiltered : [];
      if (exportList.length === 0) {
        toast.info("No suppliers available to export");
        return;
      }

      const headers = [
        "SUPPLIER_CODE",
        "SUPPLIER_NAME",
        "SUPPLIER_TYPE",
        "CONTACT_PERSON",
        "EMAIL",
        "PHONE",
        "ADDRESS",
        "CITY",
        "STATE",
        "COUNTRY",
        "PAYMENT_TERMS",
        "SERVICE_CONTRACTOR",
        "STATUS",
        "CREATED_BY",
        "CREATED_DATE",
      ];

      const rows = exportList.map((s) => [
        s.supplier_code ?? "",
        s.supplier_name ?? "",
        s.supplier_type ?? "",
        s.contact_person ?? "",
        s.email ?? "",
        s.phone ?? "",
        s.address ?? "",
        s.city ?? "",
        s.state ?? "",
        s.country ?? "",
        s.payment_terms ?? "",
        s.service_contractor === "Y" ? "Y" : "N",
        s.is_active ? "ACTIVE" : "INACTIVE",
        s.created_by_name ?? "",
        s.created_at ? new Date(s.created_at).toLocaleDateString() : "",
      ]);

      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      autosizeWorksheetColumns(ws);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Suppliers");
      XLSX.writeFile(wb, "suppliers_export.xlsx");
      toast.success("Suppliers exported to Excel");
    } catch (err) {
      console.error("Error exporting suppliers:", err);
      toast.error(err?.response?.data?.message || "Failed to export suppliers");
    }
  };

  return (
    <div className="space-y-6">
      {/* Canonical List Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link
            to="/purchase?section=Procurement"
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
              Suppliers/Vendors
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 hidden">
              Add and manage supplier master data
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
                        handleBulkUpload();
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
                          Upload Excel or CSV file with suppliers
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
                        exportSuppliersExcel();
                      }}
                      className="w-full flex items-center gap-3 p-3 text-left rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-brand-500/50 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-all group active:scale-[0.99]"
                    >
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-brand-700 dark:text-brand-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <Download className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 group-hover:text-brand-700 dark:group-hover:text-brand-300">
                          Export Suppliers (Excel)
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Export all suppliers into an Excel workbook
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
          <Link
            to="/purchase/suppliers/new"
            className="btn btn-primary inline-flex items-center gap-2"
          >
            + New Supplier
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
            label: "Active Suppliers",
            val: suppliers.filter(
              (s) =>
                s.is_active !== "N" &&
                s.is_active !== 0 &&
                s.is_active !== "0",
            ).length,
            icon: <UserCheck size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 dark:bg-sky-500",
          },
          {
            label: "Total Vendors",
            val: suppliers.length,
            icon: <Building2 size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700",
          },
          {
            label: "Inactive Suppliers",
            val: suppliers.filter(
              (s) =>
                s.is_active === "N" ||
                s.is_active === 0 ||
                s.is_active === "0",
            ).length,
            icon: <Users size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500",
          },
          {
            label: "Tax Registered",
            val: suppliers.filter((s) => s.tax_id || s.vat_no || s.tin).length,
            icon: <ShieldCheck size={20} className="stroke-[2.5]" />,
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

      <div className="card">
        <div className="card-body">
          {error ? (
            <div className="text-sm text-red-600 mb-4">{error}</div>
          ) : null}

          <div className="mb-4">
            <input
              type="text"
              placeholder="Search by code, name, phone, email..."
              className="input max-w-md"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <div className="flex justify-end mb-4">
            <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
          </div>
          <div className="overflow-x-auto">
            <table
              className={
                "table " + (viewMode === "grid" ? "table-grid-mode" : "")
              }
            >
              <thead>
                <tr>
                  <SortableHeader
                    label="Code"
                    sortKey="supplier_code"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Name"
                    sortKey="supplier_name"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Phone"
                    sortKey="phone"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Email"
                    sortKey="email"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Status"
                    sortKey="is_active"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <th>Actions</th>
                  <SortableHeader
                    label="Created By"
                    sortKey="created_by_name"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                  <SortableHeader
                    label="Created Date"
                    sortKey="created_at"
                    currentKey={sortKey}
                    direction={sortDir}
                    onToggle={toggle}
                  />
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan="8"
                      className="text-center py-8 text-slate-500 dark:text-slate-400"
                    >
                      Loading...
                    </td>
                  </tr>
                ) : null}

                {!loading && !filtered.length ? (
                  <tr>
                    <td
                      colSpan="8"
                      className="text-center py-8 text-slate-500 dark:text-slate-400"
                    >
                      No suppliers found
                    </td>
                  </tr>
                ) : null}

                {sortedFiltered.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium text-brand-700 dark:text-brand-300">
                      {s.supplier_code || "-"}
                    </td>
                    <td>{s.supplier_name}</td>
                    <td>{s.phone || "-"}</td>
                    <td>{s.email || "-"}</td>
                    <td>
                      <span
                        className={`badge ${
                          s.is_active ? "badge-success" : "badge-error"
                        }`}
                      >
                        {s.is_active ? "ACTIVE" : "INACTIVE"}
                      </span>
                    </td>
                    <td>
                      <Link
                        to={`/purchase/suppliers/${s.id}?mode=view`}
                        className={`text-brand hover:text-brand-700 text-sm font-medium ${
                          !canPerformAction("purchase:suppliers", "view")
                            ? "invisible pointer-events-none"
                            : ""
                        }`}
                      >
                        View
                      </Link>
                      <Link
                        to={`/purchase/suppliers/${s.id}?mode=edit`}
                        className={`text-blue-600 hover:text-blue-700 text-sm font-medium ml-2 ${
                          !canPerformAction("purchase:suppliers", "edit")
                            ? "invisible pointer-events-none"
                            : ""
                        }`}
                      >
                        Edit
                      </Link>
                    </td>
                    <td>{s.created_by_name || "-"}</td>
                    <td>
                      {s.created_at
                        ? new Date(s.created_at).toLocaleDateString()
                        : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
                <div className="min-w-[900px]">
                  <table className="table w-full">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Code</th>
                        <th>Supplier Name</th>
                        <th>Type</th>
                        <th>Contact</th>
                        <th>Email</th>
                        <th>Phone</th>
                        <th>City</th>
                        <th>State</th>
                        <th>Country</th>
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
                          <td>{r.preview.supplier_code || "(Auto)"}</td>
                          <td className="font-medium">
                            {r.preview.supplier_name || "-"}
                          </td>
                          <td>{r.preview.supplier_type || "-"}</td>
                          <td>{r.preview.contact_person || "-"}</td>
                          <td>{r.preview.email || "-"}</td>
                          <td>{r.preview.phone || "-"}</td>
                          <td>{r.preview.city || "-"}</td>
                          <td>{r.preview.state || "-"}</td>
                          <td>{r.preview.country || "-"}</td>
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
    </div>
  );
}
