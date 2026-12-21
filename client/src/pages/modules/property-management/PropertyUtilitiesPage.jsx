import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Gauge, Plus, Receipt, X, Zap } from "lucide-react";
import { api } from "../../../api/client.js";
import { toast } from "react-toastify";
import MobileMovingCarousel from "@/components/MobileMovingCarousel";

export default function PropertyUtilitiesPage() {
  const navigate = useNavigate();
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = `${today.slice(0, 8)}01`;
  const [tab, setTab] = useState("meters");
  const [meters, setMeters] = useState([]);
  const [readings, setReadings] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [purchaseSummary, setPurchaseSummary] = useState({});
  const [properties, setProperties] = useState([]);
  const [spaces, setSpaces] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [purchaseError, setPurchaseError] = useState("");
  const [showMeterModal, setShowMeterModal] = useState(false);
  const [showReadingModal, setShowReadingModal] = useState(false);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [purchaseFilters, setPurchaseFilters] = useState({ from_date: monthStart, to_date: today, property_id: "" });
  const [purchaseFilterForm, setPurchaseFilterForm] = useState({ from_date: monthStart, to_date: today, property_id: "" });

  const [meterForm, setMeterForm] = useState({
    property_id: "",
    space_id: "",
    tenant_id: "",
    meter_scope: "SUBMETER",
    meter_code: "",
    utility_type: "ELECTRICITY_GRID",
    unit_of_measure: "kWh",
    tariff_rate_per_unit: "",
    location_description: "",
  });

  const [readingForm, setReadingForm] = useState({
    meter_id: "",
    reading_date: new Date().toISOString().slice(0, 10),
    previous_reading: "",
    current_reading: "",
    tariff_rate: "",
    notes: "",
  });

  const [purchaseForm, setPurchaseForm] = useState({
    property_id: "",
    meter_id: "",
    purchase_date: today,
    amount_paid: "",
    units_purchased: "",
    reference_no: "",
    notes: "",
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, rRes, pRes, sRes, tRes] = await Promise.all([
        api.get("/property-management/pm/utilities/meters").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/pm/utilities/readings").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/spaces").catch(() => ({ data: { data: [] } })),
        api.get("/property-management/space/tenants").catch(() => ({ data: { data: [] } })),
      ]);
      setMeters(mRes.data?.data || []);
      setReadings(rRes.data?.data || []);
      setProperties(pRes.data?.data || []);
      setSpaces(sRes.data?.data || []);
      setTenants(tRes.data?.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const loadPurchases = useCallback(async () => {
    setPurchaseLoading(true);
    setPurchaseError("");
    try {
      const res = await api.get("/property-management/pm/utilities/electricity-purchases", {
        params: purchaseFilters,
      });
      setPurchases(res.data?.data || []);
      setPurchaseSummary(res.data?.summary || {});
    } catch (err) {
      const message = err?.response?.data?.message || "Could not load prepaid electricity purchases.";
      setPurchaseError(message);
      toast.error(message);
    } finally {
      setPurchaseLoading(false);
    }
  }, [purchaseFilters]);

  useEffect(() => {
    loadPurchases();
  }, [loadPurchases]);

  const handleSaveMeter = async (e) => {
    e.preventDefault();
    try {
      await api.post("/property-management/pm/utilities/meters", meterForm);
      toast.success("Utility meter registered");
      setShowMeterModal(false);
      setMeterForm({ property_id: "", space_id: "", tenant_id: "", meter_scope: "SUBMETER", meter_code: "", utility_type: "ELECTRICITY_GRID", unit_of_measure: "kWh", tariff_rate_per_unit: "", location_description: "" });
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save meter");
    }
  };

  const handleSaveReading = async (e) => {
    e.preventDefault();
    try {
      await api.post("/property-management/pm/utilities/readings", readingForm);
      toast.success("Meter reading recorded");
      setShowReadingModal(false);
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to record reading");
    }
  };

  const handleSavePurchase = async (e) => {
    e.preventDefault();
    try {
      await api.post("/property-management/pm/utilities/electricity-purchases", purchaseForm);
      toast.success("Prepaid electricity purchase recorded");
      setShowPurchaseModal(false);
      setPurchaseForm({
        property_id: "",
        meter_id: "",
        purchase_date: today,
        amount_paid: "",
        units_purchased: "",
        reference_no: "",
        notes: "",
      });
      loadPurchases();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to record electricity purchase");
    }
  };

  const handleBillTenants = async () => {
    try {
      const res = await api.post("/property-management/pm/utilities/bill-tenants", {});
      toast.success(`Generated ${res.data?.billedCount || 0} utility bill(s) for tenants`);
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to generate utility bills");
    }
  };

  const unbilledCount = readings.filter((r) => !r.billed && r.tenant_id && Number(r.total_cost) > 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => navigate("/property-management")} className="btn btn-secondary btn-sm">
            <ArrowLeft size={16} /> Back
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Gauge className="w-6 h-6 text-amber-500" /> Utilities &amp; Sub-Meter Billing
            </h1>
            <p className="text-xs text-slate-500">Manage main &amp; tenant sub-meters, log readings, and auto-bill utility consumption.</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={handleBillTenants} disabled={unbilledCount === 0} className="btn btn-outline btn-sm gap-1">
            <Receipt size={14} /> Bill Unbilled ({unbilledCount})
          </button>
          <button type="button" onClick={() => setShowReadingModal(true)} className="btn btn-secondary btn-sm gap-1">
            <Plus size={14} /> Log Reading
          </button>
          <button type="button" onClick={() => setShowMeterModal(true)} className="btn btn-primary btn-sm gap-1">
            <Plus size={14} /> Register Meter
          </button>
          {tab === "purchases" && (
            <button type="button" onClick={() => setShowPurchaseModal(true)} className="btn btn-primary btn-sm gap-1">
              <Plus size={14} /> Record Purchase
            </button>
          )}
        </div>
      </div>

      <MobileMovingCarousel data-page-carousel gridColsClass="md:grid-cols-3" gapClass="gap-4">
        {[
          { label: "Registered Meters", val: meters.length },
          { label: "Tenant Sub-Meters", val: meters.filter((m) => m.tenant_id).length },
          { label: "Unbilled Readings", val: unbilledCount },
        ].map((s) => (
          <div key={s.label} className="card p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-smoky-card">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{s.label}</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{s.val}</p>
          </div>
        ))}
      </MobileMovingCarousel>

      <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
        {["meters", "readings", "purchases"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize ${tab === k ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs" : "text-slate-500"}`}
          >
            {k === "meters" ? `Meters (${meters.length})` : k === "readings" ? `Readings (${readings.length})` : `Prepaid purchases (${purchases.length})`}
          </button>
        ))}
      </div>

      {tab === "purchases" && (
        <section className="space-y-4">
          <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Prepaid electricity purchases</h2>
              <p className="mt-1 text-xs text-slate-500">Review kWh purchased and payments made for the selected period.</p>
            </div>
            <form
              className="grid w-full grid-cols-1 gap-3 sm:w-auto sm:grid-cols-2 lg:grid-cols-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (purchaseFilterForm.from_date && purchaseFilterForm.to_date && purchaseFilterForm.from_date > purchaseFilterForm.to_date) {
                  toast.error("Start date must be on or before end date");
                  return;
                }
                setPurchaseFilters(purchaseFilterForm);
              }}
            >
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                From
                <input
                  type="date"
                  className="input mt-1 w-full text-xs"
                  value={purchaseFilterForm.from_date}
                  onChange={(e) => setPurchaseFilterForm((f) => ({ ...f, from_date: e.target.value }))}
                />
              </label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                To
                <input
                  type="date"
                  className="input mt-1 w-full text-xs"
                  value={purchaseFilterForm.to_date}
                  onChange={(e) => setPurchaseFilterForm((f) => ({ ...f, to_date: e.target.value }))}
                />
              </label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Property
                <select
                  className="input mt-1 w-full text-xs"
                  value={purchaseFilterForm.property_id}
                  onChange={(e) => setPurchaseFilterForm((f) => ({ ...f, property_id: e.target.value }))}
                >
                  <option value="">All properties</option>
                  {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
                </select>
              </label>
              <button type="submit" className="btn btn-secondary btn-sm self-end">Apply filters</button>
            </form>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {[
              { label: "Total kWh purchased", value: Number(purchaseSummary.total_units_purchased || 0).toLocaleString(undefined, { maximumFractionDigits: 3 }) },
              { label: "Total amount paid", value: Number(purchaseSummary.total_amount_paid || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
              { label: "Purchases recorded", value: Number(purchaseSummary.purchase_count || 0).toLocaleString() },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-semibold text-slate-500">{item.label}</p>
                <p className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">{item.value}</p>
              </div>
            ))}
          </div>
          {purchaseError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{purchaseError}</p>}
        </section>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
        {tab === "meters" ? (
          <table className="table w-full text-xs">
            <thead>
              <tr>
                <th>Meter Code</th>
                <th>Property</th>
                <th>Unit / Tenant</th>
                <th>Type</th>
                <th className="text-right">Tariff</th>
                <th className="text-right">Last Reading</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="text-center py-8 text-slate-400">Loading...</td></tr>
              ) : meters.length === 0 ? (
                <tr><td colSpan={7} className="text-center py-8 text-slate-400">No utility meters registered.</td></tr>
              ) : (
                meters.map((m) => (
                  <tr key={m.id}>
                    <td className="font-mono font-bold">{m.meter_code}</td>
                    <td>{m.property_name || "—"}</td>
                    <td>{m.tenant_name || m.space_name || "Common / Main"}</td>
                    <td>{m.utility_type}</td>
                    <td className="text-right font-mono">{Number(m.tariff_rate_per_unit || 0).toFixed(2)} / {m.unit_of_measure}</td>
                    <td className="text-right font-mono">{m.last_reading ?? "—"}</td>
                    <td><span className="badge badge-xs">{m.status}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : tab === "readings" ? (
          <table className="table w-full text-xs">
            <thead>
              <tr>
                <th>Date</th>
                <th>Meter</th>
                <th>Property / Tenant</th>
                <th className="text-right">Prev</th>
                <th className="text-right">Current</th>
                <th className="text-right">Consumption</th>
                <th className="text-right">Cost</th>
                <th>Billed</th>
              </tr>
            </thead>
            <tbody>
              {readings.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-8 text-slate-400">No readings recorded.</td></tr>
              ) : (
                readings.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono">{String(r.reading_date).slice(0, 10)}</td>
                    <td className="font-mono font-bold">{r.meter_code}</td>
                    <td>{r.property_name} {r.tenant_name ? `(${r.tenant_name})` : ""}</td>
                    <td className="text-right font-mono">{r.previous_reading}</td>
                    <td className="text-right font-mono">{r.current_reading}</td>
                    <td className="text-right font-mono">{r.consumption} {r.unit_of_measure}</td>
                    <td className="text-right font-mono font-bold">{Number(r.total_cost || 0).toLocaleString()}</td>
                    <td>{r.billed ? <span className="badge badge-success badge-xs">Billed</span> : <span className="badge badge-ghost badge-xs">Pending</span>}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        ) : (
          <table className="table w-full text-xs">
            <thead>
              <tr>
                <th>Date</th>
                <th>Property</th>
                <th>Meter</th>
                <th className="text-right">Units bought (kWh)</th>
                <th className="text-right">Amount paid</th>
                <th>Reference</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {purchaseLoading ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-400">Loading purchases...</td></tr>
              ) : purchases.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-400">{purchaseError || "No electricity purchases recorded for this period."}</td></tr>
              ) : purchases.map((purchase) => (
                <tr key={purchase.id}>
                  <td className="font-mono">{String(purchase.purchase_date).slice(0, 10)}</td>
                  <td>{purchase.property_name || "—"}</td>
                  <td>{purchase.meter_code || "—"}</td>
                  <td className="text-right font-mono">{Number(purchase.units_purchased || 0).toLocaleString(undefined, { maximumFractionDigits: 3 })}</td>
                  <td className="text-right font-mono font-bold">{Number(purchase.amount_paid || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td>{purchase.reference_no || "—"}</td>
                  <td>{purchase.notes || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showMeterModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveMeter} className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 space-y-3 border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">Register Utility Meter</h3>
              <button type="button" onClick={() => setShowMeterModal(false)}><X size={18} /></button>
            </div>
            <select required className="input w-full text-xs" value={meterForm.property_id} onChange={(e) => setMeterForm((f) => ({ ...f, property_id: e.target.value }))}>
              <option value="">-- Select Property --</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <select className="input w-full text-xs" value={meterForm.space_id} onChange={(e) => setMeterForm((f) => ({ ...f, space_id: e.target.value }))}>
                <option value="">-- Unit (Optional) --</option>
                {spaces.filter((s) => !meterForm.property_id || String(s.property_id) === String(meterForm.property_id)).map((s) => <option key={s.id} value={s.id}>{s.space_name}</option>)}
              </select>
              <select className="input w-full text-xs" value={meterForm.tenant_id} onChange={(e) => setMeterForm((f) => ({ ...f, tenant_id: e.target.value }))}>
                <option value="">-- Tenant (Optional) --</option>
                {tenants.filter((t) => !meterForm.property_id || String(t.property_id) === String(meterForm.property_id)).map((t) => <option key={t.id} value={t.id}>{t.tenant_name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder="Meter Code *" className="input w-full text-xs" value={meterForm.meter_code} onChange={(e) => setMeterForm((f) => ({ ...f, meter_code: e.target.value }))} />
              <select className="input w-full text-xs" value={meterForm.utility_type} onChange={(e) => setMeterForm((f) => ({ ...f, utility_type: e.target.value }))}>
                <option value="ELECTRICITY_GRID">Electricity</option>
                <option value="WATER">Water</option>
                <option value="GAS">Gas</option>
                <option value="SOLAR">Solar</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input placeholder="Unit (kWh / m³)" className="input w-full text-xs" value={meterForm.unit_of_measure} onChange={(e) => setMeterForm((f) => ({ ...f, unit_of_measure: e.target.value }))} />
              <input type="number" step="0.01" placeholder="Tariff Rate / Unit" className="input w-full text-xs" value={meterForm.tariff_rate_per_unit} onChange={(e) => setMeterForm((f) => ({ ...f, tariff_rate_per_unit: e.target.value }))} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowMeterModal(false)} className="btn btn-secondary btn-sm">Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm">Save Meter</button>
            </div>
          </form>
        </div>
      )}

      {showReadingModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveReading} className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-3 border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">Record Meter Reading</h3>
              <button type="button" onClick={() => setShowReadingModal(false)}><X size={18} /></button>
            </div>
            <select
              required
              className="input w-full text-xs"
              value={readingForm.meter_id}
              onChange={(e) => {
                const m = meters.find((x) => String(x.id) === e.target.value);
                setReadingForm((f) => ({
                  ...f,
                  meter_id: e.target.value,
                  previous_reading: m?.last_reading ?? "",
                  tariff_rate: m?.tariff_rate_per_unit ?? "",
                }));
              }}
            >
              <option value="">-- Select Meter --</option>
              {meters.map((m) => <option key={m.id} value={m.id}>{m.meter_code} ({m.property_name})</option>)}
            </select>
            <input type="date" className="input w-full text-xs" value={readingForm.reading_date} onChange={(e) => setReadingForm((f) => ({ ...f, reading_date: e.target.value }))} />
            <div className="grid grid-cols-2 gap-3">
              <input type="number" step="0.01" required placeholder="Previous Reading" className="input w-full text-xs" value={readingForm.previous_reading} onChange={(e) => setReadingForm((f) => ({ ...f, previous_reading: e.target.value }))} />
              <input type="number" step="0.01" required placeholder="Current Reading" className="input w-full text-xs" value={readingForm.current_reading} onChange={(e) => setReadingForm((f) => ({ ...f, current_reading: e.target.value }))} />
            </div>
            <input type="number" step="0.01" placeholder="Tariff Rate" className="input w-full text-xs" value={readingForm.tariff_rate} onChange={(e) => setReadingForm((f) => ({ ...f, tariff_rate: e.target.value }))} />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowReadingModal(false)} className="btn btn-secondary btn-sm">Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm">Save Reading</button>
            </div>
          </form>
        </div>
      )}

      {showPurchaseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form onSubmit={handleSavePurchase} className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">Record prepaid electricity purchase</h3>
                <p className="mt-1 text-xs text-slate-500">Enter the payment amount and the kWh credited.</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setShowPurchaseModal(false)}><X size={18} /></button>
            </div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Property *
              <select
                required
                className="input mt-1 w-full text-xs"
                value={purchaseForm.property_id}
                onChange={(e) => setPurchaseForm((f) => ({ ...f, property_id: e.target.value, meter_id: "" }))}
              >
                <option value="">Select property</option>
                {properties.map((p) => <option key={p.id} value={p.id}>{p.property_name}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Electricity meter (optional)
                <select
                  className="input mt-1 w-full text-xs"
                  value={purchaseForm.meter_id}
                  onChange={(e) => setPurchaseForm((f) => ({ ...f, meter_id: e.target.value }))}
                >
                  <option value="">Property / meter not listed</option>
                  {meters
                    .filter((m) => String(m.property_id) === String(purchaseForm.property_id) && String(m.utility_type || "").toUpperCase().startsWith("ELECTRICITY"))
                    .map((m) => <option key={m.id} value={m.id}>{m.meter_code}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Purchase date *
                <input required type="date" className="input mt-1 w-full text-xs" value={purchaseForm.purchase_date} onChange={(e) => setPurchaseForm((f) => ({ ...f, purchase_date: e.target.value }))} />
              </label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Amount paid *
                <input required min="0.01" step="0.01" type="number" className="input mt-1 w-full text-xs" value={purchaseForm.amount_paid} onChange={(e) => setPurchaseForm((f) => ({ ...f, amount_paid: e.target.value }))} />
              </label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Electricity bought (kWh) *
                <input required min="0.001" step="0.001" type="number" className="input mt-1 w-full text-xs" value={purchaseForm.units_purchased} onChange={(e) => setPurchaseForm((f) => ({ ...f, units_purchased: e.target.value }))} />
              </label>
            </div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Token / transaction reference
              <input className="input mt-1 w-full text-xs" value={purchaseForm.reference_no} onChange={(e) => setPurchaseForm((f) => ({ ...f, reference_no: e.target.value }))} />
            </label>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Notes
              <textarea rows={2} className="input mt-1 w-full text-xs" value={purchaseForm.notes} onChange={(e) => setPurchaseForm((f) => ({ ...f, notes: e.target.value }))} />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowPurchaseModal(false)} className="btn btn-secondary btn-sm">Cancel</button>
              <button type="submit" className="btn btn-primary btn-sm"><Zap size={14} /> Save purchase</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
