import MobileMovingCarousel from "@/components/MobileMovingCarousel";
/**
 * @fileoverview CustomerList component.
 * Provides functionality for CustomerList.
 */

import React, { useState, useEffect } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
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
import { useAuth } from "../../../../auth/AuthContext.jsx";
import { usePermission } from "../../../../auth/PermissionContext.jsx";
import { useDispatch, useSelector } from "react-redux";
import { fetchCustomers } from "../../../../modules/customers/customerSlice.js";
import {
  selectAllCustomers,
  selectCustomersLoading,
  selectCustomersError,
  makeSelectCustomersBySearch,
} from "../../../../modules/customers/customerSelectors.js";
import { useAfterSaveRefresh } from "../../../../hooks/useAfterSaveRefresh.js";
import useSort from "@/hooks/useSort.js";
import SortableHeader from "@/components/SortableHeader.jsx";
import { useViewMode } from "@/hooks/useViewMode";
import ViewToggle from "@/components/ViewToggle";
import { Button } from "@/components/ui";
import {
  UserCheck,
  Users,
  UserX,
  Building2,
  ArrowLeft,
  Layers,
  ChevronDown,
  Upload,
  FileSpreadsheet,
  Download,
  X,
} from "lucide-react";

/**
 * CustomerList component
 *
 * @returns {JSX.Element} The rendered component
 */
export default function CustomerList() {
  const [viewMode, setViewMode] = useViewMode();
  const navigate = useNavigate();
  const location = useLocation();
  const fileInputRef = React.useRef(null);
  const dispatch = useDispatch();
  const reduxLoading = useSelector(selectCustomersLoading) === "pending";
  const reduxError = useSelector(selectCustomersError) || "";
  const allCustomers = useSelector(selectAllCustomers);
  const [customers, setCustomers] = useState([]);
  const [localLoading, setLocalLoading] = useState(false);
  const loading = localLoading || reduxLoading;
  const [fetchError, setFetchError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [showBulkDelete, setShowBulkDelete] = useState(false);
  const [bulkDeleteRaw, setBulkDeleteRaw] = useState("");
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkForce, setBulkForce] = useState(false);
  const [bulkCascade, setBulkCascade] = useState(false);
  const [bulkCleanupFinance, setBulkCleanupFinance] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const { hasAccess, scope } = useAuth();
  const { canPerformAction } = usePermission();
  const [branchOnly, setBranchOnly] = useState(false);
  const [showInactive, setShowInactive] = useState(false);
  const [showBulkOps, setShowBulkOps] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewRows, setPreviewRows] = useState([]);
  const [uploading, setUploading] = useState(false);

  const loadCustomers = React.useCallback(async () => {
    try {
      setLocalLoading(true);
      setFetchError("");
      const res = await api.get("/sales/customers", {
        params: { active: !showInactive },
        __skipWarmCache: true,
      });
      const items = Array.isArray(res.data?.items)
        ? res.data.items
        : Array.isArray(res.data)
          ? res.data
          : [];
      setCustomers(items);
      dispatch({ type: "customers/fetchAll/fulfilled", payload: { items, skipped: false } });
    } catch (err) {
      console.error("Error loading customers:", err);
      const msg = err?.response?.data?.message || err?.message || "Failed to load customers";
      setFetchError(msg);
    } finally {
      setLocalLoading(false);
    }
  }, [dispatch, showInactive]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  // Show success message from navigation state
  useEffect(() => {
    const message = location.state?.afterSave?.message;
    if (message) {
      setSuccessMessage(message);
      // Clear success message after 3 seconds
      const timer = setTimeout(() => setSuccessMessage(""), 3000);
      // Clear location state
      window.history.replaceState({}, document.title);
      return () => clearTimeout(timer);
    }
  }, [location.state]);

  useAfterSaveRefresh("customers", loadCustomers);

  const refresh = () => loadCustomers();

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
      const dataRows = aoa.slice(1).filter(
        (row) =>
          Array.isArray(row) &&
          row.some((cell) => String(cell ?? "").trim() !== ""),
      );

      if (dataRows.length === 0) {
        toast.error("No non-empty customer rows found in the file.");
        return;
      }

      let priceTypes = [];
      let currencies = [];
      let customerTypes = [];
      let zones = [];
      try {
        const [ptRes, curRes, ctRes, zoneRes] = await Promise.all([
          api.get("/sales/price-types").catch(() => ({ data: { items: [] } })),
          api.get("/finance/currencies").catch(() => ({ data: { items: [] } })),
          api.get("/sales/customer-types").catch(() => ({ data: { items: [] } })),
          api.get("/sales/zones").catch(() => ({ data: { items: [] } })),
        ]);
        priceTypes = Array.isArray(ptRes?.data?.items) ? ptRes.data.items : [];
        currencies = Array.isArray(curRes?.data?.items) ? curRes.data.items : [];
        customerTypes = (Array.isArray(ctRes?.data?.items) ? ctRes.data.items : [])
          .filter((ct) => ct.is_active !== 0 && ct.is_active !== false)
          .map((ct) => String(ct.name || "").trim())
          .filter(Boolean);
        zones = (Array.isArray(zoneRes?.data?.items) ? zoneRes.data.items : [])
          .filter((z) => z.is_active !== 0 && z.is_active !== false)
          .map((z) => String(z.zone_name || "").trim())
          .filter(Boolean);
      } catch {
        // ignore lookup failures
      }

      const existingCodes = new Set(
        (Array.isArray(customers) ? customers : [])
          .map((c) => String(c.customer_code || "").trim().toUpperCase())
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

        const customer_code = getVal(rowObj, ["CUSTOMER_CODE", "CODE"]);
        const customer_name = getVal(rowObj, ["CUSTOMER_NAME", "NAME"]);
        const customerTypeRaw = getVal(rowObj, ["CUSTOMER_TYPE", "TYPE"]);
        let customer_type = customerTypeRaw || (customerTypes[0] || "Individual");
        const priceTypeRaw = getVal(rowObj, [
          "PRICE_TYPE",
          "PRICE_TYPE_NAME",
          "PRICE_TYPE_ID",
        ]);
        const contact_person = getVal(rowObj, ["CONTACT_PERSON", "CONTACT"]);
        const email = getVal(rowObj, ["EMAIL", "EMAIL_ADDRESS"]);
        const phone = getVal(rowObj, ["PHONE", "TELEPHONE", "PHONE_NUMBER"]);
        const mobile = getVal(rowObj, ["MOBILE", "MOBILE_NUMBER"]);
        const address = getVal(rowObj, ["ADDRESS", "STREET_ADDRESS"]);
        const city = getVal(rowObj, ["CITY"]);
        const state = getVal(rowObj, ["STATE", "REGION"]);
        const zoneRaw = getVal(rowObj, ["ZONE"]);
        let zone = zoneRaw;
        const country = getVal(rowObj, ["COUNTRY"]);
        const currencyRaw = getVal(rowObj, [
          "CURRENCY",
          "CURRENCY_CODE",
          "CURRENCY_ID",
        ]);
        const creditLimitRaw = getVal(rowObj, ["CREDIT_LIMIT"]);
        const enforceRaw = getVal(rowObj, ["ENFORCE_CREDIT_LIMIT"]);
        const payment_terms = getVal(rowObj, ["PAYMENT_TERMS"]) || "Net 30";
        const statusRaw = getVal(rowObj, ["STATUS", "IS_ACTIVE"]);

        const errors = [];
        if (!customer_name) {
          errors.push("Customer name is required");
        }

        if (customerTypeRaw && customerTypes.length > 0) {
          const matchedCt = customerTypes.find(
            (ct) => ct.toLowerCase() === customerTypeRaw.toLowerCase(),
          );
          if (matchedCt) {
            customer_type = matchedCt;
          } else {
            errors.push(`Unknown customer type "${customerTypeRaw}"`);
          }
        }

        if (zoneRaw && zones.length > 0) {
          const matchedZone = zones.find(
            (z) => z.toLowerCase() === zoneRaw.toLowerCase(),
          );
          if (matchedZone) {
            zone = matchedZone;
          } else {
            errors.push(`Unknown zone "${zoneRaw}"`);
          }
        }

        if (customer_code) {
          const upperCode = customer_code.toUpperCase();
          if (existingCodes.has(upperCode)) {
            errors.push(`Code "${customer_code}" already exists`);
          } else if (seenCodesInFile.has(upperCode)) {
            errors.push(`Duplicate code "${customer_code}" in file`);
          }
          seenCodesInFile.add(upperCode);
        }

        let price_type_id = null;
        let price_type_label = priceTypeRaw;
        if (priceTypeRaw) {
          const matchedPt = priceTypes.find(
            (pt) =>
              String(pt.id) === priceTypeRaw ||
              String(pt.name || "").trim().toLowerCase() ===
                priceTypeRaw.toLowerCase(),
          );
          if (matchedPt) {
            price_type_id = matchedPt.id;
            price_type_label = matchedPt.name;
          } else if (priceTypes.length > 0) {
            errors.push(`Unknown price type "${priceTypeRaw}"`);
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

        let credit_limit = 0;
        if (creditLimitRaw !== "") {
          const parsedLimit = Number(String(creditLimitRaw).replace(/,/g, ""));
          if (!Number.isFinite(parsedLimit) || parsedLimit < 0) {
            errors.push("Invalid credit limit");
          } else {
            credit_limit = parsedLimit;
          }
        }

        const enforce_credit_limit =
          enforceRaw !== ""
            ? parseBooleanFlag(enforceRaw, false)
            : credit_limit > 0;
        const is_active =
          statusRaw !== "" ? parseBooleanFlag(statusRaw, true) : true;

        return {
          index: idx + 1,
          valid: errors.length === 0,
          errors,
          payload: {
            customer_code: customer_code || undefined,
            customer_name,
            customer_type,
            price_type_id,
            contact_person: contact_person || undefined,
            email: email || undefined,
            phone: phone || undefined,
            mobile: mobile || undefined,
            address: address || undefined,
            city: city || undefined,
            state: state || undefined,
            zone: zone || undefined,
            country: country || undefined,
            currency_id,
            credit_limit,
            enforce_credit_limit,
            payment_terms,
            is_active,
          },
          preview: {
            customer_code,
            customer_name,
            customer_type,
            price_type_label,
            contact_person,
            email,
            phone,
            currency_label,
            credit_limit,
            status: is_active ? "ACTIVE" : "INACTIVE",
          },
        };
      });

      setPreviewRows(parsed);
      setPreviewOpen(true);
    } catch (err) {
      console.error("Error parsing customer upload file:", err);
      toast.error(err?.message || "Failed to parse the uploaded file");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const confirmUpload = async () => {
    const validRows = previewRows.filter((r) => r.valid);
    if (validRows.length === 0) {
      toast.error("No valid customer rows to upload.");
      return;
    }

    setUploading(true);
    let successCount = 0;
    let failCount = 0;
    const failureMessages = [];

    try {
      for (const row of validRows) {
        try {
          await api.post("/sales/customers", row.payload);
          successCount += 1;
        } catch (err) {
          failCount += 1;
          const msg =
            err?.response?.data?.message ||
            err?.message ||
            "Failed to create customer";
          failureMessages.push(`Row ${row.index}: ${msg}`);
        }
      }

      if (successCount > 0) {
        toast.success(
          `Uploaded ${successCount} customer${successCount === 1 ? "" : "s"} successfully${
            failCount > 0 ? ` (${failCount} failed)` : ""
          }`,
        );
        setPreviewOpen(false);
        setPreviewRows([]);
        refresh();
      } else {
        toast.error(failureMessages[0] || "Failed to upload customers");
      }
    } finally {
      setUploading(false);
    }
  };

  const downloadTemplateExcel = async () => {
    try {
      let customerTypes = [];
      let priceTypes = [];
      let currencies = [];
      let zones = [];
      let ghanaCities = [];
      const ghanaRegions = GHANA_REGIONS;
      let countries = [];

      try {
        const [
          ctRes,
          ptRes,
          curRes,
          zoneRes,
          citiesList,
          countriesList,
        ] = await Promise.all([
          api.get("/sales/customer-types").catch(() => ({ data: { items: [] } })),
          api.get("/sales/price-types").catch(() => ({ data: { items: [] } })),
          api.get("/finance/currencies").catch(() => ({ data: { items: [] } })),
          api.get("/sales/zones").catch(() => ({ data: { items: [] } })),
          fetchGhanaCities(api),
          fetchWorldCountries(),
        ]);
        customerTypes = (
          Array.isArray(ctRes?.data?.items) ? ctRes.data.items : []
        )
          .filter((ct) => ct.is_active !== 0 && ct.is_active !== false)
          .map((ct) => String(ct.name || "").trim())
          .filter(Boolean);
        priceTypes = (Array.isArray(ptRes?.data?.items) ? ptRes.data.items : [])
          .filter((p) => p.is_active !== 0 && p.is_active !== false)
          .map((p) => String(p.name || "").trim())
          .filter(Boolean);
        currencies = (
          Array.isArray(curRes?.data?.items) ? curRes.data.items : []
        )
          .map((c) => String(c.code || c.currency_code || "").trim())
          .filter(Boolean);
        zones = (Array.isArray(zoneRes?.data?.items) ? zoneRes.data.items : [])
          .filter((z) => z.is_active !== 0 && z.is_active !== false)
          .map((z) => String(z.zone_name || "").trim())
          .filter(Boolean);
        ghanaCities = Array.isArray(citiesList) ? citiesList : [];
        countries = Array.isArray(countriesList) ? countriesList : [];
      } catch {
        ghanaCities = await fetchGhanaCities(null);
        countries = await fetchWorldCountries();
      }

      if (!customerTypes.length) {
        customerTypes = ["Individual", "Business"];
      }
      if (!currencies.length) {
        currencies = ["GHS", "USD", "EUR", "GBP"];
      }

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("CustomersTemplate");

      const lookupSheet = workbook.addWorksheet("LookupData");
      lookupSheet.getCell("A1").value = "CUSTOMER_TYPE";
      lookupSheet.getCell("B1").value = "PRICE_TYPE";
      lookupSheet.getCell("C1").value = "CURRENCY";
      lookupSheet.getCell("D1").value = "ZONE";
      lookupSheet.getCell("E1").value = "STATE";
      lookupSheet.getCell("F1").value = "COUNTRY";
      lookupSheet.getCell("G1").value = "CITY";

      customerTypes.forEach((t, idx) => {
        lookupSheet.getCell(`A${idx + 2}`).value = t;
      });
      priceTypes.forEach((p, idx) => {
        lookupSheet.getCell(`B${idx + 2}`).value = p;
      });
      currencies.forEach((c, idx) => {
        lookupSheet.getCell(`C${idx + 2}`).value = c;
      });
      zones.forEach((z, idx) => {
        lookupSheet.getCell(`D${idx + 2}`).value = z;
      });
      ghanaRegions.forEach((r, idx) => {
        lookupSheet.getCell(`E${idx + 2}`).value = r;
      });
      countries.forEach((c, idx) => {
        lookupSheet.getCell(`F${idx + 2}`).value = c;
      });
      ghanaCities.forEach((c, idx) => {
        lookupSheet.getCell(`G${idx + 2}`).value = c;
      });
      lookupSheet.state = "hidden";

      worksheet.columns = [
        { header: "CUSTOMER_CODE", key: "CUSTOMER_CODE", width: 18 },
        { header: "CUSTOMER_NAME*", key: "CUSTOMER_NAME", width: 28 },
        { header: "CUSTOMER_TYPE", key: "CUSTOMER_TYPE", width: 18 },
        { header: "PRICE_TYPE", key: "PRICE_TYPE", width: 20 },
        { header: "CONTACT_PERSON", key: "CONTACT_PERSON", width: 22 },
        { header: "EMAIL", key: "EMAIL", width: 26 },
        { header: "PHONE", key: "PHONE", width: 18 },
        { header: "MOBILE", key: "MOBILE", width: 18 },
        { header: "ADDRESS", key: "ADDRESS", width: 30 },
        { header: "CITY", key: "CITY", width: 18 },
        { header: "STATE", key: "STATE", width: 20 },
        { header: "ZONE", key: "ZONE", width: 18 },
        { header: "COUNTRY", key: "COUNTRY", width: 20 },
        { header: "CURRENCY", key: "CURRENCY", width: 14 },
        { header: "CREDIT_LIMIT", key: "CREDIT_LIMIT", width: 16 },
        {
          header: "ENFORCE_CREDIT_LIMIT",
          key: "ENFORCE_CREDIT_LIMIT",
          width: 22,
        },
        { header: "PAYMENT_TERMS", key: "PAYMENT_TERMS", width: 16 },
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
        CUSTOMER_CODE: "",
        CUSTOMER_NAME: "Acme Trading Ltd",
        CUSTOMER_TYPE: customerTypes[1] || customerTypes[0] || "Business",
        PRICE_TYPE: priceTypes[0] || "",
        CONTACT_PERSON: "Jane Mensah",
        EMAIL: "accounts@acmetrading.com",
        PHONE: "+233302123456",
        MOBILE: "+233244123456",
        ADDRESS: "12 Independence Ave",
        CITY: "Accra",
        STATE:
          ghanaRegions.find((r) => /greater accra/i.test(r)) ||
          ghanaRegions[0] ||
          "Greater Accra",
        ZONE: zones[0] || "",
        COUNTRY:
          countries.find((c) => /^ghana$/i.test(c)) || countries[0] || "Ghana",
        CURRENCY: currencies[0] || "GHS",
        CREDIT_LIMIT: 10000,
        ENFORCE_CREDIT_LIMIT: "Y",
        PAYMENT_TERMS: "Net 30",
        STATUS: "ACTIVE",
      });

      worksheet.addRow({
        CUSTOMER_CODE: "",
        CUSTOMER_NAME: "Kwame Boateng",
        CUSTOMER_TYPE: customerTypes[0] || "Individual",
        PRICE_TYPE: priceTypes[0] || "",
        CONTACT_PERSON: "Kwame Boateng",
        EMAIL: "kwame.boateng@example.com",
        PHONE: "+233201234567",
        MOBILE: "+233201234567",
        ADDRESS: "45 Ring Road",
        CITY: "Kumasi",
        STATE:
          ghanaRegions.find((r) => /ashanti/i.test(r)) ||
          ghanaRegions[1] ||
          ghanaRegions[0] ||
          "Ashanti",
        ZONE: zones[0] || "",
        COUNTRY:
          countries.find((c) => /^ghana$/i.test(c)) || countries[0] || "Ghana",
        CURRENCY: currencies[0] || "GHS",
        CREDIT_LIMIT: 0,
        ENFORCE_CREDIT_LIMIT: "N",
        PAYMENT_TERMS: "Cash",
        STATUS: "ACTIVE",
      });

      const maxTypeRow = Math.max(customerTypes.length + 1, 2);
      const maxPtRow = Math.max(priceTypes.length + 1, 2);
      const maxCurRow = Math.max(currencies.length + 1, 2);
      const maxZoneRow = Math.max(zones.length + 1, 2);
      const maxStateRow = Math.max(ghanaRegions.length + 1, 2);
      const maxCountryRow = Math.max(countries.length + 1, 2);
      const maxCityRow = Math.max(ghanaCities.length + 1, 2);

      for (let r = 2; r <= 1000; r++) {
        // C: Customer Type (from Sales Setup -> Customer Types)
        worksheet.getCell(`C${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`LookupData!$A$2:$A$${maxTypeRow}`],
          showErrorMessage: true,
          errorTitle: "Invalid Customer Type",
          error: "Please select a valid Customer Type from the list.",
        };
        // D: Price Type (from Sales Setup -> Price Types)
        if (priceTypes.length > 0) {
          worksheet.getCell(`D${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$B$2:$B$${maxPtRow}`],
            showErrorMessage: true,
            errorTitle: "Invalid Price Type",
            error: "Please select a valid Price Type from the list.",
          };
        }
        // J: City (Cities of Ghana from City API)
        if (ghanaCities.length > 0) {
          worksheet.getCell(`J${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$G$2:$G$${maxCityRow}`],
            showErrorMessage: true,
            errorTitle: "Invalid City",
            error: "Please select a valid City from the list.",
          };
        }
        // K: State (Regions of Ghana from API)
        if (ghanaRegions.length > 0) {
          worksheet.getCell(`K${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$E$2:$E$${maxStateRow}`],
            showErrorMessage: true,
            errorTitle: "Invalid State / Region",
            error: "Please select a valid region from the list.",
          };
        }
        // L: Zone (from Sales Setup -> Zones)
        if (zones.length > 0) {
          worksheet.getCell(`L${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$D$2:$D$${maxZoneRow}`],
            showErrorMessage: true,
            errorTitle: "Invalid Zone",
            error: "Please select a valid Zone from the list.",
          };
        }
        // M: Country (All countries from Country API)
        if (countries.length > 0) {
          worksheet.getCell(`M${r}`).dataValidation = {
            type: "list",
            allowBlank: true,
            formulae: [`LookupData!$F$2:$F$${maxCountryRow}`],
            showErrorMessage: true,
            errorTitle: "Invalid Country",
            error: "Please select a valid Country from the list.",
          };
        }
        // N: Currency
        worksheet.getCell(`N${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: [`LookupData!$C$2:$C$${maxCurRow}`],
        };
        // P: Enforce Credit Limit
        worksheet.getCell(`P${r}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: ['"Y,N"'],
        };
        // R: Status
        worksheet.getCell(`R${r}`).dataValidation = {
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
      a.download = "customers_bulk_upload_template.xlsx";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Error downloading customer template:", err);
      toast.error(err?.response?.data?.message || "Failed to download template");
    }
  };

  const customerList = customers.length > 0
    ? customers
    : (Array.isArray(allCustomers) && allCustomers.length > 0 ? allCustomers : []);

  const filteredCustomers = React.useMemo(() => {
    const list = Array.isArray(customerList) ? customerList : [];
    const term = String(searchTerm || "").trim().toLowerCase();
    if (!term) return list;
    return list.filter((c) => {
      const code = String(c.customer_code || "").toLowerCase();
      const name = String(c.customer_name || "").toLowerCase();
      const email = String(c.email || "").toLowerCase();
      const phone = String(c.phone || c.mobile || "").toLowerCase();
      return code.includes(term) || name.includes(term) || email.includes(term) || phone.includes(term);
    });
  }, [customerList, searchTerm]);

  const branchFiltered = React.useMemo(() => {
    if (!branchOnly || !scope?.branchId || scope.branchId === "all") {
      return filteredCustomers;
    }
    return filteredCustomers.filter(
      (x) => String(x.branch_id || "") === String(scope.branchId),
    );
  }, [branchOnly, filteredCustomers, scope?.branchId]);

  const { sorted: sortedBranchFiltered, sortKey, sortDir, toggle } = useSort(branchFiltered, "created_at", "desc");

  const exportCustomersExcel = async () => {
    try {
      const exportList = Array.isArray(sortedBranchFiltered)
        ? sortedBranchFiltered
        : [];
      if (exportList.length === 0) {
        toast.info("No customers available to export");
        return;
      }

      const headers = [
        "CUSTOMER_CODE",
        "CUSTOMER_NAME",
        "CUSTOMER_TYPE",
        "PRICE_TYPE",
        "CONTACT_PERSON",
        "EMAIL",
        "PHONE",
        "MOBILE",
        "ADDRESS",
        "CITY",
        "STATE",
        "ZONE",
        "COUNTRY",
        "CREDIT_LIMIT",
        "PAYMENT_TERMS",
        "STATUS",
        "CREATED_BY",
        "CREATED_DATE",
      ];

      const rows = exportList.map((c) => [
        c.customer_code ?? "",
        c.customer_name ?? "",
        c.customer_type ?? "",
        c.price_type_name ?? "",
        c.contact_person ?? "",
        c.email ?? "",
        c.phone ?? "",
        c.mobile ?? "",
        c.address ?? "",
        c.city ?? "",
        c.state ?? "",
        c.zone ?? "",
        c.country ?? "",
        c.credit_limit ? Number(c.credit_limit).toFixed(2) : "0.00",
        c.payment_terms ?? "",
        c.is_active ? "ACTIVE" : "INACTIVE",
        c.created_by_name ?? "",
        c.created_at ? new Date(c.created_at).toLocaleDateString() : "",
      ]);

      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      autosizeWorksheetColumns(ws);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Customers");
      XLSX.writeFile(wb, "customers_export.xlsx");
      toast.success("Customers exported to Excel");
    } catch (err) {
      console.error("Error exporting customers:", err);
      toast.error(err?.response?.data?.message || "Failed to export customers");
    }
  };

  return (
    <div className="space-y-4">
      {/* Canonical List Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link to="/sales?section=Customer%20Management" className="btn btn-secondary inline-flex items-center gap-1.5">
            <ArrowLeft size={16} /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Users size={24} className="text-brand-900 dark:text-brand-400" /> Customer Setup
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 hidden">
              Manage customers and their information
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
                          Upload Excel or CSV file with customers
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
                        exportCustomersExcel();
                      }}
                      className="w-full flex items-center gap-3 p-3 text-left rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-brand-500/50 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-all group active:scale-[0.99]"
                    >
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-brand-700 dark:text-brand-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <Download className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-slate-800 dark:text-slate-200 group-hover:text-brand-700 dark:group-hover:text-brand-300">
                          Export Customers (Excel)
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Export all customers into an Excel workbook
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
          <Link to="/sales/customers/new" className="btn btn-primary inline-flex items-center gap-2">
            + New Customer
          </Link>
        </div>
      </div>

      {/* Stats Cards */}
      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-4" gapClass="gap-4">
        {[
          {
            label: "Active Customers",
            val: customers.filter((c) => c.is_active !== "N" && c.is_active !== 0 && c.is_active !== "0").length,
            icon: <UserCheck size={20} className="stroke-[2.5]" />,
            color: "bg-sky-600 dark:bg-sky-500",
          },
          {
            label: "Total Directory",
            val: customers.length,
            icon: <Users size={20} className="stroke-[2.5]" />,
            color: "bg-brand-900 dark:bg-brand-700",
          },
          {
            label: "Inactive Accounts",
            val: customers.filter((c) => c.is_active === "N" || c.is_active === 0 || c.is_active === "0").length,
            icon: <UserX size={20} className="stroke-[2.5]" />,
            color: "bg-amber-500",
          },
          {
            label: "Corporate Accounts",
            val: customers.filter((c) => c.customer_type === "CORPORATE" || c.customer_type === "COMPANY" || c.company_name).length,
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
              <div className={`p-3 rounded-full text-white ${colorClass} shadow-sm`}>
                {stat.icon}
              </div>
            </div>
          );
        })}
      </MobileMovingCarousel>

      {(fetchError || reduxError) && (
        <div className="alert alert-error">
          <span>{fetchError || reduxError}</span>
        </div>
      )}
      {(localLoading || reduxLoading) && (
        <div className="alert">
          <span>Loading customers...</span>
        </div>
      )}

      {successMessage && (
        <div className="alert alert-success">
          <span>{successMessage}</span>
        </div>
      )}

      <div className="card">
        <div className="card-body">
          <div className="mb-4 flex items-center gap-3">
            <input
              type="text"
              placeholder="Search customers..."
              className="input"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <label className="flex items-center gap-2 text-sm cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                className="checkbox checkbox-sm"
                checked={branchOnly}
                onChange={(e) => setBranchOnly(e.target.checked)}
              />
              Branch Only
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                className="checkbox checkbox-sm"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
              />
              Show Inactive
            </label>
          </div>

          <div className="flex justify-end mb-4">
            <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />
          </div>
          <div className="overflow-x-auto">
            <table className={"table " + (viewMode === "grid" ? "table-grid-mode" : "")}>
              <thead>
                <tr>
                  <SortableHeader label="Code" sortKey="customer_code" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Name" sortKey="customer_name" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Type" sortKey="customer_type" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Price Type" sortKey="price_type_name" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Contact" sortKey="contact_person" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Email/Phone" sortKey="email" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Credit Limit" sortKey="credit_limit" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Status" sortKey="is_active" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <th>Actions</th>
                  <SortableHeader label="Created By" sortKey="created_by_name" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                  <SortableHeader label="Created Date" sortKey="created_at" currentKey={sortKey} direction={sortDir} onToggle={toggle} />
                </tr>
              </thead>
              <tbody>
                {sortedBranchFiltered.map((r) => (
                  <tr key={r.id}>
                    <td className="font-medium">{r.customer_code}</td>
                    <td>
                      <div className="font-bold">{r.customer_name}</div>
                      {r.address && (
                        <div className="text-xs text-slate-500 truncate max-w-[200px]">
                          {r.address}
                        </div>
                      )}
                    </td>
                    <td>{r.customer_type || "-"}</td>
                    <td>{r.price_type_name || "-"}</td>
                    <td>{r.contact_person || "-"}</td>
                    <td>
                      <div className="text-sm">{r.email}</div>
                      <div className="text-xs text-slate-500">{r.phone}</div>
                    </td>
                    <td>
                      {r.credit_limit
                        ? `${Number(r.credit_limit).toFixed(2)}`
                        : "-"}
                    </td>
                    <td>
                      {r.is_active ? (
                        <span className="badge badge-success">Active</span>
                      ) : (
                        <span className="badge badge-error">Inactive</span>
                      )}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        <div className="min-w-[80px]">
                          <button
                            type="button"
                            className="w-full inline-flex items-center justify-center px-4 py-1.5 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors h-9"
                            onClick={() =>
                              navigate(`/sales/customers/${r.id}?mode=view`)
                            }
                          >
                            View
                          </button>
                        </div>
                        <div className="min-w-[80px]">
                          <button
                            type="button"
                            className={`w-full inline-flex items-center justify-center px-4 py-1.5 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors h-9 ${
                              !canPerformAction("sales:customers", "edit")
                                ? "invisible pointer-events-none"
                                : ""
                            }`}
                            onClick={() => navigate(`/sales/customers/${r.id}`)}
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                    </td>
                    <td>{r.created_by_name || "-"}</td>
                    <td>{r.created_at ? new Date(r.created_at).toLocaleDateString() : "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredCustomers.length === 0 && (
              <div className="text-center py-8 text-slate-600">
                No customers found
              </div>
            )}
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
                        <th>Customer Name</th>
                        <th>Type</th>
                        <th>Price Type</th>
                        <th>Contact</th>
                        <th>Email</th>
                        <th>Phone</th>
                        <th>Credit Limit</th>
                        <th>Status</th>
                        <th>Validation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.map((r) => (
                        <tr
                          key={r.index}
                          className={r.valid ? "" : "bg-red-50 dark:bg-red-950/30"}
                        >
                          <td>{r.index}</td>
                          <td>{r.preview.customer_code || "(Auto)"}</td>
                          <td className="font-medium">{r.preview.customer_name || "-"}</td>
                          <td>{r.preview.customer_type || "-"}</td>
                          <td>{r.preview.price_type_label || "-"}</td>
                          <td>{r.preview.contact_person || "-"}</td>
                          <td>{r.preview.email || "-"}</td>
                          <td>{r.preview.phone || "-"}</td>
                          <td>{Number(r.preview.credit_limit || 0).toFixed(2)}</td>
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

      {showBulkDelete && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-erp w-full max-w-lg overflow-hidden">
            <div className="p-4 bg-red-600 text-white flex justify-between items-center">
              <h2 className="text-lg font-bold">Bulk Delete Customers</h2>
              <button
                onClick={() => {
                  setShowBulkDelete(false);
                  setBulkDeleteRaw("");
                }}
                className="text-white hover:text-slate-200 text-xl font-bold"
              >
                &times;
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="text-sm text-slate-700">
                Paste names and/or codes. Raw blobs accepted; codes like C00003
                will be detected.
              </div>
              <textarea
                className="input w-full h-40"
                placeholder="Enter customer names/codes/raw data..."
                value={bulkDeleteRaw}
                onChange={(e) => setBulkDeleteRaw(e.target.value)}
              />
              <div className="text-xs text-slate-600">
                This action deletes matching customers for the current company.
              </div>
              <label className="flex items-center gap-2 text-sm mt-2">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={bulkForce}
                  onChange={(e) => setBulkForce(e.target.checked)}
                />
                <span>Force delete (temporarily disable constraints)</span>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={bulkCascade}
                  onChange={(e) => setBulkCascade(e.target.checked)}
                />
                <span>Cascade delete (remove dependent sales rows)</span>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={bulkCleanupFinance}
                  onChange={(e) => setBulkCleanupFinance(e.target.checked)}
                />
                <span>Also cleanup finance accounts</span>
              </label>
            </div>
            <div className="p-4 border-t flex justify-end gap-2 bg-gray-50">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setShowBulkDelete(false);
                  setBulkDeleteRaw("");
                }}
                disabled={bulkDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  if (!bulkDeleteRaw.trim()) {
                    alert("Enter names or codes to delete.");
                    return;
                  }
                  if (
                    !window.confirm(
                      "Are you sure you want to delete the provided customers?",
                    )
                  ) {
                    return;
                  }
                  try {
                    setBulkDeleting(true);
                    const res = await api.post("/sales/customers/bulk-delete", {
                      raw: bulkDeleteRaw,
                      force: bulkForce,
                      cascade: bulkCascade,
                      cleanup_finance: bulkCleanupFinance,
                    });
                    const a = Number(res?.data?.deletedByName || 0);
                    const b = Number(res?.data?.deletedByCode || 0);
                    const matched = Number(res?.data?.matched || 0);
                    const deleted = Number(res?.data?.deleted || a + b);
                    const msg =
                      a || b
                        ? `Deleted by name: ${a}\nDeleted by code: ${b}\nTotal: ${
                            a + b
                          }`
                        : `Matched: ${matched}\nDeleted: ${deleted}`;
                    alert(msg);
                    setShowBulkDelete(false);
                    setBulkDeleteRaw("");
                    loadCustomers();
                  } catch (err) {
                    alert(
                      err?.response?.data?.message ||
                        "Bulk delete failed. Ensure you have delete rights.",
                    );
                  } finally {
                    setBulkDeleting(false);
                  }
                }}
                disabled={bulkDeleting}
              >
                {bulkDeleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
