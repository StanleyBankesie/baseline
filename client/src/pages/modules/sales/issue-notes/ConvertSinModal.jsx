import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { api } from "api/client";
import { useExchangeRate } from "@/hooks/useExchangeRate";
import { X, Search, ArrowRightCircle, Loader2, FileText, ArrowLeft } from "lucide-react";

/**
 * Shared modal to convert a posted Sales Issue Note (SIN) into either
 * a Sales Order (mode="order") or directly into a Sales Invoice (mode="invoice").
 * Lets the user select a SIN, review/adjust quantities, unit prices, and tax_amount
 * before saving the conversion.
 */
export default function ConvertSinModal({ mode = "invoice", onClose, onConverted }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedSin, setSelectedSin] = useState(null);
  const [loadingLines, setLoadingLines] = useState(false);
  const [convertLines, setConvertLines] = useState([]);
  const [converting, setConverting] = useState(false);
  const [taxes, setTaxes] = useState([]);
  const [priceTypes, setPriceTypes] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [priceType, setPriceType] = useState("RETAIL");
  const [paymentType, setPaymentType] = useState("CREDIT");
  const [currencyId, setCurrencyId] = useState("");
  const [exchangeRate, setExchangeRate] = useState(1);
  const { getExchangeRate } = useExchangeRate();

  const selectedCurrency = currencies.find((c) => String(c.id) === String(currencyId));
  const currencyCode = String(
    selectedCurrency?.code || selectedCurrency?.currency_code || "GHS",
  ).toUpperCase();
  const currencySymbol =
    selectedCurrency?.symbol ||
    (currencyCode === "USD"
      ? "$"
      : currencyCode === "EUR"
        ? "€"
        : currencyCode === "GBP"
          ? "£"
          : currencyCode === "GHS"
            ? "GH₵"
            : `${currencyCode} `);

  const isOrder = mode === "order";
  const title = isOrder
    ? "Convert Sales Issue to Sales Order"
    : "Convert Sales Issue to Sales Invoice";
  const actionLabel = isOrder ? "Confirm & Create Sales Order" : "Confirm & Create Sales Invoice";

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const [pendRes, taxRes, ptRes, currRes] = await Promise.allSettled([
          api.get("/sales/issue-notes/pending-documentation"),
          api.get(`/finance/tax-codes?form=${isOrder ? "SALES_ORDER" : "INVOICE"}`),
          api.get("/sales/price-types"),
          api.get("/finance/currencies"),
        ]);
        if (!active) return;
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
        if (ptRes.status === "fulfilled") {
          const list = Array.isArray(ptRes.value.data?.items) ? ptRes.value.data.items : [];
          setPriceTypes(list);
          const retail = list.find(
            (pt) => String(pt.name || pt.price_type || "").toUpperCase() === "RETAIL",
          );
          if (retail) setPriceType(retail.name || retail.price_type || "RETAIL");
        }
        if (currRes.status === "fulfilled") {
          const arr = Array.isArray(currRes.value.data?.items) ? currRes.value.data.items : [];
          setCurrencies(arr);
          const cedi =
            arr.find((c) => String(c.code || c.currency_code || "").toUpperCase() === "GHS") ||
            arr.find((c) => /ghana|cedi/i.test(String(c.name || c.currency_name || ""))) ||
            arr[0];
          if (cedi) setCurrencyId(String(cedi.id));
        }
        if (pendRes.status === "fulfilled") {
          const rows = pendRes.value.data?.items || [];
          const convertible = rows.filter((r) => {
            const issued = Number(r.total_qty_issued || 0);
            const convertedSo = Number(r.total_qty_converted_so || 0);
            const invoiced = Number(r.total_qty_invoiced || 0);
            return issued > Math.max(convertedSo, invoiced);
          });
          setItems(convertible);
        }
      } catch (err) {
        toast.error(err?.response?.data?.message || "Failed to load Sales Issue Notes");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isOrder]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (r) =>
        String(r.sin_no || "").toLowerCase().includes(q) ||
        String(r.customer_name || "").toLowerCase().includes(q) ||
        String(r.warehouse_name || "").toLowerCase().includes(q),
    );
  }, [items, search]);

  const handleSelectSin = async (sin) => {
    try {
      setLoadingLines(true);
      setSelectedSin(sin);
      const res = await api.get(`/sales/issue-notes/${sin.id}`);
      const detail = res.data?.item || res.data || {};
      const rawLines = (detail.lines || [])
        .map((l) => {
          const remaining = Math.max(
            0,
            Number(l.qty_issued || 0) -
              Math.max(Number(l.qty_converted_so || 0), Number(l.qty_invoiced || 0)),
          );
          return { l, remaining };
        })
        .filter((x) => x.remaining > 0);

      if (rawLines.length === 0) {
        toast.info("All issued quantities for this SIN have already been converted.");
        setSelectedSin(null);
        return;
      }

      const lines = await Promise.all(
        rawLines.map(async ({ l, remaining }) => {
          let taxId = taxes[0]?.value ? String(taxes[0].value) : "";
          let taxRate = taxes[0]?.rate || 0;
          try {
            const tr = await api.get(`/finance/item-tax/${l.item_id}`);
            const itemTax = tr.data?.tax;
            if (itemTax) {
              const matched =
                taxes.find((t) => String(t.value) === String(itemTax.id)) ||
                taxes.find((t) => t.code === itemTax.tax_code);
              if (matched) {
                taxId = String(matched.value);
                taxRate = matched.rate;
              }
            }
          } catch {}
          const unitPrice = Number(l.unit_price || 0);
          const taxAmount = Math.round(remaining * unitPrice * (taxRate / 100) * 100) / 100;
          return {
            sin_line_id: l.id,
            item_id: l.item_id,
            item_name: l.item_name || `Item #${l.item_id}`,
            remaining,
            qty: remaining,
            unit_price: unitPrice,
            discount_percent: 0,
            tax_id: taxId,
            tax_amount: taxAmount,
          };
        }),
      );
      setConvertLines(lines);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load SIN lines");
      setSelectedSin(null);
    } finally {
      setLoadingLines(false);
    }
  };

  const updateLine = (idx, field, value) => {
    setConvertLines((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, [field]: value };
        if (field === "qty" || field === "unit_price" || field === "tax_id") {
          const tObj = taxes.find((t) => String(t.value) === String(next.tax_id));
          const rate = tObj ? Number(tObj.rate || 0) : 0;
          const q = Number(next.qty || 0);
          const p = Number(next.unit_price || 0);
          next.tax_amount = Math.round(q * p * (rate / 100) * 100) / 100;
        }
        return next;
      }),
    );
  };

  const totals = useMemo(() => {
    return convertLines.reduce(
      (acc, l) => {
        const qty = Number(l.qty || 0);
        const price = Number(l.unit_price || 0);
        const tax = Number(l.tax_amount || 0);
        const sub = qty * price;
        acc.subTotal += sub;
        acc.taxTotal += tax;
        acc.grandTotal += sub + tax;
        return acc;
      },
      { subTotal: 0, taxTotal: 0, grandTotal: 0 },
    );
  }, [convertLines]);

  useEffect(() => {
    if (!currencyId || currencies.length === 0) return;
    const selected = currencies.find((c) => String(c.id) === String(currencyId));
    const base = currencies.find((c) => Number(c.is_base) === 1 || c.is_base === true);
    if (!selected || !base) return;
    if ((selected.code || selected.currency_code) === (base.code || base.currency_code)) {
      setExchangeRate(1);
      return;
    }
    getExchangeRate(selected.code || selected.currency_code, base.code || base.currency_code).then(
      (rate) => {
        if (rate) setExchangeRate(rate);
      },
    );
  }, [currencyId, currencies]);

  const handleConfirmConvert = async () => {
    const activeLines = convertLines.filter((l) => Number(l.qty) > 0);
    if (activeLines.length === 0) {
      return toast.warning("Enter a quantity greater than 0 for at least one line.");
    }
    try {
      setConverting(true);
      const endpoint = isOrder ? "convert-to-order" : "convert-to-invoice";
      const res = await api.post(`/sales/issue-notes/${selectedSin.id}/${endpoint}`, {
        price_type: priceType || "RETAIL",
        payment_type: paymentType || "CREDIT",
        currency_id: currencyId ? Number(currencyId) : 4,
        exchange_rate: Number(exchangeRate || 1),
        lines: activeLines.map((l) => ({
          sin_line_id: l.sin_line_id,
          qty: Number(l.qty),
          unit_price: Number(l.unit_price || 0),
          discount_percent: Number(l.discount_percent || 0),
          tax_id: l.tax_id ? Number(l.tax_id) : null,
          tax_amount: Number(l.tax_amount || 0),
        })),
      });
      toast.success(
        isOrder
          ? `Converted ${selectedSin.sin_no} to Sales Order ${res.data?.order_no || ""}`
          : `Converted ${selectedSin.sin_no} to Sales Invoice ${res.data?.invoice_no || ""}`,
      );
      onClose();
      if (onConverted) {
        try {
          await onConverted(res.data);
        } catch {}
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to convert Sales Issue Note");
    } finally {
      setConverting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            {selectedSin && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSin(null);
                  setConvertLines([]);
                }}
                className="btn btn-ghost btn-xs inline-flex items-center gap-1"
              >
                <ArrowLeft size={14} /> Back
              </button>
            )}
            <FileText size={20} className="text-brand-900 dark:text-brand-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {selectedSin ? `${title} — ${selectedSin.sin_no}` : title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn btn-ghost btn-sm btn-circle"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {!selectedSin ? (
          <>
            <div className="p-4 border-b border-slate-200 dark:border-slate-800">
              <div className="relative">
                <Search
                  size={16}
                  className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by SIN #, customer, or warehouse..."
                  className="input input-bordered input-sm w-full pl-9"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {loading ? (
                <div className="py-12 text-center text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 size={18} className="animate-spin" /> Loading convertible Sales Issue Notes...
                </div>
              ) : filtered.length === 0 ? (
                <div className="py-12 text-center text-slate-500">
                  No posted Sales Issue Notes awaiting conversion.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="table table-sm w-full">
                    <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                      <tr>
                        <th>SIN #</th>
                        <th>Date</th>
                        <th>Customer</th>
                        <th>Warehouse</th>
                        <th className="text-right">Remaining Qty</th>
                        <th className="text-right">Expected Value</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filtered.map((sin) => {
                        const remainingQty = Math.max(
                          0,
                          Number(sin.total_qty_issued || 0) -
                            Number(sin.total_qty_converted_so || 0) -
                            Number(sin.total_qty_invoiced || 0),
                        );
                        return (
                          <tr key={sin.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <td className="font-mono font-semibold text-brand-700 dark:text-brand-400">
                              {sin.sin_no}
                            </td>
                            <td>{String(sin.issue_date || "").slice(0, 10)}</td>
                            <td>{sin.customer_name || "-"}</td>
                            <td>{sin.warehouse_name || "-"}</td>
                            <td className="text-right font-mono">{remainingQty.toFixed(2)}</td>
                            <td className="text-right font-mono font-semibold">
                              GH₵
                              {Number(sin.total_expected_amount || 0).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                              })}
                            </td>
                            <td className="text-right">
                              <button
                                type="button"
                                onClick={() => handleSelectSin(sin)}
                                className="btn btn-xs btn-primary inline-flex items-center gap-1"
                              >
                                <ArrowRightCircle size={13} /> Select
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-6 text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 px-4 py-2.5 rounded-lg">
                <span>
                  Customer: <strong className="text-slate-900 dark:text-slate-100">{selectedSin.customer_name || "-"}</strong>
                </span>
                <span>
                  Warehouse: <strong className="text-slate-900 dark:text-slate-100">{selectedSin.warehouse_name || "-"}</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Price Type
                  </label>
                  <select
                    value={priceType}
                    onChange={(e) => setPriceType(e.target.value)}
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
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Payment Type
                  </label>
                  <select
                    value={paymentType}
                    onChange={(e) => setPaymentType(e.target.value)}
                    className="select select-bordered select-xs w-full"
                  >
                    <option value="CASH">Cash</option>
                    <option value="CREDIT">Credit</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Currency
                  </label>
                  <select
                    value={currencyId}
                    onChange={(e) => setCurrencyId(e.target.value)}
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
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Exchange Rate
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    min="0"
                    value={exchangeRate}
                    onChange={(e) => setExchangeRate(e.target.value)}
                    className="input input-bordered input-xs w-full text-right"
                  />
                </div>
              </div>

              {loadingLines ? (
                <div className="py-12 text-center text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 size={18} className="animate-spin" /> Loading issued items...
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg">
                  <table className="table table-sm w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase">
                      <tr>
                        <th>Item</th>
                        <th className="text-right">Qty</th>
                        <th className="text-right">Unit Price</th>
                        <th>Tax</th>
                        <th className="text-right">Tax Amount</th>
                        <th className="text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {convertLines.map((cl, idx) => {
                        const lineTotal =
                          Number(cl.qty || 0) * Number(cl.unit_price || 0) +
                          Number(cl.tax_amount || 0);
                        return (
                          <tr key={cl.sin_line_id}>
                            <td className="font-medium">{cl.item_name}</td>
                            <td className="text-right font-mono font-semibold">
                              {cl.qty}
                            </td>
                            <td className="text-right">
                              <input
                                type="number"
                                step="any"
                                min={0}
                                value={cl.unit_price}
                                onChange={(e) => updateLine(idx, "unit_price", e.target.value)}
                                className="input input-bordered input-xs w-24 text-right"
                              />
                            </td>
                            <td>
                              <select
                                value={cl.tax_id || ""}
                                onChange={(e) => updateLine(idx, "tax_id", e.target.value)}
                                className="select select-bordered select-xs w-36"
                              >
                                <option value="">No Tax</option>
                                {taxes.map((t) => (
                                  <option key={t.value} value={t.value}>
                                    {t.label} ({t.rate}%)
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="text-right">
                              <input
                                type="number"
                                step="any"
                                min={0}
                                value={cl.tax_amount}
                                onChange={(e) => updateLine(idx, "tax_amount", e.target.value)}
                                className="input input-bordered input-xs w-24 text-right"
                              />
                            </td>
                            <td className="text-right font-mono font-semibold">
                              {currencySymbol}{lineTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex justify-end gap-6 text-sm pt-2">
                <div>
                  <span className="text-slate-500">Subtotal:</span>{" "}
                  <strong className="font-mono">
                    {currencySymbol}{totals.subTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Tax:</span>{" "}
                  <strong className="font-mono">
                    {currencySymbol}{totals.taxTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Total:</span>{" "}
                  <strong className="font-mono text-brand-900 dark:text-brand-400">
                    {currencySymbol}{totals.grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </strong>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="btn btn-sm btn-ghost"
                disabled={converting}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={converting || loadingLines}
                onClick={handleConfirmConvert}
                className="btn btn-sm btn-primary inline-flex items-center gap-1.5"
              >
                {converting && <Loader2 size={14} className="animate-spin" />}
                {converting ? "Converting..." : actionLabel}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
