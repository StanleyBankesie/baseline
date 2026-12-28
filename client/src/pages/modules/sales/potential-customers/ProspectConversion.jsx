/**
 * @fileoverview ProspectConversion component.
 * Converts a prospective customer into a full customer account,
 * conforming to the OmniSuite Apple HIG section-card form design.
 */

import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  UserCheck,
  UserSearch,
  User,
  MapPin,
  CreditCard,
  Eye,
  Mail,
  Phone,
  Building2,
  CheckCircle2,
  X,
} from "lucide-react";
import { api } from "../../../../api/client";
import { useGhanaCities } from "../../../../hooks/useGhanaCities";
import {
  GHANA_REGIONS,
  fetchWorldCountries,
} from "../../../../utils/locationLookups";
import { useDispatch } from "react-redux";
import { setRefresh } from "../../../../store/ui/refreshSlice.js";
import PhoneInput from "../../../../components/PhoneInput.jsx";
import { Button, SectionCard, FormField, ToggleSwitch } from "@/components/ui";

/**
 * ProspectConversion component
 *
 * @returns {JSX.Element} The rendered component
 */
export default function ProspectConversion() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { cities: ghanaCities } = useGhanaCities();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [prospects, setProspects] = useState([]);
  const [selectedProspectId, setSelectedProspectId] = useState("");
  const [priceTypes, setPriceTypes] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [countries, setCountries] = useState([]);
  const [zoneOptions, setZoneOptions] = useState([]);
  const [cityOptions, setCityOptions] = useState([]);
  const [customerTypes, setCustomerTypes] = useState([]);
  const [form, setForm] = useState({
    customer_code: "",
    customer_name: "",
    email: "",
    phone: "",
    is_active: true,
    address: "",
    city: "",
    state: "",
    zone: "",
    country: "",
    price_type_id: "",
    currency_id: "",
    customer_type: "Individual",
    contact_person: "",
    mobile: "",
    enforce_credit_limit: false,
    credit_limit: "0.00",
    payment_terms: "Net 30",
  });

  useEffect(() => {
    fetchProspects();
    fetchPriceTypes();
    fetchCurrencies();
    fetchZones();
    fetchCities();
    fetchCustomerTypes();
    fetchWorldCountries()
      .then((list) => setCountries(Array.isArray(list) ? list : []))
      .catch(() => {});
    fetchNextCode();
  }, []);

  async function fetchNextCode() {
    try {
      const response = await api.get("/sales/customers/next-code");
      if (response.data?.code) {
        update("customer_code", response.data.code);
      }
    } catch (err) {
      console.error("Error fetching next customer code", err);
    }
  }

  async function fetchProspects() {
    try {
      const response = await api.get("/sales/prospect-customers", {
        params: { active: "true" },
      });
      setProspects(
        Array.isArray(response.data?.items) ? response.data.items : [],
      );
    } catch (err) {
      console.error("Error fetching prospects", err);
    }
  }

  async function fetchPriceTypes() {
    try {
      const response = await api.get("/sales/price-types");
      setPriceTypes(
        Array.isArray(response.data?.items) ? response.data.items : [],
      );
    } catch (err) {
      console.error("Error fetching price types", err);
    }
  }

  async function fetchZones() {
    try {
      const res = await api.get("/sales/zones");
      const items = Array.isArray(res.data?.items) ? res.data.items : [];
      setZoneOptions(items.filter((z) => z.is_active).map((z) => z.zone_name));
    } catch (err) {
      console.error("Error fetching zones", err);
    }
  }

  async function fetchCities() {
    try {
      const res = await api.get("/sales/cities");
      const items = Array.isArray(res.data?.items) ? res.data.items : [];
      const activeNames = items
        .filter((c) => c.is_active !== 0 && c.is_active !== false)
        .map((c) => String(c.city_name || "").trim())
        .filter(Boolean);
      setCityOptions(activeNames);
    } catch (err) {
      console.error("Error fetching cities", err);
    }
  }

  async function fetchCustomerTypes() {
    try {
      const res = await api.get("/sales/customer-types");
      const items = Array.isArray(res.data?.items) ? res.data.items : [];
      const activeNames = items
        .filter((ct) => ct.is_active !== 0 && ct.is_active !== false)
        .map((ct) => String(ct.name || "").trim())
        .filter(Boolean);
      setCustomerTypes(activeNames);
    } catch (err) {
      console.error("Error fetching customer types", err);
    }
  }

  async function fetchCurrencies() {
    try {
      const response = await api.get("/finance/currencies");
      const arr = Array.isArray(response.data?.items)
        ? response.data.items
        : [];
      setCurrencies(arr);
      const base = arr.find((c) => Number(c.is_base) === 1);
      if (base) {
        update("currency_id", String(base.id));
      }
    } catch (err) {
      console.error("Error fetching currencies", err);
    }
  }

  const handleProspectChange = (id) => {
    setSelectedProspectId(id);
    if (!id) {
      setForm((prev) => ({
        ...prev,
        customer_name: "",
        email: "",
        phone: "",
        address: "",
        city: "",
        state: "",
        zone: "",
        country: "",
        contact_person: "",
        mobile: "",
        customer_type: customerTypes[0] || "Individual",
      }));
      return;
    }

    const p = prospects.find((x) => String(x.id) === String(id));
    if (p) {
      setForm((prev) => ({
        ...prev,
        customer_name: p.customer_name || p.prospect_customer || "",
        email: p.email || "",
        phone: p.phone || p.telephone || "",
        address: p.address || "",
        city: p.city || "",
        state: p.state || "",
        country: p.country || "",
        contact_person: p.contact_person || "",
        mobile: p.mobile || "",
        customer_type: p.customer_type || customerTypes[0] || "Individual",
        price_type_id: p.price_type_id || prev.price_type_id,
        currency_id: p.currency_id || prev.currency_id,
        credit_limit: p.credit_limit || "0.00",
        payment_terms: p.payment_terms || "Net 30",
        zone: p.zone || "",
      }));
    }
  };

  function update(name, value) {
    setForm((p) => ({ ...p, [name]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    if (loading) return;
    if (!form.customer_name) {
      setError("Please select a prospect or enter a customer name");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await api.post("/sales/customers", form);
      const createdId = res?.data?.id || res?.data?.item?.id || null;

      dispatch(setRefresh({ key: "customers", id: createdId || null }));
      navigate("/sales/customers", {
        replace: true,
      });
    } catch (err) {
      setError(
        err?.response?.data?.message || "Error converting prospect to customer",
      );
    } finally {
      setLoading(false);
    }
  }

  const customerTypeOptions = (() => {
    const baseOptions =
      customerTypes.length > 0 ? customerTypes : ["Individual", "Business"];
    const currentVal = String(form.customer_type || "").trim();
    return currentVal && !baseOptions.includes(currentVal)
      ? [currentVal, ...baseOptions]
      : baseOptions;
  })();

  const selectedProspect = selectedProspectId
    ? prospects.find((x) => String(x.id) === String(selectedProspectId))
    : null;

  const selectedPriceTypeName = form.price_type_id
    ? priceTypes.find((pt) => String(pt.id) === String(form.price_type_id))
        ?.name || form.price_type_id
    : null;

  const selectedCurrency = form.currency_id
    ? currencies.find((c) => String(c.id) === String(form.currency_id))
    : null;

  return (
    <div className="space-y-6 w-full">
      {/* Canonical Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <Button
            type="button"
            variant="secondary"
            size="md"
            icon={<ArrowLeft className="w-4 h-4" />}
            onClick={() => window.history.back()}
          >
            Back
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
              <UserCheck className="w-6 h-6 text-brand-900 dark:text-brand-400" />
              <span>Prospect Conversion</span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Convert a prospective customer into a full customer account
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="alert alert-error rounded-xl">
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={submit} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Main Form Column */}
          <div className="lg:col-span-2 space-y-6">
            <fieldset
              disabled={loading}
              className="min-w-0 border-0 p-0 m-0 space-y-6"
            >
              {/* Section 0: Prospect Selection */}
              <SectionCard
                icon={UserSearch}
                title="Select Prospect"
                description="Choose an active prospective customer to pre-fill account details"
                badge={`${prospects.length} Active`}
                action={
                  selectedProspectId ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      icon={<X className="w-3.5 h-3.5" />}
                      onClick={() => handleProspectChange("")}
                    >
                      Clear
                    </Button>
                  ) : null
                }
              >
                <div className="space-y-4">
                  <FormField
                    label="Prospect to Convert"
                    hint="Pre-fills form fields below"
                  >
                    <select
                      className="input w-full"
                      value={selectedProspectId}
                      onChange={(e) => handleProspectChange(e.target.value)}
                    >
                      <option value="">-- Choose a Prospect --</option>
                      {prospects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.customer_name || p.prospect_customer}{" "}
                          {p.customer_code ? `(${p.customer_code})` : ""}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  {selectedProspect && (
                    <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 text-xs text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        Loaded details from{" "}
                        <strong className="font-semibold">
                          {selectedProspect.customer_name ||
                            selectedProspect.prospect_customer}
                        </strong>
                        . Review or update any fields below before completing
                        conversion.
                      </span>
                    </div>
                  )}
                </div>
              </SectionCard>

              {/* Section 1: Basic Information */}
              <SectionCard
                icon={User}
                title="Basic Information"
                description="Customer account identity and primary contact details"
                badge={form.customer_code || "Auto Code"}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <FormField label="Customer Code" hint="Auto-generated if empty">
                    <input
                      className="input w-full"
                      value={form.customer_code || ""}
                      onChange={(e) => update("customer_code", e.target.value)}
                      placeholder="Auto-generated if empty"
                    />
                  </FormField>

                  <FormField label="Customer Name" required>
                    <input
                      className="input w-full"
                      placeholder="Enter customer or company name"
                      value={form.customer_name || ""}
                      onChange={(e) => update("customer_name", e.target.value)}
                      required
                    />
                  </FormField>

                  <FormField label="Customer Type">
                    <select
                      className="input w-full"
                      value={
                        form.customer_type || customerTypes[0] || "Individual"
                      }
                      onChange={(e) => update("customer_type", e.target.value)}
                    >
                      {customerTypeOptions.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField label="Contact Person">
                    <input
                      className="input w-full"
                      placeholder="Primary contact name"
                      value={form.contact_person || ""}
                      onChange={(e) => update("contact_person", e.target.value)}
                    />
                  </FormField>

                  <FormField label="Email">
                    <input
                      className="input w-full"
                      type="email"
                      placeholder="customer@example.com"
                      value={form.email || ""}
                      onChange={(e) => update("email", e.target.value)}
                    />
                  </FormField>

                  <FormField label="Status">
                    <select
                      className="input w-full"
                      value={form.is_active ? "1" : "0"}
                      onChange={(e) =>
                        update("is_active", e.target.value === "1")
                      }
                    >
                      <option value="1">Active</option>
                      <option value="0">Inactive</option>
                    </select>
                  </FormField>

                  <FormField label="Phone">
                    <PhoneInput
                      className="w-full"
                      value={form.phone || ""}
                      onChange={(v) => update("phone", v)}
                      disabled={loading}
                    />
                  </FormField>

                  <FormField label="Mobile">
                    <PhoneInput
                      className="w-full"
                      value={form.mobile || ""}
                      onChange={(v) => update("mobile", v)}
                      disabled={loading}
                    />
                  </FormField>
                </div>
              </SectionCard>

              {/* Section 2: Address & Location */}
              <SectionCard
                icon={MapPin}
                title="Address & Location"
                description="Billing address, city, region, sales zone, and country"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="md:col-span-2">
                    <FormField label="Address">
                      <textarea
                        className="input w-full min-h-[84px] py-2.5"
                        rows="2"
                        placeholder="Street address, building, or landmark"
                        value={form.address || ""}
                        onChange={(e) => update("address", e.target.value)}
                      />
                    </FormField>
                  </div>

                  <FormField label="City">
                    <input
                      className="input w-full"
                      list="conversion-ghana-cities"
                      placeholder="Select or type city"
                      value={form.city || ""}
                      onChange={(e) => update("city", e.target.value)}
                    />
                    <datalist id="conversion-ghana-cities">
                      {(cityOptions.length > 0 ? cityOptions : ghanaCities).map(
                        (c) => (
                          <option key={c} value={c} />
                        ),
                      )}
                    </datalist>
                  </FormField>

                  <FormField label="State / Region">
                    <input
                      className="input w-full"
                      list="conversion-ghana-regions"
                      placeholder="Select or type region"
                      value={form.state || ""}
                      onChange={(e) => update("state", e.target.value)}
                    />
                    <datalist id="conversion-ghana-regions">
                      {GHANA_REGIONS.map((r) => (
                        <option key={r} value={r} />
                      ))}
                    </datalist>
                  </FormField>

                  <FormField label="Zone">
                    <select
                      className="input w-full"
                      value={form.zone || ""}
                      onChange={(e) => update("zone", e.target.value)}
                    >
                      <option value="">-- Select Zone --</option>
                      {zoneOptions.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField label="Country">
                    <input
                      className="input w-full"
                      list="conversion-world-countries"
                      placeholder="Select or type country"
                      value={form.country || ""}
                      onChange={(e) => update("country", e.target.value)}
                    />
                    <datalist id="conversion-world-countries">
                      {countries.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </FormField>
                </div>
              </SectionCard>

              {/* Section 3: Commercial & Financial Settings */}
              <SectionCard
                icon={CreditCard}
                title="Commercial & Financial Settings"
                description="Pricing tier, billing currency, payment terms, and credit controls"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <FormField label="Price Type">
                    <select
                      className="input w-full"
                      value={form.price_type_id || ""}
                      onChange={(e) => update("price_type_id", e.target.value)}
                    >
                      <option value="">-- Select Price Type --</option>
                      {priceTypes.map((pt) => (
                        <option key={pt.id} value={pt.id}>
                          {pt.name}
                        </option>
                      ))}
                    </select>
                  </FormField>

                  <FormField label="Currency">
                    <select
                      className="input w-full"
                      value={form.currency_id || ""}
                      onChange={(e) => update("currency_id", e.target.value)}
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
                  </FormField>

                  <FormField label="Payment Terms">
                    <select
                      className="input w-full"
                      value={form.payment_terms || "Net 30"}
                      onChange={(e) => update("payment_terms", e.target.value)}
                    >
                      <option value="Immediate">Immediate</option>
                      <option value="Net 15">Net 15</option>
                      <option value="Net 30">Net 30</option>
                      <option value="Net 45">Net 45</option>
                      <option value="Net 60">Net 60</option>
                    </select>
                  </FormField>

                  <div className={form.enforce_credit_limit ? "" : "md:col-span-2"}>
                    <ToggleSwitch
                      label="Enforce Credit Limit"
                      description="Block credit sales when outstanding balance exceeds the limit"
                      checked={Boolean(form.enforce_credit_limit)}
                      onChange={(checked) =>
                        update("enforce_credit_limit", checked)
                      }
                      disabled={loading}
                    />
                  </div>

                  {form.enforce_credit_limit && (
                    <FormField label="Credit Limit Amount">
                      <input
                        className="input w-full"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={form.credit_limit || ""}
                        onChange={(e) => update("credit_limit", e.target.value)}
                      />
                    </FormField>
                  )}
                </div>
              </SectionCard>
            </fieldset>

            {/* Footer Actions */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => window.history.back()}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="prominent"
                size="md"
                icon={<UserCheck className="w-4 h-4" />}
                loading={loading}
              >
                {loading ? "Converting..." : "Complete Conversion"}
              </Button>
            </div>
          </div>

          {/* Live Customer Preview Sidebar */}
          <div className="lg:col-span-1">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-apple-xs overflow-hidden sticky top-4">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0">
                    <Eye className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Customer Preview
                  </h3>
                </div>
                <span
                  className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${
                    form.is_active
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                  }`}
                >
                  {form.is_active ? "Active" : "Inactive"}
                </span>
              </div>

              <div className="p-6">
                {!form.customer_name && !form.email && !form.phone ? (
                  <div className="text-center py-10">
                    <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center">
                      <User className="w-7 h-7" />
                    </div>
                    <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                      No prospect selected yet
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                      Select a prospect or fill in the form to preview customer
                      details
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="flex items-start gap-3.5 pb-4 border-b border-slate-100 dark:border-slate-800">
                      <div className="w-11 h-11 rounded-xl bg-brand-50 dark:bg-brand-900/40 text-brand-900 dark:text-brand-300 flex items-center justify-center shrink-0 font-bold text-base">
                        {form.customer_name ? (
                          form.customer_name.charAt(0).toUpperCase()
                        ) : (
                          <Building2 className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-base font-bold text-slate-900 dark:text-white truncate">
                          {form.customer_name || "Unnamed Customer"}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="font-mono text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/50 px-2 py-0.5 rounded-md">
                            {form.customer_code || "Auto-generated"}
                          </span>
                          {(form.customer_type || customerTypes[0]) && (
                            <span className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                              {form.customer_type || customerTypes[0]}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 text-sm">
                      {form.contact_person && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                            Contact
                          </span>
                          <span className="text-slate-800 dark:text-slate-200 font-medium truncate">
                            {form.contact_person}
                          </span>
                        </div>
                      )}

                      {form.email && (
                        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                          <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="truncate">{form.email}</span>
                        </div>
                      )}

                      {(form.phone || form.mobile) && (
                        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                          <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="truncate">
                            {[form.phone, form.mobile]
                              .filter(Boolean)
                              .join(" / ")}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                          Payment Terms
                        </span>
                        <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 mt-0.5 block">
                          {form.payment_terms || "Net 30"}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                          Credit Limit
                        </span>
                        <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 block">
                          {form.enforce_credit_limit && form.credit_limit
                            ? `${
                                selectedCurrency?.code ||
                                selectedCurrency?.currency_code ||
                                ""
                              } ${Number(form.credit_limit).toLocaleString()}`.trim()
                            : "No Limit"}
                        </span>
                      </div>
                    </div>

                    {(form.address ||
                      form.city ||
                      form.state ||
                      form.country ||
                      form.zone) && (
                      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
                          Location
                        </span>
                        {form.address && (
                          <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                            {form.address}
                          </p>
                        )}
                        {(form.city || form.state || form.country) && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {[form.city, form.state, form.country]
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        )}
                        {form.zone && (
                          <span className="inline-block text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md mt-1">
                            Zone: {form.zone}
                          </span>
                        )}
                      </div>
                    )}

                    {selectedPriceTypeName && (
                      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-sm">
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                          Price Type
                        </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {selectedPriceTypeName}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
