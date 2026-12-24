/**
 * @fileoverview DeliveryForm component.
 * Provides functionality for DeliveryForm.
 */

import React, { useState, useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../../../../api/client";
import { useAuth } from "../../../../auth/AuthContext.jsx";
import { usePermission } from "../../../../auth/PermissionContext.jsx";
import { useSalesProcessFlow } from "@/hooks/useSalesProcessFlow";
import { ArrowLeft, Save, Search, Truck, CheckCircle } from "lucide-react";
import AntDateTimeInput from "@/components/common/AntDateTimeInput.jsx";

/**
 *  component
 * 
 * @returns {JSX.Element} The rendered component
 */
export default function DeliveryForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const { salesFlow } = useSalesProcessFlow();
  const isEdit = Boolean(id);
  const { hasExceptional } = usePermission();
  const { scope } = useAuth();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [taxes, setTaxes] = useState([]);

  const [formData, setFormData] = useState({
    delivery_no: "",
    delivery_date: new Date().toISOString().split("T")[0],
    customer_id: "",
    sales_order_id: "",
    invoice_id: "",
    warehouse_id: "",
    status: "DELIVERED",
    remarks: "",
    delivery_instructions: "",
    terms_and_conditions: "",
    total_tax: 0,
    invoice_amount: 0,
    items: [],
  });

  // Search states
  const [searchOrderNo, setSearchOrderNo] = useState("");

  // Data Lists
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [invoices, setInvoices] = useState([]);
  const [salesOrders, setSalesOrders] = useState([]);
  const [itemsCatalog, setItemsCatalog] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  useEffect(() => {
    loadCustomers();
    loadInvoices();
    loadSalesOrders();
    loadItems();
    loadWarehouses();
    fetchTaxCodes();
    if (isEdit) {
      loadDelivery(id);
    } else {
      const soParam = searchParams.get("sales_order_id");
      const invParam = searchParams.get("invoice_id");
      if (soParam) {
        handleSalesOrderSelect(soParam);
      } else if (invParam) {
        handleInvoiceSelect(invParam);
      }
      (async () => {
        try {
          const nextNo = await getNextDeliveryNo();
          setFormData((prev) => ({ ...prev, delivery_no: nextNo }));
        } catch {
          setFormData((prev) => ({ ...prev, delivery_no: "DN-000001" }));
        }
      })();
    }
  }, [id]);

  async function loadCustomers() {
    try {
      const res = await api.get("/sales/customers", {
        params: { active: "true" }
      });
      setCustomers(res.data.items || []);
    } catch (err) {
      console.error("Failed to load customers", err);
    }
  }

  async function loadInvoices() {
    try {
      const [invRes, delRes] = await Promise.all([
        api.get("/sales/invoices"),
        api.get("/sales/deliveries"),
      ]);
      const invs = Array.isArray(invRes.data?.items) ? invRes.data.items : [];
      const dels = Array.isArray(delRes.data?.items) ? delRes.data.items : [];
      const usedInvoiceIds = new Set(
        dels
          .map((d) => d?.invoice_id)
          .filter((v) => v !== undefined && v !== null)
          .map((v) => String(v)),
      );
      const usedOrderIds = new Set(
        dels
          .map((d) => d?.sales_order_id)
          .filter((v) => v !== undefined && v !== null)
          .map((v) => String(v)),
      );
      let filtered = invs;
      if (usedInvoiceIds.size > 0) {
        filtered = filtered.filter((i) => !usedInvoiceIds.has(String(i.id)));
      } else {
        filtered = filtered.filter(
          (i) => !usedOrderIds.has(String(i.sales_order_id)),
        );
      }
      setInvoices(filtered);
    } catch (err) {
      console.error("Failed to load invoices", err);
    }
  }

  
  async function loadSalesOrders() {
    try {
      const res = await api.get("/sales/orders");
      const all = Array.isArray(res.data?.items) ? res.data.items : [];
      setSalesOrders(
        all.filter((o) =>
          ["CONFIRMED", "APPROVED"].includes(String(o.status || "").toUpperCase()),
        ),
      );
    } catch (err) {
      console.error("Failed to load sales orders", err);
    }
  }

  async function handleSalesOrderSelect(orderId) {
    if (!orderId) {
      setFormData((prev) => ({ ...prev, sales_order_id: "", items: [] }));
      setSearchOrderNo("");
      return;
    }
    try {
      setLoading(true);
      setError("");
      setSuccess("");
      const [reconRes, orderRes] = await Promise.all([
        api.get(`/sales/orders/${orderId}/reconciliation`).catch(() => null),
        api.get(`/sales/orders/${orderId}`).catch(() => null),
      ]);

      const order = reconRes?.data?.order || orderRes?.data?.item || null;
      if (!order) return;

      const reconLines = Array.isArray(reconRes?.data?.lines)
        ? reconRes.data.lines
        : [];
      const orderDetails = Array.isArray(orderRes?.data?.details)
        ? orderRes.data.details
        : [];

      let deliverableLines = reconLines
        .filter((l) => Number(l.outstanding_to_deliver || 0) > 0)
        .map((l) => ({
          item_id: l.item_id,
          item_name: l.item_name || l.description || `Item #${l.item_id}`,
          item_code: l.item_code || "",
          quantity: Number(l.outstanding_to_deliver),
          unit_price: Number(l.unit_price || 0),
          uom: l.uom || "PCS",
          batch_id: "",
        }));

      // Fallback to raw order details if reconciliation returned no outstanding lines
      if (deliverableLines.length === 0) {
        const sourceLines = orderDetails.length > 0 ? orderDetails : reconLines;
        deliverableLines = sourceLines
          .filter((l) => Number(l.qty ?? l.quantity ?? l.ordered_qty ?? 0) > 0)
          .map((l) => ({
            item_id: l.item_id,
            item_name: l.item_name || l.description || `Item #${l.item_id}`,
            item_code: l.item_code || "",
            quantity: Number(l.qty ?? l.quantity ?? l.ordered_qty ?? 0),
            unit_price: Number(l.unit_price || 0),
            uom: l.uom || "PCS",
            batch_id: "",
          }));
      }

      setSearchOrderNo(order.order_no || "");
      setFormData((prev) => ({
        ...prev,
        customer_id: String(order.customer_id || ""),
        sales_order_id: String(order.id),
        invoice_id: "",
        warehouse_id: order.warehouse_id ? String(order.warehouse_id) : prev.warehouse_id,
        total_tax: Number(order.tax_amount || 0),
        invoice_amount: Number(order.total_amount || order.net_amount || 0),
        delivery_instructions: order.remarks || prev.delivery_instructions || "",
        items: deliverableLines,
      }));
      setSuccess(`Loaded ${deliverableLines.length} item(s) from Sales Order ${order.order_no || orderId}`);
    } catch (err) {
      console.error("Failed to load sales order details", err);
      setError("Failed to load sales order details");
    } finally {
      setLoading(false);
    }
  }

  async function loadWarehouses() {
    try {
      const res = await api.get("/inventory/warehouses");
      setWarehouses(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (err) {
      console.error("Failed to load warehouses", err);
    }
  }

  async function loadItems() {
    try {
      const res = await api.get("/inventory/items");
      setItemsCatalog(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (err) {
      console.error("Failed to load items", err);
    }
  }

  async function getNextDeliveryNo() {
    try {
      const res = await api.get("/sales/deliveries/next-no");
      const nextNo = res.data?.nextNo || "";
      return nextNo || "DN-000001";
    } catch (err) {
      console.error("Failed to fetch deliveries for next no", err);
      return "DN-000001";
    }
  }

  const fetchTaxCodes = async () => {
    try {
      const response = await api.get("/finance/tax-codes", {
        params: { form: "DELIVERY_NOTE" },
      });
      const fetchedTaxes = Array.isArray(response.data?.items)
        ? response.data.items
        : [];
      const mappedTaxes = fetchedTaxes.map((t) => ({
        value: t.id,
        label: t.name,
        rate: Number(t.rate_percent),
      }));
      setTaxes(mappedTaxes);
    } catch (error) {
      console.error("Error fetching tax codes:", error);
    }
  };

  async function loadDelivery(deliveryId) {
    try {
      setLoading(true);
      const res = await api.get(`/sales/deliveries/${deliveryId}`);
      const header = res.data?.item || {};
      const details = Array.isArray(res.data?.details) ? res.data.details : [];
      setFormData((prev) => ({
        ...prev,
        delivery_no: header.delivery_no || prev.delivery_no,
        delivery_date:
          (header.delivery_date
            ? String(header.delivery_date).slice(0, 10)
            : prev.delivery_date) || prev.delivery_date,
        customer_id: header.customer_id || "",
        sales_order_id: header.sales_order_id || "",
        invoice_id: header.invoice_id || "",
        warehouse_id: header.warehouse_id || "",
        status:
          header.status && String(header.status).toUpperCase() !== "DRAFT"
            ? header.status
            : "DELIVERED",
        remarks: header.remarks || "",
        delivery_instructions: header.delivery_instructions || "",
        terms_and_conditions: header.terms_and_conditions || "",
        total_tax: Number(header.total_tax || 0),
        invoice_amount: Number(header.invoice_amount || 0),
        items: details.map((d) => ({
          item_id: d.item_id,
          item_name: d.item_name || "",
          quantity: Number(d.quantity || 0),
          ordered_qty: Number(d.quantity || 0),
          tax_type: d.tax_id || "",
          uom: d.uom || "PCS",
          unit_price: Number(d.unit_price || 0),
        })),
      }));
      setLoading(false);
    } catch (err) {
      setError("Failed to load dispatch");
      setLoading(false);
    }
  }

  async function fetchItemBatches(itemId, index) {
    try {
      const res = await api.get(`/inventory/items/${itemId}/batches`);
      const batches = res.data?.items || [];
      setFormData((prev) => {
        const newItems = [...prev.items];
        newItems[index].available_batches = batches;
        return { ...prev, items: newItems };
      });
    } catch (err) {
      console.error("Error fetching batches:", err);
    }
  }

  function handleItemChange(index, field, value) {
    setFormData((prev) => {
      const newItems = [...prev.items];
      newItems[index][field] = value;
      return { ...prev, items: newItems };
    });
  }

  async function handleInvoiceSelect(invoiceId) {
    if (!invoiceId) return;

    try {
      setLoading(true);
      const invRes = await api.get(`/sales/invoices/${invoiceId}`);
      const invItem = invRes.data?.item || {};
      const invDetails = Array.isArray(invRes.data?.details)
        ? invRes.data.details
        : [];
      let itemsToLoad = invDetails;
      if (!itemsToLoad.length) {
        const inList = invoices.find((i) => String(i.id) === String(invoiceId));
        if (inList?.sales_order_id) {
          const orderRes = await api.get(
            `/sales/orders/${inList.sales_order_id}`,
          );
          itemsToLoad = Array.isArray(orderRes.data?.details)
            ? orderRes.data.details
            : [];
          setSearchOrderNo(orderRes.data?.item?.order_no || "");
        } else {
          setSearchOrderNo("");
        }
      } else {
        setSearchOrderNo("");
      }
      setFormData((prev) => ({
        ...prev,
        customer_id: invItem.customer_id || prev.customer_id,
        sales_order_id: invItem.sales_order_id || "",
        invoice_id: invItem.id || invoiceId,
        warehouse_id: invItem.warehouse_id || "",
        total_tax: Number(invItem.tax_amount || 0),
        invoice_amount: Number(invItem.total_amount || 0),
        delivery_instructions: invItem.remarks || "",
        items: itemsToLoad.map((d) => ({
          item_id: d.item_id,
          item_name:
            d.item_name ||
            itemsCatalog.find((p) => String(p.id) === String(d.item_id))
              ?.item_name ||
            "",
          quantity: Number(d.quantity || 0),
          ordered_qty: Number(d.quantity || 0),
          tax_type: d.tax_id || (taxes.length > 0 ? taxes[0].value : ""),
          batch_id: "",
          uom: d.uom || "PCS",
          unit_price: Number(d.unit_price || 0),
        })),
      }));
      setSuccess(
        `Loaded from Invoice ${invItem.invoice_no || String(invoiceId)}`,
      );
    } catch (err) {
      console.error(err);
      alert("Error loading invoice details");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!formData.customer_id) {
      alert("Please select a customer");
      return;
    }

    try {
      setSaving(true);
      const payload = {
        ...formData,
        company_id: scope?.companyId || 1,
        branch_id: scope?.branchId,
        invoice_id: formData.invoice_id || null,
        warehouse_id: formData.warehouse_id || null,
        sales_order_id: formData.sales_order_id || null,
        items: formData.items.map((item) => {
          const tax = taxes.find((t) => t.value == item.tax_type);
          const itemPayload = {
            item_id: item.item_id,
            quantity: Number(item.quantity),
            batch_id: item.batch_id || null,
          };
          if (item.tax_type) {
            itemPayload.tax_id = item.tax_type;
            itemPayload.tax_rate = tax ? tax.rate : 0;
            itemPayload.tax_amount = 0;
          }
          return itemPayload;
        }),
      };
      if (isEdit) {
        await api.put(`/sales/deliveries/${id}`, payload);
      } else {
        await api.post("/sales/deliveries", payload);
      }
      setSuccess("Dispatch saved successfully");
      setTimeout(() => navigate("/sales/delivery"), 1500);
    } catch (err) {
      const serverMessage =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Failed to save dispatch";
      setError(serverMessage);
    } finally {
      setSaving(false);
    }
  }

  function updateStatus(newStatus) {
    if (isEdit && id) {
      (async () => {
        try {
          await api.put(`/sales/deliveries/${id}/status`, {
            status: newStatus,
          });
          setFormData((prev) => ({ ...prev, status: newStatus }));
          setSuccess(`Status updated to ${newStatus}`);
        } catch (err) {
          setError("Failed to update status");
          console.error(err);
        }
      })();
    } else {
      setFormData((prev) => ({ ...prev, status: newStatus }));
    }
  }

  if (loading && !formData.customer_id)
    return <div className="p-8">Loading...</div>;

  return (
    <div className="space-y-4 w-full">
      {/* Canonical Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="btn btn-secondary inline-flex items-center gap-1.5"
          >
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {isEdit ? "Edit Dispatch" : "New Dispatch"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Select a source document or customer, confirm quantities and batches, and dispatch
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => updateStatus("DELIVERED")}
            disabled={
              !isEdit ||
              saving ||
              String(formData.status || "").toUpperCase() === "DELIVERED"
            }
            className="btn btn-success inline-flex items-center gap-2"
          >
            <CheckCircle className="w-4 h-4" />
            Auto Dispatch
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="btn btn-primary inline-flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save Dispatch"}
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-sm">
          {success}
        </div>
      )}

      {/* Unified Apple-HIG Grouped Form Card */}
      <div className="card">
        <div className="card-body space-y-6">
          {/* Group 1: Dispatch & Source Document (Reading order: Source / Customer -> Date / Warehouse) */}
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Dispatch Details
              </h2>
              <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Tax:{" "}
                  <strong className="font-mono text-slate-800 dark:text-slate-100">
                    {Number(formData.total_tax || 0).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </strong>
                </span>
                <span>
                  Invoice Total:{" "}
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {Number(formData.invoice_amount || 0).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </strong>
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Row 1: Customer, Date, Warehouse */}
              <div className="relative">
                <label className="label">Customer</label>
                <input
                  type="text"
                  className="input w-full"
                  placeholder="Search customer..."
                  value={
                    customers.find((c) => String(c.id) === String(formData.customer_id))
                      ?.customer_name || customerSearch
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setCustomerSearch(val);
                    setFormData({
                      ...formData,
                      customer_id: "",
                      invoice_id: "",
                      warehouse_id: "",
                      sales_order_id: "",
                      items: [],
                    });
                    setSearchOrderNo("");
                  }}
                />
                {customerSearch &&
                  (() => {
                    const q = customerSearch.toLowerCase();
                    const matched = customers
                      .filter(
                        (c) =>
                          String(c.customer_name || "").toLowerCase().includes(q) ||
                          String(c.customer_code || "").toLowerCase().includes(q),
                      )
                      .slice(0, 10);
                    return matched.length > 0 ? (
                      <div className="absolute z-30 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg mt-1 max-h-52 overflow-y-auto">
                        {matched.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-700 border-b border-slate-100 dark:border-slate-700 last:border-b-0"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setFormData({
                                ...formData,
                                customer_id: String(c.id),
                                invoice_id: "",
                                warehouse_id: "",
                                sales_order_id: "",
                                items: [],
                              });
                              setSearchOrderNo("");
                              setCustomerSearch("");
                            }}
                          >
                            <div className="font-medium text-slate-800 dark:text-slate-100 text-sm">
                              {c.customer_name}
                            </div>
                            {c.customer_code && (
                              <div className="text-xs text-slate-500">{c.customer_code}</div>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : null;
                  })()}
              </div>

              <div>
                <label className="label">Dispatch Date</label>
                <AntDateTimeInput
                  type="date"
                  value={formData.delivery_date}
                  onChange={(e) =>
                    setFormData({ ...formData, delivery_date: e.target.value })
                  }
                  className="input w-full"
                  disabled={isEdit && !hasExceptional("DOCUMENT.EDIT_DATE")}
                />
              </div>

              <div>
                <label className="label">
                  Warehouse <span className="text-rose-500">*</span>
                </label>
                <select
                  className="select w-full"
                  required
                  value={formData.warehouse_id || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, warehouse_id: e.target.value })
                  }
                >
                  <option value="">Select warehouse...</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.warehouse_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Row 2: Source Invoice & Source Sales Order (Pre-fills customer, warehouse & items) */}
              <div>
                <label className="label">Invoice</label>
                <select
                  className="select w-full"
                  onChange={(e) => handleInvoiceSelect(e.target.value)}
                  value={formData.invoice_id || ""}
                >
                  <option value="">Select an invoice...</option>
                  {invoices
                    .filter((inv) =>
                      formData.customer_id
                        ? String(inv.customer_id) === String(formData.customer_id)
                        : true,
                    )
                    .map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoice_no} — {new Date(inv.invoice_date).toLocaleDateString()} ({inv.total_amount})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="label">
                  Sales Order{" "}
                  <span className="text-xs font-normal text-slate-400">
                    {salesFlow === "DELIVERY_BEFORE_INVOICE" ? "(Default)" : "(Optional)"}
                  </span>
                </label>
                <select
                  className="select w-full"
                  onChange={(e) => handleSalesOrderSelect(e.target.value)}
                  value={formData.sales_order_id || ""}
                >
                  <option value="">Select a sales order...</option>
                  {salesOrders
                    .filter(
                      (so) =>
                        !formData.customer_id ||
                        String(so.customer_id) === String(formData.customer_id),
                    )
                    .map((so) => (
                      <option key={so.id} value={so.id}>
                        {so.order_no} — {so.customer_name} ({so.status})
                      </option>
                    ))}
                </select>
              </div>

            </div>
          </section>

          {/* Group 2: Deliverable Items (Full Width) */}
          <section className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Items ({formData.items.length})
              </h2>
              {formData.items.length > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setFormData((prev) => ({
                      ...prev,
                      items: prev.items.map((item) => ({ ...item, batch_id: "" })),
                    }));
                  }}
                >
                  Auto Allocate (FIFO)
                </button>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="table table-zebra w-full">
                <thead>
                  <tr>
                    <th className="w-[42%]">Item</th>
                    <th className="w-28 text-right">Quantity</th>
                    <th className="w-24">UOM</th>
                    <th className="w-56">Batch</th>
                    <th className="w-12 text-center"></th>
                  </tr>
                </thead>
                <tbody>
                  {formData.items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-8 text-slate-400 text-sm">
                        Select an Invoice or Sales Order above to load items for dispatch.
                      </td>
                    </tr>
                  ) : (
                    formData.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="font-medium text-slate-800 dark:text-slate-100">
                          {item.item_name}
                        </td>
                        <td>
                          <input
                            type="number"
                            value={item.quantity}
                            onChange={(e) => {
                              const newItems = [...formData.items];
                              newItems[idx].quantity = parseFloat(e.target.value) || 0;
                              setFormData({ ...formData, items: newItems });
                            }}
                            className="input w-full text-right font-mono"
                          />
                        </td>
                        <td className="text-slate-500">{item.uom || "—"}</td>
                        <td>
                          <select
                            value={item.batch_id || ""}
                            onFocus={() => fetchItemBatches(item.item_id, idx)}
                            onChange={(e) =>
                              handleItemChange(idx, "batch_id", e.target.value)
                            }
                            className="select w-full"
                          >
                            <option value="">AUTO (FIFO)</option>
                            {item.available_batches?.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.batch_no} ({b.qty} avail){" "}
                                {b.expiry_date ? `exp ${b.expiry_date.slice(0, 10)}` : ""}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="text-center">
                          <button
                            type="button"
                            aria-label="Remove item"
                            onClick={() => {
                              const newItems = formData.items.filter((_, i) => i !== idx);
                              setFormData({ ...formData, items: newItems });
                            }}
                            className="btn btn-secondary btn-sm p-2 text-rose-600 hover:text-rose-700"
                          >
                            &times;
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Group 3: Instructions, Terms & Remarks (Aligned 3-column secondary notes) */}
          <section className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Notes &amp; Instructions
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label">Dispatch Instructions</label>
                <textarea
                  value={formData.delivery_instructions}
                  onChange={(e) =>
                    setFormData({ ...formData, delivery_instructions: e.target.value })
                  }
                  rows={2}
                  placeholder="Special handling or drop-off details..."
                  className="input w-full min-h-[72px] py-2"
                />
              </div>
              <div>
                <label className="label">Terms &amp; Conditions</label>
                <textarea
                  value={formData.terms_and_conditions}
                  onChange={(e) =>
                    setFormData({ ...formData, terms_and_conditions: e.target.value })
                  }
                  rows={2}
                  placeholder="Dispatch terms..."
                  className="input w-full min-h-[72px] py-2"
                />
              </div>
              <div>
                <label className="label">Remarks</label>
                <textarea
                  value={formData.remarks}
                  onChange={(e) =>
                    setFormData({ ...formData, remarks: e.target.value })
                  }
                  rows={2}
                  placeholder="Internal remarks..."
                  className="input w-full min-h-[72px] py-2"
                />
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
