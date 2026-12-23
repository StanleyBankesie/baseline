/**
 * @fileoverview ImportShipmentForm component.
 * Create, edit, view, and track Import Shipments against Procurement Pipelines.
 * Enforces cumulative shipped quantity & outstanding pipeline balance controls,
 * with authorized over-shipment override, attachments, and Material Receipt (GRN) integration.
 */

import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import {
  Save,
  PackageCheck,
  Paperclip,
  Printer,
  Download,
  XCircle,
  AlertTriangle,
} from "lucide-react";
import { api } from "api/client";
import DocumentAttachmentsModal from "@/components/attachments/DocumentAttachmentsModal.jsx";
import { printDocument, downloadDocumentPdf } from "@/utils/pdfUtils.js";

function toISODate(v) {
  if (!v) return "";
  try {
    return new Date(v).toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

export default function ImportShipmentForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isNew = !id || id === "new";
  const isView = !isNew && (searchParams.get("mode") || "").toLowerCase() === "view";
  const presetPipelineId = searchParams.get("pipeline_id") || "";

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pipelines, setPipelines] = useState([]);
  const [ports, setPorts] = useState([]);
  const [countries, setCountries] = useState([]);
  const [shippingAgents, setShippingAgents] = useState([]);
  const [showAttach, setShowAttach] = useState(false);

  const [formData, setFormData] = useState({
    shipment_no: "",
    pipeline_id: presetPipelineId,
    supplier_id: "",
    supplier_name: "",
    shipment_date: toISODate(new Date()),
    shipment_method: "",
    supplier_shipment_ref: "",
    bill_of_lading_no: "",
    bl_awb_date: "",
    vessel_flight_no: "",
    container_numbers: "",
    port_of_loading: "",
    port_of_destination: "",
    country_of_origin: "",
    estimated_arrival_date: "",
    etd_date: "",
    actual_arrival_date: "",
    shipping_agent: "",
    over_shipment_approved: false,
    over_shipment_reason: "",
    status: "PREPARED",
    remarks: "",
  });

  const [items, setItems] = useState([]);
  const [linkedGrns, setLinkedGrns] = useState([]);
  const [linkedBills, setLinkedBills] = useState([]);

  const isLocked =
    isView || ["CANCELLED", "FULLY_RECEIVED"].includes(String(formData.status).toUpperCase());
  const hasReceivedGoods = linkedGrns.some((g) => ["APPROVED", "POSTED"].includes(g.status));

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.get("/purchase/pipelines", { params: { limit: 200 } }),
      api.get("/purchase/ports", { params: { active: 1 } }).catch(() => ({ data: { items: [] } })),
      api.get("/purchase/countries", { params: { active: 1 } }).catch(() => ({ data: { items: [] } })),
      api.get("/purchase/shipping-agents", { params: { active: 1 } }).catch(() => ({ data: { items: [] } })),
    ])
      .then(([ppRes, portRes, countryRes, agentRes]) => {
        if (!mounted) return;
        const list = Array.isArray(ppRes.data?.items) ? ppRes.data.items : [];
        setPipelines(
          list.filter((p) =>
            ["APPROVED", "SUBMITTED", "PARTIALLY_SUPPLIED", "FULLY_SUPPLIED"].includes(p.status),
          ),
        );
        setPorts(Array.isArray(portRes?.data?.items) ? portRes.data.items : []);
        setCountries(Array.isArray(countryRes?.data?.items) ? countryRes.data.items : []);
        setShippingAgents(Array.isArray(agentRes?.data?.items) ? agentRes.data.items : []);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Load pipeline items when creating a new shipment and pipeline_id changes
  useEffect(() => {
    if (!isNew || !formData.pipeline_id) return;
    let mounted = true;
    api
      .get(`/purchase/pipelines/${formData.pipeline_id}`)
      .then((res) => {
        if (!mounted) return;
        const p = res.data?.item;
        if (!p) return;
        const lastSh =
          Array.isArray(p.shipments) && p.shipments.length > 0 ? p.shipments[0] : null;
        setFormData((prev) => ({
          ...prev,
          supplier_id: String(p.supplier_id || ""),
          supplier_name: p.supplier_name || "",
          shipment_method: prev.shipment_method || lastSh?.shipment_method || "",
          shipping_agent: prev.shipping_agent || lastSh?.shipping_agent || "",
          port_of_loading: prev.port_of_loading || lastSh?.port_of_loading || "",
          port_of_destination: prev.port_of_destination || lastSh?.port_of_destination || "",
          country_of_origin:
            prev.country_of_origin || lastSh?.country_of_origin || p.supplier_country || "",
          remarks: prev.remarks || p.remarks || "",
        }));
        setItems(
          (Array.isArray(p.items) ? p.items : []).map((pi) => {
            const proj = Number(pi.projected_qty || 0);
            const prevShipped = Number(pi.shipped_qty || 0);
            const outstanding = Math.max(0, proj - prevShipped);
            return {
              pipeline_item_id: pi.id,
              item_id: pi.item_id,
              item_code: pi.item_code,
              item_name: pi.item_name,
              pipeline_qty: proj,
              previously_shipped_qty: prevShipped,
              shipped_qty: outstanding > 0 ? outstanding : 0,
              uom: pi.uom || "PCS",
              unit_price: Number(pi.estimated_unit_price || 0),
              received_qty: 0,
              accepted_qty: 0,
              rejected_qty: 0,
              remarks: "",
            };
          }),
        );
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isNew, formData.pipeline_id]);

  useEffect(() => {
    let mounted = true;
    if (isNew) {
      api
        .get("/purchase/import-shipments/next-no")
        .then((res) => {
          if (mounted && res.data?.next_no) {
            setFormData((prev) => ({ ...prev, shipment_no: res.data.next_no }));
          }
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }

    setLoading(true);
    api
      .get(`/purchase/import-shipments/${id}`)
      .then((res) => {
        if (!mounted) return;
        const s = res.data?.item;
        if (!s) return;
        setFormData({
          shipment_no: s.shipment_no || "",
          pipeline_id: String(s.pipeline_id || ""),
          supplier_id: String(s.supplier_id || ""),
          supplier_name: s.supplier_name || "",
          shipment_date: toISODate(s.shipment_date),
          shipment_method: s.shipment_method || "SEA",
          supplier_shipment_ref: s.supplier_shipment_ref || "",
          bill_of_lading_no: s.bill_of_lading_no || "",
          bl_awb_date: toISODate(s.bl_awb_date),
          vessel_flight_no: s.vessel_flight_no || "",
          container_numbers: s.container_numbers || "",
          port_of_loading: s.port_of_loading || "",
          port_of_destination: s.port_of_destination || "",
          country_of_origin: s.country_of_origin || "",
          estimated_arrival_date: toISODate(s.estimated_arrival_date),
          etd_date: toISODate(s.etd_date || s.actual_arrival_date),
          actual_arrival_date: toISODate(s.actual_arrival_date),
          shipping_agent: s.shipping_agent || "",
          over_shipment_approved: Boolean(s.over_shipment_approved),
          over_shipment_reason: s.over_shipment_reason || "",
          status: s.status || "PREPARED",
          remarks: s.remarks || "",
        });
        setItems(Array.isArray(s.items) ? s.items : []);
        setLinkedGrns(Array.isArray(s.grns) ? s.grns : []);
        setLinkedBills(Array.isArray(s.bills) ? s.bills : []);
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || "Failed to load import shipment");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id, isNew]);

  const overShippedRows = useMemo(() => {
    return items.filter((it) => {
      const cum = Number(it.previously_shipped_qty || 0) + Number(it.shipped_qty || 0);
      return cum > Number(it.pipeline_qty || 0) + 1e-6;
    });
  }, [items]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (
      !formData.pipeline_id ||
      !formData.shipment_date ||
      !formData.shipment_method ||
      !String(formData.supplier_shipment_ref || "").trim() ||
      !String(formData.bill_of_lading_no || "").trim() ||
      !formData.bl_awb_date
    ) {
      toast.error(
        "Procurement Pipeline, Shipment Date, Shipment Method, Shipment Number, BL/AWB No, and BL/AWB Date are required",
      );
      return;
    }
    const activeLines = items.filter((it) => Number(it.shipped_qty || 0) > 0);
    if (!activeLines.length) {
      toast.error("At least one item must have Current Shipment Qty > 0");
      return;
    }
    if (
      overShippedRows.length > 0 &&
      formData.status !== "DRAFT" &&
      !formData.over_shipment_approved
    ) {
      toast.error(
        "Current shipment exceeds outstanding pipeline balance. Reduce quantity or obtain authorized over-shipment approval.",
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...formData,
        shipment_no: isNew ? undefined : formData.shipment_no,
        pipeline_id: Number(formData.pipeline_id),
        items: hasReceivedGoods
          ? undefined
          : activeLines.map((it) => ({
              pipeline_item_id: it.pipeline_item_id,
              item_id: Number(it.item_id),
              shipped_qty: Number(it.shipped_qty || 0),
              uom: it.uom || "PCS",
              unit_price: Number(it.unit_price || 0),
              remarks: it.remarks || null,
            })),
      };

      if (isNew) {
        const res = await api.post("/purchase/import-shipments", payload);
        toast.success(`Import Shipment ${res.data.shipment_no} created`);
        navigate("/purchase/import-shipments");
      } else {
        await api.put(`/purchase/import-shipments/${id}`, payload);
        toast.success("Import Shipment updated");
        navigate("/purchase/import-shipments");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || "Failed to save import shipment");
    } finally {
      setSaving(false);
    }
  };

  const handleCancelShipment = async () => {
    if (!window.confirm("Are you sure you want to cancel this Import Shipment?")) return;
    try {
      await api.post(`/purchase/import-shipments/${id}/cancel`);
      toast.success("Import Shipment cancelled");
      setFormData((prev) => ({ ...prev, status: "CANCELLED" }));
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to cancel import shipment");
    }
  };

  const buildPrintPayload = () => ({
    title: "IMPORT SHIPMENT",
    documentNo: formData.shipment_no,
    documentDate: formData.shipment_date,
    status: formData.status,
    partyLabel: "Supplier / Manufacturer",
    partyName: formData.supplier_name || "-",
    meta: [
      { label: "Method", value: formData.shipment_method },
      { label: "BL / AWB No", value: formData.bill_of_lading_no || "-" },
      { label: "Vessel / Flight", value: formData.vessel_flight_no || "-" },
      { label: "Port of Loading", value: formData.port_of_loading || "-" },
      { label: "Port of Destination", value: formData.port_of_destination || "-" },
      { label: "ETA", value: formData.estimated_arrival_date || "-" },
    ],
    columns: ["Item", "Pipeline Qty", "Prev Shipped", "Current Shipped", "Cumulative", "Outstanding", "UOM"],
    rows: items.map((it) => {
      const cum = Number(it.previously_shipped_qty || 0) + Number(it.shipped_qty || 0);
      const out = Math.max(0, Number(it.pipeline_qty || 0) - cum);
      return [
        `${it.item_code || ""} ${it.item_name || ""}`.trim(),
        Number(it.pipeline_qty || 0).toLocaleString(),
        Number(it.previously_shipped_qty || 0).toLocaleString(),
        Number(it.shipped_qty || 0).toLocaleString(),
        cum.toLocaleString(),
        out.toLocaleString(),
        it.uom || "PCS",
      ];
    }),
    remarks: formData.remarks || "",
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {isNew ? "New Import Shipment" : `Import Shipment ${formData.shipment_no}`}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Status: <span className="font-semibold">{String(formData.status).replace(/_/g, " ")}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/purchase/import-shipments" className="btn btn-secondary">
            Back to List
          </Link>
          {!isNew && (
            <>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => printDocument(api, "import-shipment", id, toast)}
              >
                <Printer size={16} className="mr-1.5" />
                Print
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() =>
                  downloadDocumentPdf(
                    api,
                    "import-shipment",
                    id,
                    `Import-Shipment-${formData.shipment_no || id}.pdf`,
                    toast,
                  )
                }
              >
                <Download size={16} className="mr-1.5" />
                Export PDF
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowAttach(true)}
              >
                <Paperclip size={16} className="mr-1.5" />
                Attachments
              </button>
            </>
          )}
          {!isNew && !["DRAFT", "CANCELLED", "FULLY_RECEIVED"].includes(formData.status) && (
            <Link
              to={`/inventory/grn-import/new?import_shipment_id=${id}`}
              className="btn btn-primary"
            >
              <PackageCheck size={16} className="mr-1.5" />
              Receive Goods (GRN)
            </Link>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card p-8 text-center text-slate-500">Loading shipment details...</div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {/* General & Logistics Details */}
          <div className="card p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
              Shipment &amp; Logistics Information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label">Procurement Pipeline *</label>
                <select
                  className="select"
                  value={formData.pipeline_id}
                  onChange={(e) => {
                    const pid = e.target.value;
                    const found = pipelines.find((p) => String(p.id) === String(pid));
                    setFormData((prev) => ({
                      ...prev,
                      pipeline_id: pid,
                      supplier_id: found?.supplier_id ? String(found.supplier_id) : "",
                      supplier_name: found?.supplier_name || "",
                    }));
                  }}
                  disabled={!isNew || isLocked}
                  required
                >
                  <option value="" disabled hidden>
                    Select Submitted Pipeline
                  </option>
                  {pipelines.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.pipeline_no} - {p.title} ({p.supplier_name})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Supplier / Manufacturer</label>
                <input
                  type="text"
                  className="input bg-slate-50 dark:bg-slate-800"
                  value={formData.supplier_name}
                  readOnly
                />
              </div>
              <div>
                <label className="label">Shipment Date *</label>
                <input
                  type="date"
                  className="input"
                  value={formData.shipment_date}
                  onChange={(e) => setFormData({ ...formData, shipment_date: e.target.value })}
                  disabled={isLocked}
                  required
                />
              </div>
              <div>
                <label className="label">Shipment Number *</label>
                <input
                  type="text"
                  className="input"
                  value={formData.supplier_shipment_ref}
                  onChange={(e) =>
                    setFormData({ ...formData, supplier_shipment_ref: e.target.value })
                  }
                  disabled={isLocked}
                  required
                />
              </div>
              <div>
                <label className="label">Shipping Agent / Freight Forwarder</label>
                <select
                  className="select"
                  value={formData.shipping_agent}
                  onChange={(e) => setFormData({ ...formData, shipping_agent: e.target.value })}
                  disabled={isLocked}
                >
                  <option value="" disabled hidden>
                    Select Shipping Agent / Forwarder
                  </option>
                  {shippingAgents.map((a) => (
                    <option key={a.id} value={a.agent_name}>
                      {a.agent_name}
                    </option>
                  ))}
                  {formData.shipping_agent &&
                    !shippingAgents.some((a) => a.agent_name === formData.shipping_agent) && (
                      <option value={formData.shipping_agent}>
                        {formData.shipping_agent}
                      </option>
                    )}
                </select>
              </div>
              <div>
                <label className="label">Shipment Method *</label>
                <select
                  className="select"
                  value={formData.shipment_method}
                  onChange={(e) => setFormData({ ...formData, shipment_method: e.target.value })}
                  disabled={isLocked}
                  required
                >
                  <option value="" disabled hidden>
                    Select Shipment Method
                  </option>
                  <option value="SEA">Sea Freight</option>
                  <option value="AIR">Air Freight</option>
                  <option value="LAND">Land Freight</option>
                </select>
              </div>
              <div>
                <label className="label">Bill of Lading / Airway Bill No *</label>
                <input
                  type="text"
                  className="input"
                  value={formData.bill_of_lading_no}
                  onChange={(e) => setFormData({ ...formData, bill_of_lading_no: e.target.value })}
                  disabled={isLocked}
                  required
                />
              </div>
              <div>
                <label className="label">Bill of Lading / Airway Bill Date *</label>
                <input
                  type="date"
                  className="input"
                  value={formData.bl_awb_date}
                  onChange={(e) => setFormData({ ...formData, bl_awb_date: e.target.value })}
                  disabled={isLocked}
                  required
                />
              </div>
              <div>
                <label className="label">Vessel Name / Flight No</label>
                <input
                  type="text"
                  className="input"
                  value={formData.vessel_flight_no}
                  onChange={(e) => setFormData({ ...formData, vessel_flight_no: e.target.value })}
                  disabled={isLocked}
                />
              </div>
              <div>
                <label className="label">Number of Containers</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  className="input"
                  value={formData.container_numbers}
                  onChange={(e) => setFormData({ ...formData, container_numbers: e.target.value })}
                  placeholder="e.g. 2"
                  disabled={isLocked}
                />
              </div>
              <div>
                <label className="label">Port of Loading</label>
                <select
                  className="select"
                  value={formData.port_of_loading}
                  onChange={(e) => setFormData({ ...formData, port_of_loading: e.target.value })}
                  disabled={isLocked}
                >
                  <option value="" disabled hidden>
                    Select Port of Loading
                  </option>
                  {ports
                    .filter((p) => p.port_type === "LOADING" || p.port_type === "BOTH")
                    .map((p) => {
                      const label = `${p.port_name}${p.country ? ` (${p.country})` : ""}`;
                      return (
                        <option key={p.id} value={p.port_name}>
                          {label}
                        </option>
                      );
                    })}
                  {formData.port_of_loading &&
                    !ports.some((p) => p.port_name === formData.port_of_loading) && (
                      <option value={formData.port_of_loading}>
                        {formData.port_of_loading}
                      </option>
                    )}
                </select>
              </div>
              <div>
                <label className="label">Port of Destination</label>
                <select
                  className="select"
                  value={formData.port_of_destination}
                  onChange={(e) =>
                    setFormData({ ...formData, port_of_destination: e.target.value })
                  }
                  disabled={isLocked}
                >
                  <option value="" disabled hidden>
                    Select Port of Destination
                  </option>
                  {ports
                    .filter((p) => p.port_type === "DESTINATION" || p.port_type === "BOTH")
                    .map((p) => {
                      const label = `${p.port_name}${p.country ? ` (${p.country})` : ""}`;
                      return (
                        <option key={p.id} value={p.port_name}>
                          {label}
                        </option>
                      );
                    })}
                  {formData.port_of_destination &&
                    !ports.some((p) => p.port_name === formData.port_of_destination) && (
                      <option value={formData.port_of_destination}>
                        {formData.port_of_destination}
                      </option>
                    )}
                </select>
              </div>
              <div>
                <label className="label">Country of Origin</label>
                <select
                  className="select"
                  value={formData.country_of_origin}
                  onChange={(e) => setFormData({ ...formData, country_of_origin: e.target.value })}
                  disabled={isLocked}
                >
                  <option value="" disabled hidden>
                    Select Country of Origin
                  </option>
                  {countries.map((c) => (
                    <option key={c.id} value={c.country_name}>
                      {c.country_name} ({c.country_code})
                    </option>
                  ))}
                  {formData.country_of_origin &&
                    !countries.some((c) => c.country_name === formData.country_of_origin) && (
                      <option value={formData.country_of_origin}>
                        {formData.country_of_origin}
                      </option>
                    )}
                </select>
              </div>
              <div>
                <label className="label">Estimated Time of Departure (ETD)</label>
                <input
                  type="date"
                  className="input"
                  value={formData.etd_date}
                  onChange={(e) =>
                    setFormData({ ...formData, etd_date: e.target.value })
                  }
                  disabled={isLocked}
                />
              </div>
              <div>
                <label className="label">Estimated Arrival Date (ETA)</label>
                <input
                  type="date"
                  className="input"
                  value={formData.estimated_arrival_date}
                  onChange={(e) =>
                    setFormData({ ...formData, estimated_arrival_date: e.target.value })
                  }
                  disabled={isLocked}
                />
              </div>
              <div className="md:col-span-3">
                <label className="label">Remarks</label>
                <textarea
                  rows={4}
                  style={{ minHeight: "105px" }}
                  className="input w-full"
                  value={formData.remarks}
                  onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                  disabled={isLocked}
                />
              </div>
            </div>
          </div>

          {/* Over-shipment warning & authorized override */}
          {overShippedRows.length > 0 && (
            <div className="card p-4 border-amber-400 bg-amber-50 dark:bg-amber-950/30 space-y-2">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold">
                <AlertTriangle size={18} />
                Over-Shipment Detected ({overShippedRows.length} item(s) exceed outstanding pipeline balance)
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={formData.over_shipment_approved}
                    onChange={(e) =>
                      setFormData({ ...formData, over_shipment_approved: e.target.checked })
                    }
                    disabled={isLocked}
                  />
                  Authorized Over-Shipment Approval
                </label>
                {formData.over_shipment_approved && (
                  <input
                    type="text"
                    className="input flex-1"
                    placeholder="Reason / authorization reference for over-shipment..."
                    value={formData.over_shipment_reason}
                    onChange={(e) =>
                      setFormData({ ...formData, over_shipment_reason: e.target.value })
                    }
                    disabled={isLocked}
                  />
                )}
              </div>
            </div>
          )}

          {/* Shipment Items */}
          <div className="card p-6 space-y-4">
            <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
              Shipment Items &amp; Pipeline Balance Control
            </h2>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th className="text-center align-middle">Product / Item</th>
                    <th className="text-center align-middle">Pipeline Qty</th>
                    <th className="text-center align-middle">Prev. Shipped</th>
                    <th className="text-center align-middle">Current Shipment Qty</th>
                    <th className="text-center align-middle">Cumulative Shipped</th>
                    <th className="text-center align-middle">Outstanding Pipeline</th>
                    <th className="text-center align-middle">UOM</th>
                    {!isNew && <th className="text-center align-middle">Received</th>}
                    {!isNew && <th className="text-center align-middle">Accepted</th>}
                    {!isNew && <th className="text-center align-middle">Rejected</th>}
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={isNew ? 7 : 10} className="text-center py-6 text-slate-500">
                        Select a Procurement Pipeline to load items.
                      </td>
                    </tr>
                  ) : (
                    items.map((it, idx) => {
                      const prev = Number(it.previously_shipped_qty || 0);
                      const curr = Number(it.shipped_qty || 0);
                      const cum = prev + curr;
                      const out = Math.max(0, Number(it.pipeline_qty || 0) - cum);
                      const isOver = cum > Number(it.pipeline_qty || 0) + 1e-6;
                      return (
                        <tr key={idx} className={isOver ? "bg-amber-50/60 dark:bg-amber-950/20" : ""}>
                          <td className="text-center align-middle">
                            <div className="font-medium">{it.item_name}</div>
                            <div className="text-xs text-slate-500">{it.item_code}</div>
                          </td>
                          <td className="text-center align-middle">{Number(it.pipeline_qty || 0).toLocaleString()}</td>
                          <td className="text-center align-middle text-slate-600">{prev.toLocaleString()}</td>
                          <td className="w-40 text-center align-middle">
                            <input
                              type="number"
                              step="0.0001"
                              min="0"
                              className="input text-center mx-auto"
                              value={it.shipped_qty}
                              disabled={isLocked || hasReceivedGoods}
                              onChange={(e) => {
                                const val = e.target.value === "" ? 0 : Number(e.target.value);
                                setItems((prevList) => {
                                  const next = [...prevList];
                                  next[idx] = { ...next[idx], shipped_qty: val };
                                  return next;
                                });
                              }}
                            />
                          </td>
                          <td className={`text-center align-middle font-semibold ${isOver ? "text-amber-700" : "text-sky-700"}`}>
                            {cum.toLocaleString()}
                          </td>
                          <td className="text-center align-middle font-semibold text-amber-700">
                            {out.toLocaleString()}
                          </td>
                          <td className="text-center align-middle">{it.uom}</td>
                          {!isNew && (
                            <td className="text-center align-middle">{Number(it.received_qty || 0).toLocaleString()}</td>
                          )}
                          {!isNew && (
                            <td className="text-center align-middle text-emerald-700 font-medium">
                              {Number(it.accepted_qty || 0).toLocaleString()}
                            </td>
                          )}
                          {!isNew && (
                            <td className="text-center align-middle text-red-600 font-medium">
                              {Number(it.rejected_qty || 0).toLocaleString()}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Linked GRNs & Purchase Bills */}
          {!isNew && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="card p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">Material Receipts (GRNs)</h3>
                  {!["DRAFT", "CANCELLED", "FULLY_RECEIVED"].includes(formData.status) && (
                    <Link
                      to={`/inventory/grn-import/new?import_shipment_id=${id}`}
                      className="btn btn-sm btn-primary"
                    >
                      + New GRN
                    </Link>
                  )}
                </div>
                {linkedGrns.length === 0 ? (
                  <p className="text-sm text-slate-500">No Material Receipts recorded yet.</p>
                ) : (
                  <table className="table text-sm">
                    <thead>
                      <tr>
                        <th>GRN No</th>
                        <th>Date</th>
                        <th>Received</th>
                        <th>Accepted</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {linkedGrns.map((g) => (
                        <tr key={g.id}>
                          <td>
                            <Link
                              to={`/inventory/grn-import/${g.id}?mode=view`}
                              className="text-brand-700 hover:underline font-medium"
                            >
                              {g.grn_no}
                            </Link>
                          </td>
                          <td>{toISODate(g.grn_date)}</td>
                          <td className="text-right">{Number(g.qty_received || 0).toLocaleString()}</td>
                          <td className="text-right">{Number(g.qty_accepted || 0).toLocaleString()}</td>
                          <td>{g.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="card p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">Linked Purchase Bills</h3>
                  <Link
                    to={`/purchase/purchase-bills-import/new?import_shipment_id=${id}`}
                    className="btn btn-sm btn-outline"
                  >
                    + New Purchase Bill
                  </Link>
                </div>
                {linkedBills.length === 0 ? (
                  <p className="text-sm text-slate-500">No Purchase Bills linked yet.</p>
                ) : (
                  <table className="table text-sm">
                    <thead>
                      <tr>
                        <th>Bill No</th>
                        <th>Date</th>
                        <th>Net Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {linkedBills.map((b) => (
                        <tr key={b.id}>
                          <td>
                            <Link
                              to={`/purchase/purchase-bills-import/${b.id}`}
                              className="text-brand-700 hover:underline font-medium"
                            >
                              {b.bill_no}
                            </Link>
                          </td>
                          <td>{toISODate(b.bill_date)}</td>
                          <td className="text-right">{Number(b.net_amount || 0).toLocaleString()}</td>
                          <td>{b.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-between">
            <div>
              {!isNew && !["CANCELLED", "FULLY_RECEIVED"].includes(formData.status) && !hasReceivedGoods && (
                <button type="button" className="btn btn-danger" onClick={handleCancelShipment}>
                  <XCircle size={16} className="mr-1.5" />
                  Cancel Shipment
                </button>
              )}
            </div>
            {!isLocked && (
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={16} className="mr-1.5" />
                {saving ? "Saving..." : isNew ? "Save Import Shipment" : "Update Import Shipment"}
              </button>
            )}
          </div>
        </form>
      )}

      {showAttach && !isNew && (
        <DocumentAttachmentsModal
          open={showAttach}
          onClose={() => setShowAttach(false)}
          docType="import-shipment"
          docId={id}
        />
      )}
    </div>
  );
}
