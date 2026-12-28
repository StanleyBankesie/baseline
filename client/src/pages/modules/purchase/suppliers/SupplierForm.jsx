/**
 * @fileoverview SupplierForm component.
 * Provides Supplier Setup & Configuration form with CSV/Excel template download and mass upload.
 */

import React, { useEffect, useState, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "api/client";
import * as XLSX from "xlsx";
import { useGhanaCities } from "../../../../hooks/useGhanaCities";
import { toast } from "react-toastify";
import { useDispatch } from "react-redux";
import { setRefresh } from "../../../../store/ui/refreshSlice.js";
import PhoneInput from "../../../../components/PhoneInput.jsx";
import {
  ArrowLeft,
  Building2,
  Download,
  Upload,
  Plus,
  Save,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";

const GHANA_REGIONS = [
  "Greater Accra",
  "Ashanti",
  "Central",
  "Eastern",
  "Western",
  "Western North",
  "Volta",
  "Oti",
  "Northern",
  "Savannah",
  "North East",
  "Upper East",
  "Upper West",
  "Bono",
  "Bono East",
  "Ahafo",
];

const INITIAL_FORM_DATA = {
  supplier_code: "",
  supplier_name: "",
  contact_person: "",
  email: "",
  phone: "",
  address: "",
  payment_terms: "",
  is_active: true,
  supplier_type: "LOCAL",
  service_contractor: false,
  tax_id: "",
  business_reg_no: "",
  industry: "",
  website: "",
  city: "",
  state: "",
  country: "Ghana",
  currency_id: "",
  expense_account_id: "",
  credit_limit: "",
};

function csvEscape(val) {
  const s = String(val ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export default function SupplierForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = !id || id === "new";
  const fileInputRef = useRef(null);
  const dispatch = useDispatch();
  const { cities: ghanaCities } = useGhanaCities();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [currencies, setCurrencies] = useState([]);
  const [countries, setCountries] = useState([]);
  const [supplierTypes, setSupplierTypes] = useState([]);
  const [cityOptions, setCityOptions] = useState([]);
  const [expenseAccounts, setExpenseAccounts] = useState([]);
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);

  useEffect(() => {
    if (isNew) return;

    let mounted = true;
    setLoading(true);
    setError("");

    api
      .get(`/purchase/suppliers/${id}`)
      .then((res) => {
        if (!mounted) return;
        const s = res.data?.item;
        if (!s) return;
        setFormData((prev) => ({
          ...prev,
          supplier_code: s.supplier_code || "",
          supplier_name: s.supplier_name || "",
          contact_person: s.contact_person || "",
          email: s.email || "",
          phone: s.phone || "",
          address: s.address || "",
          city: s.city || "",
          state: s.state || "",
          country: s.country || "Ghana",
          tax_id: s.tax_id || "",
          industry: s.industry || "",
          website: s.website || "",
          credit_limit: s.credit_limit ?? "",
          payment_terms: s.payment_terms || "",
          is_active: Boolean(s.is_active),
          supplier_type: s.supplier_type || prev.supplier_type || "LOCAL",
          currency_id: s.currency_id ? String(s.currency_id) : "",
          expense_account_id: s.expense_account_id ? String(s.expense_account_id) : "",
          service_contractor:
            String(s.service_contractor || "").toUpperCase() === "Y",
        }));
      })
      .catch((e) => {
        if (!mounted) return;
        setError(e?.response?.data?.message || "Failed to load supplier");
      })
      .finally(() => {
        if (!mounted) return;
        setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [id, isNew]);

  useEffect(() => {
    if (!isNew) return;

    const fetchNextCode = async () => {
      try {
        const res = await api.get("/purchase/suppliers/next-code");
        if (res.data?.code) {
          setFormData((prev) => ({ ...prev, supplier_code: res.data.code }));
          return;
        }
      } catch (err) {
        console.error("Failed to fetch next supplier code", err);
      }
      try {
        const resSup = await api.get("/purchase/suppliers");
        const supItems = Array.isArray(resSup.data?.items)
          ? resSup.data.items
          : [];
        const resAcc = await api.get("/finance/accounts", {
          params: { search: "SU-" },
        });
        const accItems = Array.isArray(resAcc.data?.items)
          ? resAcc.data.items
          : [];
        let max = 0;
        for (const s of supItems) {
          const m = String(s.supplier_code || "").match(/^SU-(\d{6})$/);
          if (m) {
            const n = Number(m[1]);
            if (Number.isFinite(n) && n > max) max = n;
          }
        }
        for (const a of accItems) {
          const m = String(a.code || "").match(/^SU-(\d{6})$/);
          if (m) {
            const n = Number(m[1]);
            if (Number.isFinite(n) && n > max) max = n;
          }
        }
        const code = `SU-${String(max + 1).padStart(6, "0")}`;
        setFormData((prev) => ({ ...prev, supplier_code: code }));
      } catch {}
    };

    fetchNextCode();
  }, [isNew]);

  useEffect(() => {
    const fetchCurrencies = async () => {
      try {
        const response = await api.get("/finance/currencies");
        const arr = Array.isArray(response.data?.items)
          ? response.data.items
          : [];
        setCurrencies(arr);
        const defaultCurrency =
          arr.find((c) => Number(c.is_base) === 1) ||
          arr.find(
            (c) =>
              String(c.code || c.currency_code || "").toUpperCase() === "GHS",
          ) ||
          arr.find((c) =>
            /ghana|cedi/i.test(String(c.name || c.currency_name || "")),
          );
        if (defaultCurrency) {
          setFormData((p) => ({
            ...p,
            currency_id: p.currency_id || String(defaultCurrency.id || ""),
          }));
        }
      } catch (err) {
        console.error("Failed to fetch currencies", err);
      }
    };

    const fetchExpenseAccounts = async () => {
      try {
        const response = await api.get("/finance/expense-accounts");
        const arr = Array.isArray(response.data?.items)
          ? response.data.items
          : [];
        setExpenseAccounts(arr);
      } catch (err) {
        console.error("Failed to fetch expense accounts", err);
      }
    };

    const fetchCountries = async () => {
      try {
        const resp = await fetch(
          "https://countriesnow.space/api/v0.1/countries/iso",
        ).catch(() => null);
        if (resp && resp.ok) {
          const json = await resp.json().catch(() => null);
          if (!json?.error && Array.isArray(json?.data) && json.data.length > 0) {
            const list = json.data
              .map((c) => String(c?.name || "").trim())
              .filter(Boolean)
              .sort((a, b) => a.localeCompare(b));
            if (list.length > 0) {
              setCountries(list);
              return;
            }
          }
        }
      } catch (_) {}
      try {
        const resp = await fetch(
          "https://raw.githubusercontent.com/mledoze/countries/master/countries.json",
        ).catch(() => null);
        if (resp && resp.ok) {
          const data = await resp.json().catch(() => null);
          if (Array.isArray(data) && data.length > 0) {
            const list = data
              .map((c) => String(c?.name?.common || c?.name?.official || "").trim())
              .filter(Boolean)
              .sort((a, b) => a.localeCompare(b));
            if (list.length > 0) {
              setCountries(list);
              return;
            }
          }
        }
      } catch (err) {
        console.error("Failed to fetch countries", err);
      }
    };

    const fetchSupplierTypes = async () => {
      try {
        const res = await api.get("/purchase/supplier-types");
        const items = Array.isArray(res.data?.items) ? res.data.items : [];
        const activeNames = items
          .filter((st) => st.is_active !== 0 && st.is_active !== false)
          .map((st) => String(st.name || "").trim())
          .filter(Boolean);
        setSupplierTypes(activeNames);
      } catch (err) {
        console.error("Failed to fetch supplier types", err);
      }
    };

    const fetchCities = async () => {
      try {
        const res = await api.get("/sales/cities");
        const items = Array.isArray(res.data?.items) ? res.data.items : [];
        const activeNames = items
          .filter((c) => c.is_active !== 0 && c.is_active !== false)
          .map((c) => String(c.city_name || "").trim())
          .filter(Boolean);
        setCityOptions(activeNames);
      } catch (err) {
        console.error("Failed to fetch cities", err);
      }
    };

    fetchCurrencies();
    fetchExpenseAccounts();
    fetchCountries();
    fetchSupplierTypes();
    fetchCities();
  }, []);

  // Set default expense/purchase account when expense accounts are loaded
  useEffect(() => {
    if (formData.expense_account_id || !expenseAccounts.length) return;

    if (formData.service_contractor) {
      const serviceAccount = expenseAccounts.find(
        (a) =>
          String(a.name || "").toLowerCase() === "service account" ||
          String(a.account_name || "").toLowerCase() === "service account" ||
          String(a.name || "").toLowerCase().includes("service account"),
      );
      if (serviceAccount?.id) {
        setFormData((prev) => ({
          ...prev,
          expense_account_id: String(serviceAccount.id),
        }));
        return;
      }
    }

    const purchaseAccount =
      expenseAccounts.find(
        (a) =>
          String(a.name || "").toLowerCase() === "purchase account" ||
          String(a.account_name || "").toLowerCase() === "purchase account",
      ) ||
      expenseAccounts.find(
        (a) =>
          a.name?.toLowerCase().includes("purchase") ||
          a.account_name?.toLowerCase().includes("purchase"),
      ) ||
      expenseAccounts[0];

    if (purchaseAccount?.id) {
      setFormData((prev) => ({
        ...prev,
        expense_account_id: prev.expense_account_id || String(purchaseAccount.id),
      }));
    }
  }, [expenseAccounts, formData.expense_account_id, formData.service_contractor]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === "service_contractor") {
      const isContractor = checked;
      setFormData((prev) => {
        let newExpId = prev.expense_account_id;
        if (isContractor) {
          const sAcc = expenseAccounts.find((a) =>
            String(a.name || "").toLowerCase().includes("service account"),
          );
          if (sAcc?.id) newExpId = String(sAcc.id);
        } else {
          const pAcc = expenseAccounts.find((a) =>
            String(a.name || "").toLowerCase().includes("purchase"),
          );
          if (pAcc?.id) newExpId = String(pAcc.id);
        }
        return {
          ...prev,
          service_contractor: isContractor,
          expense_account_id: newExpId,
        };
      });
      return;
    }
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        supplier_code: formData.supplier_code || null,
        supplier_name: formData.supplier_name || null,
        contact_person: formData.contact_person || null,
        email: formData.email || null,
        phone: formData.phone || null,
        address: formData.address || null,
        city: formData.city || null,
        state: formData.state || null,
        country: formData.country || null,
        tax_id: formData.tax_id || null,
        industry: formData.industry || null,
        website: formData.website || null,
        credit_limit:
          formData.credit_limit === "" || formData.credit_limit === null
            ? null
            : Number(formData.credit_limit),
        payment_terms: formData.payment_terms || null,
        is_active: Boolean(formData.is_active),
        supplier_type: formData.supplier_type || "LOCAL",
        currency_id:
          formData.currency_id === undefined ||
          formData.currency_id === null ||
          formData.currency_id === ""
            ? null
            : Number(formData.currency_id || 0) || null,
        expense_account_id:
          formData.expense_account_id === undefined ||
          formData.expense_account_id === null ||
          formData.expense_account_id === ""
            ? null
            : Number(formData.expense_account_id || 0) || null,
        service_contractor: formData.service_contractor ? "Y" : "N",
      };

      if (isNew) {
        const res = await api.post("/purchase/suppliers", payload);
        const createdId = res?.data?.id || res?.data?.item?.id || null;
        dispatch(setRefresh({ key: "suppliers", id: createdId || null }));
        toast.success("Supplier saved successfully");
        navigate("/purchase/suppliers", {
          state: {
            afterSave: {
              entity: "suppliers",
              id: createdId || null,
              ts: Date.now(),
            },
          },
          replace: true,
        });
      } else {
        const res = await api.put(`/purchase/suppliers/${id}`, payload);
        const updatedId = res?.data?.id || res?.data?.item?.id || id;
        dispatch(setRefresh({ key: "suppliers", id: updatedId || null }));
        toast.success("Supplier updated successfully");
        navigate("/purchase/suppliers", {
          state: {
            afterSave: {
              entity: "suppliers",
              id: updatedId || null,
              ts: Date.now(),
            },
          },
          replace: true,
        });
      }
      setSuccess("Supplier saved successfully!");
    } catch (e2) {
      const msg = e2?.response?.data?.message || "Failed to save supplier";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  // Download template containing every field present on the Supplier Setup form
  const handleDownloadTemplate = () => {
    const defaultExpAcc = expenseAccounts.find(
      (a) => String(a.id) === String(formData.expense_account_id),
    );
    const defaultCurr = currencies.find(
      (c) => String(c.id) === String(formData.currency_id),
    );

    const headers = [
      "supplier_name",
      "supplier_code",
      "supplier_type",
      "service_contractor",
      "tax_id",
      "industry",
      "website",
      "address",
      "city",
      "state",
      "country",
      "phone",
      "email",
      "contact_person",
      "payment_terms",
      "credit_limit",
      "expense_account",
      "currency",
      "is_active",
    ];

    const sampleRow = [
      "Example Supplier Ltd",
      "",
      "LOCAL",
      "N",
      "C0012345678",
      "TRADING",
      "https://www.supplier.com",
      "123 Independence Ave",
      "Accra",
      "Greater Accra",
      "Ghana",
      "+233201234567",
      "accounts@supplier.com",
      "John Doe",
      "30",
      "50000",
      defaultExpAcc?.code || defaultExpAcc?.name || "Purchase Account",
      defaultCurr?.code || defaultCurr?.currency_code || "GHS",
      "Y",
    ];

    const csv =
      headers.map(csvEscape).join(",") +
      "\n" +
      sampleRow.map(csvEscape).join(",");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "supplier_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleMassUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError("");
    setSuccess("");

    try {
      const buf = await file.arrayBuffer();
      const workbook = XLSX.read(buf, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: "" });

      if (!rawRows.length) {
        setError("Uploaded file is empty or has no data rows.");
        return;
      }

      let successCount = 0;
      let failCount = 0;

      for (const raw of rawRows) {
        // Normalize keys to lowercase snake_case
        const rowData = {};
        for (const [k, v] of Object.entries(raw)) {
          const normKey = String(k || "")
            .trim()
            .toLowerCase()
            .replace(/\s+/g, "_");
          rowData[normKey] = typeof v === "string" ? v.trim() : v;
        }

        const supplierName = String(rowData.supplier_name || "").trim();
        if (!supplierName) {
          failCount++;
          continue;
        }

        // Resolve currency_id from currency code/name or fallback to form default
        let resolvedCurrencyId = formData.currency_id
          ? Number(formData.currency_id)
          : null;
        if (rowData.currency_id) {
          resolvedCurrencyId = Number(rowData.currency_id) || resolvedCurrencyId;
        } else if (rowData.currency) {
          const cQuery = String(rowData.currency).toLowerCase();
          const matchedCurr = currencies.find(
            (c) =>
              String(c.code || c.currency_code || "").toLowerCase() === cQuery ||
              String(c.name || c.currency_name || "").toLowerCase() === cQuery,
          );
          if (matchedCurr?.id) resolvedCurrencyId = Number(matchedCurr.id);
        }

        // Resolve expense_account_id from code/name or fallback to form default
        let resolvedExpAccId = formData.expense_account_id
          ? Number(formData.expense_account_id)
          : null;
        if (rowData.expense_account_id) {
          resolvedExpAccId = Number(rowData.expense_account_id) || resolvedExpAccId;
        } else if (rowData.expense_account) {
          const aQuery = String(rowData.expense_account).toLowerCase();
          const matchedAcc = expenseAccounts.find(
            (a) =>
              String(a.code || "").toLowerCase() === aQuery ||
              String(a.name || a.account_name || "").toLowerCase() === aQuery,
          );
          if (matchedAcc?.id) resolvedExpAccId = Number(matchedAcc.id);
        }

        const rawSvc = String(rowData.service_contractor || "N").toUpperCase();
        const isServiceContractor = ["Y", "YES", "1", "TRUE"].includes(rawSvc)
          ? "Y"
          : "N";

        const rawActive = String(rowData.is_active ?? "Y").toUpperCase();
        const isActive = !["N", "NO", "0", "FALSE"].includes(rawActive);

        const rawType = String(rowData.supplier_type || "LOCAL").toUpperCase();
        const supplierType = ["LOCAL", "IMPORT", "BOTH"].includes(rawType)
          ? rawType
          : "LOCAL";

        try {
          await api.post("/purchase/suppliers", {
            supplier_name: supplierName,
            supplier_code: rowData.supplier_code || null,
            supplier_type: supplierType,
            service_contractor: isServiceContractor,
            tax_id: rowData.tax_id || null,
            industry: rowData.industry ? String(rowData.industry).toUpperCase() : null,
            website: rowData.website || null,
            address: rowData.address || null,
            city: rowData.city || null,
            state: rowData.state || null,
            country: rowData.country || "Ghana",
            phone: rowData.phone ? String(rowData.phone) : null,
            email: rowData.email || null,
            contact_person: rowData.contact_person || null,
            payment_terms: rowData.payment_terms ? String(rowData.payment_terms) : null,
            credit_limit:
              rowData.credit_limit === "" || rowData.credit_limit === undefined
                ? null
                : Number(rowData.credit_limit) || null,
            expense_account_id: resolvedExpAccId,
            currency_id: resolvedCurrencyId,
            is_active: isActive,
          });
          successCount++;
        } catch (err) {
          console.error("Failed to upload supplier row", rowData, err);
          failCount++;
        }
      }

      const msg = `Mass upload completed. Added: ${successCount}, Failed: ${failCount}`;
      setSuccess(msg);
      if (successCount > 0) {
        toast.success(msg);
        dispatch(setRefresh({ key: "suppliers", id: null }));
      } else {
        toast.warning(msg);
      }
    } catch (err) {
      const msg = err?.message || "Failed to parse uploaded file.";
      setError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/purchase/suppliers")}
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Building2 size={24} className="text-brand-900 dark:text-brand-400" />
              {isNew ? "Supplier Setup & Configuration" : "Edit Supplier"}
            </h1>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
              Manage supplier information, contacts, and accounting configuration.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isNew && (
            <button
              type="button"
              className="btn btn-primary inline-flex items-center gap-1.5"
              onClick={() => {
                setFormData(INITIAL_FORM_DATA);
                navigate("/purchase/suppliers/new");
              }}
            >
              <Plus size={15} /> New Supplier
            </button>
          )}
        </div>
      </div>

      {/* Main Form Card */}
      <div className="card">
        <div className="card-body space-y-6">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
              <RefreshCw size={16} className="animate-spin text-brand-700" />
              Loading supplier details...
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 size={16} className="shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Section 1: Supplier Information */}
            <div className="space-y-4">
              <div className="pb-2 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Supplier Information
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div>
                  <label className="label">Supplier Name *</label>
                  <input
                    type="text"
                    name="supplier_name"
                    className="input"
                    value={formData.supplier_name}
                    onChange={handleChange}
                    placeholder="Enter supplier legal name"
                    required
                  />
                </div>

                <div>
                  <label className="label">Supplier Type</label>
                  <select
                    name="supplier_type"
                    className="input"
                    value={formData.supplier_type || (supplierTypes[0] || "LOCAL")}
                    onChange={handleChange}
                  >
                    {(() => {
                      const baseOptions =
                        supplierTypes.length > 0
                          ? supplierTypes
                          : ["LOCAL", "IMPORT", "BOTH"];
                      const currentVal = String(formData.supplier_type || "").trim();
                      const options =
                        currentVal && !baseOptions.includes(currentVal)
                          ? [currentVal, ...baseOptions]
                          : baseOptions;
                      return options.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ));
                    })()}
                  </select>
                </div>

                <div className="flex items-center gap-2.5 h-10">
                  <input
                    id="svc_contractor"
                    type="checkbox"
                    name="service_contractor"
                    checked={formData.service_contractor}
                    onChange={handleChange}
                    className="w-4 h-4 rounded border-slate-300 text-brand-900 focus:ring-brand-900"
                  />
                  <label
                    htmlFor="svc_contractor"
                    className="text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    Service Contractor
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="label">Tax Registration Number</label>
                  <input
                    type="text"
                    name="tax_id"
                    className="input"
                    value={formData.tax_id}
                    onChange={handleChange}
                    placeholder="TIN / VAT number"
                  />
                </div>

                <div>
                  <label className="label">Industry</label>
                  <select
                    name="industry"
                    className="input"
                    value={formData.industry}
                    onChange={handleChange}
                  >
                    <option value="">-- Select Industry --</option>
                    <option value="MANUFACTURING">Manufacturing</option>
                    <option value="TRADING">Trading</option>
                    <option value="SERVICES">Services</option>
                  </select>
                </div>

                <div>
                  <label className="label">Website</label>
                  <input
                    type="url"
                    name="website"
                    className="input"
                    value={formData.website}
                    onChange={handleChange}
                    placeholder="https://www.supplier.com"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Address & Contact */}
            <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="pb-2 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Address & Contact
                </h2>
              </div>

              <div>
                <label className="label">Address</label>
                <textarea
                  name="address"
                  rows={2}
                  className="input w-full"
                  value={formData.address}
                  onChange={handleChange}
                  placeholder="Street address"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="label">City</label>
                  <input
                    type="text"
                    name="city"
                    list="ghana-cities"
                    className="input"
                    value={formData.city}
                    onChange={handleChange}
                    placeholder="e.g. Accra"
                  />
                  <datalist id="ghana-cities">
                    {(cityOptions.length > 0 ? cityOptions : ghanaCities).map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="label">State / Region</label>
                  <input
                    name="state"
                    list="ghana-regions"
                    className="input"
                    value={formData.state}
                    onChange={handleChange}
                    placeholder="e.g. Greater Accra"
                  />
                  <datalist id="ghana-regions">
                    {GHANA_REGIONS.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="label">Country</label>
                  <input
                    name="country"
                    list="world-countries"
                    className="input"
                    value={formData.country}
                    onChange={handleChange}
                  />
                  <datalist id="world-countries">
                    {countries.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="label">Phone</label>
                  <PhoneInput
                    className="w-full"
                    value={formData.phone}
                    onChange={(v) => setFormData((p) => ({ ...p, phone: v }))}
                  />
                </div>

                <div>
                  <label className="label">Email</label>
                  <input
                    type="email"
                    name="email"
                    className="input"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="accounts@supplier.com"
                  />
                </div>

                <div>
                  <label className="label">Contact Person (Primary)</label>
                  <input
                    type="text"
                    name="contact_person"
                    className="input"
                    value={formData.contact_person}
                    onChange={handleChange}
                    placeholder="Primary contact full name"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Financial & Accounting */}
            <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="pb-2 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Financial & Accounting
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="label">Payment Terms (Days)</label>
                  <input
                    type="text"
                    name="payment_terms"
                    className="input"
                    value={formData.payment_terms}
                    onChange={handleChange}
                    placeholder="e.g. 30"
                  />
                </div>

                <div>
                  <label className="label">Credit Limit</label>
                  <input
                    type="number"
                    name="credit_limit"
                    className="input"
                    value={formData.credit_limit}
                    onChange={handleChange}
                    placeholder="0.00"
                  />
                </div>

                <div>
                  <label className="label">Expense Account *</label>
                  <select
                    name="expense_account_id"
                    className="input"
                    value={formData.expense_account_id ? String(formData.expense_account_id) : ""}
                    onChange={handleChange}
                    required
                  >
                    <option value="">-- Select Expense Account --</option>
                    {expenseAccounts.map((a) => (
                      <option key={a.id} value={String(a.id)}>
                        {a.code ? `${a.code} - ` : ""}
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label">Default Currency *</label>
                  <select
                    name="currency_id"
                    className="input"
                    value={formData.currency_id}
                    onChange={handleChange}
                    required
                  >
                    <option value="">-- Select Currency --</option>
                    {currencies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {(c.code || c.currency_code) +
                          " - " +
                          (c.name || c.currency_name || "")}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Section 4: Status */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <label
                htmlFor="is_active"
                className="inline-flex items-center gap-2.5 cursor-pointer"
              >
                <input
                  type="checkbox"
                  id="is_active"
                  name="is_active"
                  checked={formData.is_active}
                  onChange={handleChange}
                  className="w-4 h-4 rounded border-slate-300 text-brand-900 focus:ring-brand-900"
                />
                <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Active Supplier
                </span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate("/purchase/suppliers")}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary inline-flex items-center gap-1.5"
                  disabled={saving}
                >
                  <Save size={15} />
                  {saving ? "Saving..." : "Save Supplier"}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
