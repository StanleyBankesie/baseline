import React, { useEffect, useState } from "react";
import { promptUnitConversionIfApplicable } from "@/utils/unitConversionPrompt.js";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";
import { api } from "api/client";
import { filterByPrefix } from "@/utils/searchUtils.js";
import { useExchangeRate } from "@/hooks/useExchangeRate";
import { useSalesProcessFlow } from "@/hooks/useSalesProcessFlow";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Send,
  Check,
  X,
  PackageCheck,
  FilePlus,
  Receipt,
  RotateCcw,
  Printer,
  Upload,
} from "lucide-react";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

const CATEGORIES = [
  {
    value: "CUSTOMER_SALES",
    label: "Customer Sales Issue (Awaiting SO / Invoice)",
  },
  { value: "FREE_OF_CHARGE", label: "Free-of-Charge Issue" },
  { value: "PROMOTIONAL", label: "Promotional Issue" },
  { value: "SAMPLE", label: "Product Sample Issue" },
  { value: "INTERNAL_CONSUMPTION", label: "Internal Consumption" },
  { value: "CONSIGNMENT", label: "Consignment Issue" },
  { value: "OTHER", label: "Other Authorized Stock Issue" },
];

export default function SalesIssueNoteForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isNew = !id || id === "new";

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [items, setItems] = useState([]);
  const [users, setUsers] = useState([]);
  const [taxes, setTaxes] = useState([]);
  const [stockMap, setStockMap] = useState({});

  const [sinData, setSinData] = useState(null);
  const [form, setForm] = useState({
    sin_no: "",
    issue_date: new Date().toISOString().slice(0, 10),
    issue_time: new Date().toTimeString().slice(0, 5),
    customer_id: "",
    delivery_address: "",
    warehouse_id: "",
    issue_category: "CUSTOMER_SALES",
    reference_no: "",
    reason: "",
    remarks: "",
    requested_by: "",
    authorized_by: "",
    authorization_date: "",
    issued_by: "",
    received_by: "",
    recipient_contact: "",
    attachments: [],
    lines: [
      {
        item_id: "",
        uom: "PCS",
        available_stock_snapshot: 0,
        qty_requested: 1,
        qty_approved: 1,
        qty_issued: 1,
        unit_price: 0,
        remarks: "",
      },
    ],
  });

  // Modals
  const [showConvertModal, setShowConvertModal] = useState(null); // "ORDER" | "INVOICE" | null
  const [convertLines, setConvertLines] = useState([]);
  const [showReverseModal, setShowReverseModal] = useState(false);
  const [reverseReason, setReverseReason] = useState("");
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [emergencyRelease, setEmergencyRelease] = useState(false);
  const [hasApprovalWorkflow, setHasApprovalWorkflow] = useState(false);
  const [priceTypes, setPriceTypes] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [convertMeta, setConvertMeta] = useState({
    price_type: "RETAIL",
    payment_type: "CREDIT",
    currency_id: "",
    exchange_rate: 1,
  });
  const { getExchangeRate } = useExchangeRate();
  const { showConvertSinForOrder, showConvertSinForInvoice } =
    useSalesProcessFlow();

  const loadLookups = async () => {
    const [custRes, whRes, itemRes, userRes, taxRes, wfRes, ptRes, currRes] =
      await Promise.allSettled([
        api.get("/sales/customers"),
        api.get("/inventory/warehouses"),
        api.get("/inventory/items"),
        api.get("/sales/issue-notes/users"),
        api.get("/finance/tax-codes?form=SALES_ORDER"),
        api.get("/workflows"),
        api.get("/sales/price-types"),
        api.get("/finance/currencies"),
      ]);
    if (custRes.status === "fulfilled") {
      setCustomers(custRes.value.data?.items || custRes.value.data?.data || []);
    }
    if (whRes.status === "fulfilled") {
      setWarehouses(whRes.value.data?.items || whRes.value.data?.data || []);
    }
    if (itemRes.status === "fulfilled") {
      setItems(itemRes.value.data?.items || itemRes.value.data?.data || []);
    }
    if (userRes.status === "fulfilled") {
      setUsers(userRes.value.data?.items || []);
    }
    if (taxRes.status === "fulfilled") {
      const fetchedTaxes = Array.isArray(taxRes.value.data?.items)
        ? taxRes.value.data.items
        : [];
      setTaxes(
        fetchedTaxes.map((t) => ({
          value: t.id,
          label: t.name,
          rate: Number(t.rate_percent || 0),
          code: t.code,
        })),
      );
    }
    if (wfRes.status === "fulfilled") {
      const wfItems = Array.isArray(wfRes.value.data?.items)
        ? wfRes.value.data.items
        : Array.isArray(wfRes.value.data?.data)
          ? wfRes.value.data.data
          : [];
      const active = wfItems.some((w) => {
        if (Number(w.is_active) !== 1) return false;
        const route = String(w.document_route || "").trim();
        const docType = String(w.document_type || "")
          .trim()
          .toUpperCase()
          .replace(/\s+/g, "_");
        return (
          route.startsWith("/sales/issue-notes") ||
          docType === "SALES_ISSUE_NOTE" ||
          docType === "SALES_ISSUE" ||
          docType === "SIN"
        );
      });
      setHasApprovalWorkflow(active);
    }
    if (ptRes.status === "fulfilled") {
      const list = Array.isArray(ptRes.value.data?.items)
        ? ptRes.value.data.items
        : [];
      setPriceTypes(list);
      const retail = list.find(
        (pt) =>
          String(pt.name || pt.price_type || "").toUpperCase() === "RETAIL",
      );
      if (retail) {
        setConvertMeta((prev) => ({
          ...prev,
          price_type: retail.name || retail.price_type || "RETAIL",
        }));
      }
    }
    if (currRes.status === "fulfilled") {
      const arr = Array.isArray(currRes.value.data?.items)
        ? currRes.value.data.items
        : [];
      setCurrencies(arr);
      const cedi =
        arr.find(
          (c) =>
            String(c.code || c.currency_code || "").toUpperCase() === "GHS",
        ) ||
        arr.find((c) =>
          /ghana|cedi/i.test(String(c.name || c.currency_name || "")),
        ) ||
        arr[0];
      if (cedi) {
        setConvertMeta((prev) => ({
          ...prev,
          currency_id: String(cedi.id),
        }));
      }
    }
  };

  const loadSin = async () => {
    try {
      setLoading(true);
      if (isNew) {
        const nextRes = await api
          .get("/sales/issue-notes/next-no")
          .catch(() => null);
        setForm((prev) => ({
          ...prev,
          sin_no: nextRes?.data?.sin_no || "SIN-000001",
        }));
        setSinData(null);
      } else {
        const res = await api.get(`/sales/issue-notes/${id}`);
        const d = res.data;
        setSinData(d);
        setEmergencyRelease(Boolean(Number(d.emergency_release || 0)));
        setForm({
          sin_no: d.sin_no || "",
          issue_date: String(d.issue_date || "").slice(0, 10),
          issue_time: d.issue_time || "",
          customer_id: d.customer_id || "",
          delivery_address: d.delivery_address || "",
          warehouse_id: d.warehouse_id || "",
          issue_category: d.issue_category || "CUSTOMER_SALES",
          reference_no: d.reference_no || "",
          reason: d.reason || "",
          remarks: d.remarks || "",
          requested_by: d.requested_by || "",
          authorized_by: d.authorized_by || "",
          authorization_date: d.authorization_date
            ? String(d.authorization_date).slice(0, 10)
            : "",
          issued_by: d.issued_by || "",
          received_by: d.received_by || "",
          recipient_contact: d.recipient_contact || "",
          attachments: Array.isArray(d.attachments) ? d.attachments : [],
          lines: (d.lines || []).map((l) => ({
            id: l.id,
            item_id: l.item_id,
            item_code: l.item_code,
            item_name: l.item_name,
            itemQuery: l.item_name || "",
            uom: l.uom || l.master_uom || "PCS",
            available_stock_snapshot: Number(
              l.current_warehouse_stock ?? l.available_stock_snapshot ?? 0,
            ),
            qty_requested: Number(l.qty_requested || 0),
            qty_approved: Number(l.qty_approved || 0),
            qty_issued: Number(l.qty_issued || 0),
            unit_price: Number(l.unit_price || 0),
            qty_converted_so: Number(l.qty_converted_so || 0),
            qty_invoiced: Number(l.qty_invoiced || 0),
            remarks: l.remarks || "",
          })),
        });
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Failed to load Sales Issue Note",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLookups();
  }, []);

  useEffect(() => {
    loadSin();
  }, [id]);

  const fetchAvailable = async (warehouseId, itemId) => {
    if (!warehouseId || !itemId) return 0;
    try {
      const resp = await api.get(
        `/inventory/stock/available?warehouse_id=${warehouseId}&item_id=${itemId}`,
      );
      return Number(resp.data?.qty || 0);
    } catch {
      return 0;
    }
  };

  useEffect(() => {
    if (!form.warehouse_id) {
      setForm((prev) => ({
        ...prev,
        lines: prev.lines.map((l) => ({ ...l, available_stock_snapshot: 0 })),
      }));
      return;
    }
    let cancelled = false;
    (async () => {
      const updated = await Promise.all(
        (form.lines || []).map(async (l) => {
          if (!l.item_id) return l;
          const avail = await fetchAvailable(form.warehouse_id, l.item_id);
          return { ...l, available_stock_snapshot: avail };
        }),
      );
      if (!cancelled) {
        setForm((prev) => ({ ...prev, lines: updated }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [form.warehouse_id]);

  const isEditable = isNew || ["DRAFT", "REJECTED", "REVERSED"].includes(sinData?.status);
  const isPosted =
    sinData?.status === "POSTED" && Number(sinData?.is_reversed) !== 1;

  const handleCustomerChange = (cid) => {
    const c = customers.find((x) => String(x.id) === String(cid));
    setForm((prev) => ({
      ...prev,
      customer_id: cid,
      delivery_address: prev.delivery_address || c?.address || "",
    }));
  };

  const handleItemChange = async (idx, itemId) => {
    const prod = items.find((p) => String(p.id) === String(itemId));
    setForm((prev) => {
      const next = [...prev.lines];
      next[idx] = {
        ...next[idx],
        item_id: itemId,
        item_code: prod?.item_code || "",
        item_name: prod?.item_name || "",
        itemQuery: prod?.item_name || "",
        uom: String(prod?.uom || "") || "PCS",
        unit_price: Number(prod?.selling_price || 0),
        available_stock_snapshot: 0,
      };
      return { ...prev, lines: next };
    });

    if (prod) {
      promptUnitConversionIfApplicable({
        itemId: prod.id,
        item: prod,
        defaultUom: String(prod?.uom || "") || "PCS",
      }).then((conv) => {
        if (!conv) return;
        handleLineChange(idx, "qty_issued", conv.convertedQty);
        handleLineChange(idx, "uom", conv.targetUom);
      });
    }

    if (itemId) {
      api
        .post("/sales/prices/best-price", {
          product_id: itemId,
          quantity: 1,
          date: form.issue_date,
          price_type: "RETAIL",
          only_standard: true,
          ...(form.customer_id ? { customer_id: form.customer_id } : {}),
        })
        .then((res) => {
          if (res.data && res.data.price !== undefined) {
            setForm((prev) => {
              const next = [...prev.lines];
              if (next[idx] && String(next[idx].item_id) === String(itemId)) {
                const newPrice = Number(res.data.price);
                const tObj = taxes.find((t) => String(t.value) === String(next[idx].tax_id));
                const rate = tObj ? Number(tObj.rate || 0) : 0;
                const qty = Number(next[idx].qty_issued || 0);
                next[idx] = {
                  ...next[idx],
                  unit_price: newPrice,
                  tax_amount: Math.round(qty * newPrice * (rate / 100) * 100) / 100,
                };
              }
              return { ...prev, lines: next };
            });
          }
        })
        .catch(() => {});

      api
        .get(`/finance/item-tax/${itemId}`)
        .then((resp) => {
          const itemTax = resp.data?.tax;
          const matched = itemTax
            ? taxes.find((t) => String(t.value) === String(itemTax.id)) ||
              taxes.find((t) => t.code === itemTax.tax_code)
            : taxes[0];
          if (matched) {
            setForm((prev) => {
              const next = [...prev.lines];
              if (next[idx] && String(next[idx].item_id) === String(itemId)) {
                const qty = Number(next[idx].qty_issued || 0);
                const price = Number(next[idx].unit_price || 0);
                next[idx] = {
                  ...next[idx],
                  tax_id: String(matched.value),
                  tax_amount: Math.round(qty * price * (matched.rate / 100) * 100) / 100,
                };
              }
              return { ...prev, lines: next };
            });
          }
        })
        .catch(() => {});

      if (form.warehouse_id) {
        const avail = await fetchAvailable(form.warehouse_id, itemId);
        setForm((prev) => {
          const next = [...prev.lines];
          if (next[idx] && String(next[idx].item_id) === String(itemId)) {
            next[idx] = { ...next[idx], available_stock_snapshot: avail };
          }
          return { ...prev, lines: next };
        });
      }
    }
  };

  const handleLineChange = (idx, field, val) => {
    setForm((prev) => {
      const next = [...prev.lines];
      const updated = { ...next[idx], [field]: val };
      if (field === "qty_issued") {
        updated.qty_requested = val;
        updated.qty_approved = val;
      }
      if (field === "qty_issued" || field === "unit_price" || field === "tax_id") {
        const tObj = taxes.find((t) => String(t.value) === String(updated.tax_id));
        const rate = tObj ? Number(tObj.rate || 0) : 0;
        const q = Number(updated.qty_issued || 0);
        const p = Number(updated.unit_price || 0);
        updated.tax_amount = Math.round(q * p * (rate / 100) * 100) / 100;
      }
      next[idx] = updated;
      return { ...prev, lines: next };
    });
  };

  const handleAddLine = () => {
    setForm((prev) => ({
      ...prev,
      lines: [
        ...prev.lines,
        {
          item_id: "",
          uom: "PCS",
          available_stock_snapshot: 0,
          qty_requested: 1,
          qty_approved: 1,
          qty_issued: 1,
          unit_price: 0,
          remarks: "",
        },
      ],
    }));
  };

  const handleRemoveLine = (idx) => {
    setForm((prev) => ({
      ...prev,
      lines: prev.lines.filter((_, i) => i !== idx),
    }));
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.post("/upload", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const uploaded = {
        name: file.name,
        url: res.data?.url || res.data?.path || "",
      };
      setForm((prev) => ({
        ...prev,
        attachments: [...prev.attachments, uploaded],
      }));
      toast.success("Attachment uploaded");
    } catch {
      toast.error("Failed to upload attachment");
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.warehouse_id) return toast.error("Please select a warehouse");
    if (!form.lines.some((l) => l.item_id))
      return toast.error("Please add at least one item");
    try {
      setSaving(true);
      const payload = { ...form, emergency_release: emergencyRelease };
      if (isNew) {
        const res = await api.post("/sales/issue-notes", payload);
        const createdId = res.data?.id;
        if (emergencyRelease && createdId) {
          try {
            await api.post(`/sales/issue-notes/${createdId}/post`, {
              lines: form.lines,
              issued_by: form.issued_by,
              received_by: form.received_by,
              recipient_contact: form.recipient_contact,
              emergency_release: true,
            });
            toast.success(`Issued & posted ${res.data?.sin_no}`);
          } catch (postErr) {
            toast.error(
              postErr?.response?.data?.message ||
                `Created ${res.data?.sin_no}, but failed to post`,
            );
          }
          navigate(`/sales/issue-notes/${createdId}`, { replace: true });
        } else {
          toast.success(`Created ${res.data?.sin_no}`);
          navigate(`/sales/issue-notes/${createdId}`, { replace: true });
        }
      } else {
        await api.put(`/sales/issue-notes/${id}`, payload);
        if (emergencyRelease) {
          await api.post(`/sales/issue-notes/${id}/post`, {
            lines: form.lines,
            issued_by: form.issued_by,
            received_by: form.received_by,
            recipient_contact: form.recipient_contact,
            emergency_release: true,
          });
          toast.success("Sales Issue Note issued & posted");
        } else {
          toast.success("Sales Issue Note updated");
        }
        loadSin();
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Failed to save Sales Issue Note",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAction = async (action, payload = {}) => {
    try {
      setSaving(true);
      await api.post(`/sales/issue-notes/${id}/${action}`, payload);
      toast.success(`Action '${action}' completed`);
      setShowRejectModal(false);
      setShowReverseModal(false);
      loadSin();
    } catch (err) {
      toast.error(err?.response?.data?.message || `Failed to ${action}`);
    } finally {
      setSaving(false);
    }
  };

  const openConvert = (mode) => {
    const eligible = (form.lines || [])
      .map((l) => {
        const remaining = Math.max(
          0,
          Number(l.qty_issued) -
            Number(l.qty_converted_so || 0) -
            Number(l.qty_invoiced || 0),
        );
        return {
          sin_line_id: l.id,
          item_name: l.item_name || `Item #${l.item_id}`,
          remaining,
          qty: remaining,
          unit_price: Number(l.unit_price || 0),
          discount_percent: 0,
          tax_amount: 0,
        };
      })
      .filter((x) => x.remaining > 0);

    if (eligible.length === 0) {
      return toast.info(
        "All issued quantities have already been converted or invoiced.",
      );
    }
    setConvertLines(eligible);
    setShowConvertModal(mode);
  };

  useEffect(() => {
    if (!convertMeta.currency_id || currencies.length === 0) return;
    const selected = currencies.find(
      (c) => String(c.id) === String(convertMeta.currency_id),
    );
    const base = currencies.find(
      (c) => Number(c.is_base) === 1 || c.is_base === true,
    );
    if (!selected || !base) return;
    const selCode = selected.code || selected.currency_code;
    const baseCode = base.code || base.currency_code;
    if (selCode === baseCode) {
      setConvertMeta((prev) => ({ ...prev, exchange_rate: 1 }));
      return;
    }
    getExchangeRate(selCode, baseCode).then((rate) => {
      if (rate) {
        setConvertMeta((prev) => ({ ...prev, exchange_rate: rate }));
      }
    });
  }, [convertMeta.currency_id, currencies]);

  const handleConfirmConvert = async () => {
    try {
      setSaving(true);
      const endpoint =
        showConvertModal === "ORDER"
          ? "convert-to-order"
          : "convert-to-invoice";
      const res = await api.post(`/sales/issue-notes/${id}/${endpoint}`, {
        price_type: convertMeta.price_type || "RETAIL",
        payment_type: convertMeta.payment_type || "CREDIT",
        currency_id: convertMeta.currency_id
          ? Number(convertMeta.currency_id)
          : 4,
        exchange_rate: Number(convertMeta.exchange_rate || 1),
        lines: convertLines.filter((l) => Number(l.qty) > 0),
      });
      toast.success(
        showConvertModal === "ORDER"
          ? `Converted to Sales Order ${res.data?.order_no} (Pre-issued Delivery ${res.data?.delivery_no})`
          : `Converted directly to Sales Invoice ${res.data?.invoice_no}`,
      );
      setShowConvertModal(null);
      loadSin();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Conversion failed");
    } finally {
      setSaving(false);
    }
  };

  const totalExpected = (form.lines || []).reduce(
    (s, l) => s + Number(l.qty_issued || 0) * Number(l.unit_price || 0) + Number(l.tax_amount || 0),
    0,
  );

  if (loading)
    return (
      <div className="p-8 text-center text-gray-500">
        Loading Sales Issue Note...
      </div>
    );

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <Link
            to="/sales/issue-notes"
            className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {isNew
                ? "New Sales Issue Note"
                : `Sales Issue Note: ${form.sin_no}`}
            </h1>
            {sinData && (
              <div className="flex items-center gap-2 mt-1">
                <span className="badge badge-sm badge-primary">
                  {sinData.status}
                </span>
                {sinData.derived_status &&
                  sinData.derived_status !== sinData.status && (
                    <span className="badge badge-sm badge-warning">
                      {sinData.derived_status.replace(/_/g, " ")}
                    </span>
                  )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isNew && (
            <button
              type="button"
              onClick={() => window.print()}
              className="btn btn-outline btn-sm gap-1.5"
            >
              <Printer className="w-4 h-4" /> Print
            </button>
          )}
          {!isNew && ["DRAFT", "REJECTED"].includes(sinData?.status) && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleAction("submit")}
              className="btn btn-info btn-sm text-white gap-1.5"
            >
              <Send className="w-4 h-4" /> Submit
            </button>
          )}
          {!isNew && sinData?.status === "SUBMITTED" && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleAction("approve")}
                className="btn btn-success btn-sm text-white gap-1.5"
              >
                <Check className="w-4 h-4" /> Approve
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowRejectModal(true)}
                className="btn btn-error btn-sm text-white gap-1.5"
              >
                <X className="w-4 h-4" /> Reject
              </button>
            </>
          )}
          {!isNew &&
            (sinData?.status === "APPROVED" ||
              (["DRAFT", "SUBMITTED"].includes(sinData?.status) &&
                emergencyRelease)) && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  handleAction("post", {
                    lines: form.lines,
                    issued_by: form.issued_by,
                    received_by: form.received_by,
                    recipient_contact: form.recipient_contact,
                    emergency_release: emergencyRelease,
                  })
                }
                className="btn btn-primary btn-sm gap-1.5"
              >
                <PackageCheck className="w-4 h-4" /> Confirm Issue & Post
              </button>
            )}
          {isPosted && sinData?.issue_category === "CUSTOMER_SALES" && (
            <>
              {showConvertSinForOrder && (
                <button
                  type="button"
                  onClick={() => openConvert("ORDER")}
                  className="btn btn-primary btn-sm gap-1.5"
                >
                  <FilePlus className="w-4 h-4" /> Convert to Sales Order
                </button>
              )}
              {showConvertSinForInvoice && (
                <button
                  type="button"
                  onClick={() => openConvert("INVOICE")}
                  className="btn btn-success btn-sm text-white gap-1.5"
                >
                  <Receipt className="w-4 h-4" /> Convert to Invoice
                </button>
              )}
            </>
          )}
          {isPosted && (
            <button
              type="button"
              onClick={() => setShowReverseModal(true)}
              className="btn btn-outline btn-error btn-sm gap-1.5"
            >
              <RotateCcw className="w-4 h-4" /> Reverse
            </button>
          )}
        </div>
      </div>

      {/* Main Form */}
      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6 space-y-6 shadow-sm"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs text-gray-600 dark:text-gray-300">
              Transaction Date *
            </label>
            <AntDateTimeInput
              type="date"
              value={form.issue_date}
              disabled={!isEditable}
              onChange={(e) => setForm({ ...form, issue_date: e.target.value })}
              className="input input-bordered input-sm w-full mt-1"
              required
            />
          </div>
          <div>
            <label className="text-xs text-gray-600 dark:text-gray-300">
              Customer
            </label>
            <select
              value={form.customer_id}
              disabled={!isEditable}
              onChange={(e) => handleCustomerChange(e.target.value)}
              className="select select-bordered select-sm w-full mt-1"
            >
              <option value="">Select Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.customer_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-600 dark:text-gray-300">
              Warehouse *
            </label>
            <select
              value={form.warehouse_id}
              disabled={!isEditable}
              onChange={(e) =>
                setForm({ ...form, warehouse_id: e.target.value })
              }
              className="select select-bordered select-sm w-full mt-1"
              required
            >
              <option value="">Select Warehouse</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.warehouse_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-gray-600 dark:text-gray-300">
              Received By (Customer Rep)
            </label>
            <input
              type="text"
              value={form.received_by}
              disabled={!isEditable && sinData?.status !== "APPROVED"}
              onChange={(e) =>
                setForm({ ...form, received_by: e.target.value })
              }
              className="input input-bordered input-sm w-full mt-1"
            />
          </div>
          <div>
            <label className="text-xs text-gray-600 dark:text-gray-300">
              Reason for Issue
            </label>
            <input
              type="text"
              value={form.reason}
              disabled={!isEditable}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="input input-bordered input-sm w-full mt-1"
            />
          </div>
          <div>
            <label className="text-xs text-gray-600 dark:text-gray-300">
              Remarks
            </label>
            <input
              type="text"
              value={form.remarks}
              disabled={!isEditable}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="input input-bordered input-sm w-full mt-1"
            />
          </div>
        </div>

        {/* Items Section */}
        <div className="border-t border-gray-100 dark:border-gray-700 pt-4 space-y-3">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">
              Items ({form.lines.length})
            </h3>
            {isEditable && (
              <button
                type="button"
                onClick={handleAddLine}
                className="btn btn-xs btn-outline gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item
              </button>
            )}
          </div>
          <div className="overflow-x-auto border rounded-lg border-gray-200 dark:border-gray-700">
            <table className="table table-compact w-full text-xs">
              <thead className="bg-gray-50 dark:bg-gray-900/50">
                <tr>
                  <th className="min-w-[264px] w-[264px]">Item</th>
                  <th className="min-w-[115px] w-[115px]">UOM</th>
                  <th className="min-w-[90px] text-right">Avail Stock</th>
                  <th className="min-w-[100px] text-right">Qty Issued</th>
                  <th className="min-w-[110px] text-right">Unit Price</th>
                  <th className="min-w-[150px]">Tax</th>
                  <th className="min-w-[100px] text-right">Tax Amt</th>
                  <th className="min-w-[120px] text-right">Expected Amt</th>
                  {isPosted && (
                    <th className="min-w-[140px] text-right">
                      Converted / Inv
                    </th>
                  )}
                  <th className="min-w-[150px]">Remarks</th>
                  {isEditable && <th className="w-8"></th>}
                </tr>
              </thead>
              <tbody>
                {form.lines.map((l, idx) => (
                  <tr key={idx}>
                    <td>
                      <div className="relative">
                        <input
                          id={`sin-item-search-${idx}`}
                          name="item_id"
                          autoComplete="off"
                          disabled={!isEditable}
                          className="input input-bordered input-xs w-full"
                          placeholder="Scan barcode or type item name"
                          value={
                            l.itemQuery !== undefined
                              ? l.itemQuery
                              : l.item_name || ""
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            setForm((prev) => {
                              const next = [...prev.lines];
                              next[idx] = {
                                ...next[idx],
                                itemQuery: val,
                                ...(next[idx].item_id
                                  ? {
                                      item_id: "",
                                      item_code: "",
                                      item_name: "",
                                      unit_price: 0,
                                      available_stock_snapshot: 0,
                                    }
                                  : {}),
                              };
                              return { ...prev, lines: next };
                            });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              const q = String(l.itemQuery || "").trim();
                              const results = q
                                ? filterByPrefix(items, {
                                    query: q,
                                    searchFields: [
                                      "item_code",
                                      "item_name",
                                      "barcode",
                                    ],
                                  })
                                : [];
                              if (!q || !results.length) return;
                              e.preventDefault();
                              handleItemChange(idx, results[0].id);
                            }
                          }}
                        />
                        {isEditable &&
                          (() => {
                            const q = String(l.itemQuery || "").trim();
                            const results = q
                              ? filterByPrefix(items, {
                                  query: q,
                                  searchFields: [
                                    "item_code",
                                    "item_name",
                                    "barcode",
                                  ],
                                })
                              : [];
                            return results.length && !l.item_id
                              ? (() => {
                                  const el = document.getElementById(
                                    `sin-item-search-${idx}`,
                                  );
                                  const r = el
                                    ? el.getBoundingClientRect()
                                    : { bottom: 0, left: 0, width: 264 };
                                  return (
                                    <div
                                      className="bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-lg shadow-lg max-h-48 overflow-auto"
                                      style={{
                                        position: "fixed",
                                        top: `${r.bottom + 4}px`,
                                        left: `${r.left}px`,
                                        width: `${Math.max(r.width, 264)}px`,
                                        zIndex: 9999,
                                      }}
                                    >
                                      {results.map((o) => (
                                        <button
                                          type="button"
                                          key={o.id}
                                          className="block w-full text-left px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 text-xs"
                                          onClick={() =>
                                            handleItemChange(idx, o.id)
                                          }
                                        >
                                          {o.item_code} - {o.item_name}
                                        </button>
                                      ))}
                                    </div>
                                  );
                                })()
                              : null;
                          })()}
                      </div>
                    </td>
                    <td>
                      <input
                        type="text"
                        value={l.uom}
                        disabled={!isEditable}
                        onChange={(e) =>
                          handleLineChange(idx, "uom", e.target.value)
                        }
                        className="input input-bordered input-xs w-full"
                      />
                    </td>
                    <td className="text-right font-mono">
                      {Number(l.available_stock_snapshot || 0).toFixed(2)}
                    </td>
                    <td>
                      <input
                        type="number"
                        step="1"
                        value={l.qty_issued}
                        disabled={!isEditable && sinData?.status !== "APPROVED"}
                        onChange={(e) =>
                          handleLineChange(idx, "qty_issued", e.target.value)
                        }
                        className="input input-bordered input-xs w-full text-right font-semibold"
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="1"
                        value={l.unit_price}
                        disabled={!isEditable}
                        onChange={(e) =>
                          handleLineChange(idx, "unit_price", e.target.value)
                        }
                        className="input input-bordered input-xs w-full text-right"
                      />
                    </td>
                    <td>
                      <select
                        value={l.tax_id || ""}
                        disabled={!isEditable}
                        onChange={(e) =>
                          handleLineChange(idx, "tax_id", e.target.value)
                        }
                        className="select select-bordered select-xs w-full"
                      >
                        <option value="">No Tax</option>
                        {taxes.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label} ({t.rate}%)
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.01"
                        value={l.tax_amount ?? 0}
                        disabled={!isEditable}
                        onChange={(e) =>
                          handleLineChange(idx, "tax_amount", e.target.value)
                        }
                        className="input input-bordered input-xs w-full text-right"
                      />
                    </td>
                    <td className="text-right font-mono font-semibold">
                      GH₵
                      {(
                        Number(l.qty_issued || 0) * Number(l.unit_price || 0) +
                        Number(l.tax_amount || 0)
                      ).toFixed(2)}
                    </td>
                    {isPosted && (
                      <td className="text-right font-mono text-[11px]">
                        SO: {Number(l.qty_converted_so || 0)} | INV:{" "}
                        {Number(l.qty_invoiced || 0)}
                      </td>
                    )}
                    <td>
                      <input
                        type="text"
                        value={l.remarks}
                        disabled={!isEditable}
                        onChange={(e) =>
                          handleLineChange(idx, "remarks", e.target.value)
                        }
                        className="input input-bordered input-xs w-full"
                      />
                    </td>
                    {isEditable && (
                      <td>
                        {form.lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveLine(idx)}
                            className="text-red-500"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Attachments & Totals */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-t border-gray-100 dark:border-gray-700 pt-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <label className="btn btn-xs btn-outline gap-1 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Attach Document
                <input
                  type="file"
                  className="hidden"
                  onChange={handleFileUpload}
                  disabled={!isEditable}
                />
              </label>
              <span className="text-xs text-gray-400">
                {form.attachments.length} attachment(s)
              </span>
            </div>
            {form.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {form.attachments.map((att, i) => (
                  <a
                    key={i}
                    href={att.url}
                    target="_blank"
                    rel="noreferrer"
                    className="badge badge-sm badge-outline text-blue-600"
                  >
                    {att.name}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-4">
            <div className="text-sm font-semibold">
              Total Expected Value:{" "}
              <span className="font-mono text-emerald-600 font-bold">
                GH₵
                {totalExpected.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>
            {((isNew && !hasApprovalWorkflow) ||
              (!isNew && ["DRAFT", "SUBMITTED"].includes(sinData?.status))) && (
              <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={emergencyRelease}
                  onChange={(e) => setEmergencyRelease(e.target.checked)}
                  className="checkbox checkbox-xs checkbox-warning"
                />
                Emergency Release
              </label>
            )}
            {isEditable && (
              <button
                type="submit"
                disabled={saving}
                className="btn btn-primary btn-sm gap-1.5"
              >
                {emergencyRelease && <PackageCheck className="w-4 h-4" />}
                {saving
                  ? emergencyRelease
                    ? "Posting..."
                    : "Saving..."
                  : emergencyRelease
                    ? "Confirm Issue & Post"
                    : isNew
                      ? "Save Draft SIN"
                      : "Update Draft"}
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Related Documents & Inventory Movements */}
      {!isNew && sinData && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-2">
            <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200">
              Linked Sales Orders, Deliveries & Invoices
            </h3>
            {!sinData.allocations || sinData.allocations.length === 0 ? (
              <p className="text-xs text-gray-400">
                No linked Sales Orders or Invoices yet.
              </p>
            ) : (
              <div className="space-y-1 text-xs">
                {sinData.allocations.map((a) => (
                  <div
                    key={a.id}
                    className="flex justify-between p-2 rounded bg-gray-50 dark:bg-gray-900/40"
                  >
                    <span>
                      {a.order_no && (
                        <Link
                          to={`/sales/sales-orders/${a.sales_order_id}`}
                          className="text-blue-600 font-semibold hover:underline"
                        >
                          SO: {a.order_no}
                        </Link>
                      )}
                      {a.invoice_no && (
                        <Link
                          to={`/sales/invoices/${a.invoice_id}`}
                          className="text-emerald-600 font-semibold hover:underline ml-2"
                        >
                          INV: {a.invoice_no}
                        </Link>
                      )}
                    </span>
                    <span className="font-mono">
                      Qty: {Number(a.allocated_qty)} ({a.conversion_type})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 space-y-2">
            <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200">
              Inventory Batch Movements
            </h3>
            {!sinData.movements || sinData.movements.length === 0 ? (
              <p className="text-xs text-gray-400">
                No inventory movements posted yet.
              </p>
            ) : (
              <div className="space-y-1 text-xs">
                {sinData.movements.map((m) => (
                  <div
                    key={m.id}
                    className="flex justify-between p-2 rounded bg-gray-50 dark:bg-gray-900/40"
                  >
                    <span>
                      {m.item_code} - {m.item_name} ({m.movement_type})
                    </span>
                    <span className="font-mono">
                      Qty: {Number(m.qty)} | {m.ref_type}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Convert Modal */}
      {showConvertModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl max-w-3xl w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold">
              {showConvertModal === "ORDER"
                ? "Convert SIN to Sales Order"
                : "Convert SIN Directly to Sales Invoice"}
            </h3>
            <p className="text-xs text-gray-500">
              Quantities below are pre-issued via {form.sin_no}. No duplicate
              stock deduction will occur.
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-400 mb-1">
                  Price Type
                </label>
                <select
                  value={convertMeta.price_type}
                  onChange={(e) =>
                    setConvertMeta((prev) => ({
                      ...prev,
                      price_type: e.target.value,
                    }))
                  }
                  className="select select-bordered select-xs w-full"
                >
                  {priceTypes.length === 0 ? (
                    <option value="RETAIL">RETAIL</option>
                  ) : (
                    priceTypes.map((pt) => (
                      <option key={pt.id} value={pt.name || pt.price_type}>
                        {pt.name || pt.price_type}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-400 mb-1">
                  Payment Type
                </label>
                <select
                  value={convertMeta.payment_type}
                  onChange={(e) =>
                    setConvertMeta((prev) => ({
                      ...prev,
                      payment_type: e.target.value,
                    }))
                  }
                  className="select select-bordered select-xs w-full"
                >
                  <option value="CASH">Cash</option>
                  <option value="CREDIT">Credit</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-400 mb-1">
                  Currency
                </label>
                <select
                  value={convertMeta.currency_id}
                  onChange={(e) =>
                    setConvertMeta((prev) => ({
                      ...prev,
                      currency_id: e.target.value,
                    }))
                  }
                  className="select select-bordered select-xs w-full"
                >
                  {currencies.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.code || c.currency_code} - {c.name || c.currency_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-gray-600 dark:text-gray-400 mb-1">
                  Exchange Rate
                </label>
                <input
                  type="number"
                  step="0.000001"
                  min="0"
                  value={convertMeta.exchange_rate}
                  onChange={(e) =>
                    setConvertMeta((prev) => ({
                      ...prev,
                      exchange_rate: e.target.value,
                    }))
                  }
                  className="input input-bordered input-xs w-full text-right"
                />
              </div>
            </div>
            <div className="overflow-x-auto border rounded-lg">
              <table className="table table-compact w-full text-xs">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="text-right">Qty</th>
                    <th className="text-right">Unit Price</th>
                    <th className="text-right">Tax</th>
                  </tr>
                </thead>
                <tbody>
                  {convertLines.map((cl, idx) => (
                    <tr key={cl.sin_line_id}>
                      <td>{cl.item_name}</td>
                      <td className="text-right font-mono font-semibold">
                        {cl.qty}
                      </td>
                      <td>
                        <input
                          type="number"
                          step="1"
                          value={cl.unit_price}
                          onChange={(e) => {
                            const next = [...convertLines];
                            next[idx].unit_price = e.target.value;
                            setConvertLines(next);
                          }}
                          className="input input-bordered input-xs w-24 text-right"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          step="1"
                          value={cl.tax_amount}
                          onChange={(e) => {
                            const next = [...convertLines];
                            next[idx].tax_amount = e.target.value;
                            setConvertLines(next);
                          }}
                          className="input input-bordered input-xs w-24 text-right"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConvertModal(null)}
                className="btn btn-sm btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmConvert}
                className="btn btn-sm btn-primary"
              >
                {saving
                  ? "Processing..."
                  : showConvertModal === "ORDER"
                    ? "Create Sales Order"
                    : "Create & Post Invoice"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold">Reject Sales Issue Note</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Enter rejection reason..."
              className="textarea textarea-bordered w-full h-24 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="btn btn-sm btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleAction("reject", { reason: rejectReason })}
                className="btn btn-sm btn-error text-white"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reverse Modal */}
      {showReverseModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-red-600">
              Reverse Posted Sales Issue Note
            </h3>
            <p className="text-xs text-gray-500">
              This will restore the issued quantities back to warehouse stock.
              Reversal is blocked if any quantity is already converted or
              invoiced.
            </p>
            <textarea
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="Enter reversal reason..."
              className="textarea textarea-bordered w-full h-24 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowReverseModal(false)}
                className="btn btn-sm btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  handleAction("reverse", { reason: reverseReason })
                }
                className="btn btn-sm btn-error text-white"
              >
                Confirm Reversal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
