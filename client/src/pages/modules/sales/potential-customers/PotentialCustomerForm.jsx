/**
 * @fileoverview PotentialCustomerForm component.
 * Provides creation, editing, and viewing of prospective customer records
 * conforming to the OmniSuite Apple HIG section-card form design.
 */

import React, { useState, useEffect } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowLeft,
  UserPlus,
  Save,
  UserCheck,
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
import { Button, FormField } from "@/components/ui";

/**
 * PotentialCustomerForm component
 *
 * @returns {JSX.Element} The rendered component
 */
export default function PotentialCustomerForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const isEdit = Boolean(id);
  const isViewOnly = Boolean(isEdit) && searchParams.get("mode") === "view";
  const rawReturnUrl = searchParams.get("returnUrl");
  const returnUrl =
    rawReturnUrl &&
    rawReturnUrl.startsWith("/") &&
    !rawReturnUrl.startsWith("//")
      ? rawReturnUrl
      : null;
  const dispatch = useDispatch();
  const { cities: ghanaCities } = useGhanaCities();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [priceTypes, setPriceTypes] = useState([]);
  const [currencies, setCurrencies] = useState([]);
  const [countries, setCountries] = useState([]);
  const [zoneOptions, setZoneOptions] = useState([]);
  const [cityOptions, setCityOptions] = useState([]);
  const [customerTypes, setCustomerTypes] = useState([]);
  const [form, setForm] = useState({
    customer_code: "",
    customer_name: "",
    customer_type: "Individual",
    contact_person: "",
    email: "",
    phone: "",
    mobile: "",
    credit_limit: "",
    payment_terms: "Net 30",
    is_active: true,
    address: "",
    city: "",
    state: "",
    zone: "",
    country: "",
    price_type_id: "",
    currency_id: "",
  });

  useEffect(() => {
    fetchPriceTypes();
    fetchCurrencies();
    fetchZones();
    fetchCities();
    fetchCustomerTypes();
    fetchWorldCountries()
      .then((list) => setCountries(Array.isArray(list) ? list : []))
      .catch(() => {});
    if (isEdit) {
      fetchCustomer();
    } else {
      fetchNextCode();
    }
  }, [id]);

  async function fetchNextCode() {
    try {
      const response = await api.get("/sales/prospect-customers/next-code");
      if (response.data?.code) {
        update("customer_code", response.data.code);
      }
    } catch (err) {
      console.error("Error fetching next customer code", err);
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
      if (!isEdit && base) {
        update("currency_id", String(base.id));
      }
    } catch (err) {
      console.error("Error fetching currencies", err);
    }
  }

  async function fetchCustomer() {
    try {
      setLoading(true);
      setError("");
      const response = await api.get(`/sales/prospect-customers/${id}`);
      if (response.data?.item) {
        setForm(response.data.item);
      }
    } catch (err) {
      setError(
        err?.response?.data?.message || "Error fetching prospective customer",
      );
    } finally {
      setLoading(false);
    }
  }

  function update(name, value) {
    setForm((p) => ({ ...p, [name]: value }));
  }

  function handleBack() {
    if (returnUrl) {
      navigate(returnUrl);
    } else {
      window.history.back();
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (loading || isViewOnly) return;
    setLoading(true);
    setError("");
    try {
      let createdId = null;
      if (isEdit) {
        const res = await api.put(`/sales/prospect-customers/${id}`, form);
        createdId = res?.data?.id || res?.data?.item?.id || id;
      } else {
        const res = await api.post("/sales/prospect-customers", form);
        createdId = res?.data?.id || res?.data?.item?.id || null;
      }
      dispatch(
        setRefresh({ key: "prospect_customers", id: createdId || null }),
      );
      if (returnUrl) {
        navigate(returnUrl, { replace: true });
      } else {
        navigate("/sales/prospect-customers", {
          state: {
            afterSave: {
              entity: "prospect_customers",
              id: createdId || null,
              ts: Date.now(),
            },
          },
          replace: true,
        });
      }
    } catch (err) {
      setError(
        err?.response?.data?.message || "Error saving prospective customer",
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

  return (
    <div className="space-y-4 w-full">
      {/* Compact Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            size="md"
            icon={<ArrowLeft className="w-4 h-4" />}
            onClick={handleBack}
          >
            Back
          </Button>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-brand-900 dark:text-brand-400" />
            <span>
              {isEdit
                ? isViewOnly
                  ? "View Prospective Customer"
                  : "Edit Prospective Customer"
                : "New Prospective Customer"}
            </span>
          </h1>
        </div>
        {!isEdit && !returnUrl && (
          <Link to="/sales/prospect-conversion">
            <Button
              type="button"
              variant="secondary"
              size="md"
              icon={<UserCheck className="w-4 h-4" />}
            >
              Convert Prospect
            </Button>
          </Link>
        )}
      </div>

      {error && (
        <div className="alert alert-error rounded-xl">
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={submit}>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-5">
          <fieldset
            disabled={loading || isViewOnly}
            className="min-w-0 border-0 p-0 m-0 space-y-5"
          >
            {/* Basic Information */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <FormField label="Customer Code" hint="Auto if empty">
                <input
                  className="input w-full"
                  value={form.customer_code || ""}
                  onChange={(e) => update("customer_code", e.target.value)}
                  placeholder="Auto-generated"
                />
              </FormField>

              <FormField label="Customer Name" required>
                <input
                  className="input w-full"
                  placeholder="Enter prospect or company name"
                  value={form.customer_name || ""}
                  onChange={(e) => update("customer_name", e.target.value)}
                  required
                />
              </FormField>

              <FormField label="Customer Type">
                <select
                  className="input w-full"
                  value={form.customer_type || customerTypes[0] || "Individual"}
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
                  placeholder="prospect@example.com"
                  value={form.email || ""}
                  onChange={(e) => update("email", e.target.value)}
                />
              </FormField>

              <FormField label="Status">
                <select
                  className="input w-full"
                  value={form.is_active ? "1" : "0"}
                  onChange={(e) => update("is_active", e.target.value === "1")}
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
                  disabled={loading || isViewOnly}
                />
              </FormField>

              <FormField label="Mobile">
                <PhoneInput
                  className="w-full"
                  value={form.mobile || ""}
                  onChange={(v) => update("mobile", v)}
                  disabled={loading || isViewOnly}
                />
              </FormField>
            </div>

            {/* Address & Location */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <FormField label="Address">
                  <input
                    className="input w-full"
                    placeholder="Street address, building, or landmark"
                    value={form.address || ""}
                    onChange={(e) => update("address", e.target.value)}
                  />
                </FormField>
              </div>

              <FormField label="Country">
                <input
                  className="input w-full"
                  list="prospect-world-countries"
                  placeholder="Select or type country"
                  value={form.country || ""}
                  onChange={(e) => update("country", e.target.value)}
                />
                <datalist id="prospect-world-countries">
                  {countries.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </FormField>

              <FormField label="City">
                <input
                  className="input w-full"
                  list="prospect-ghana-cities"
                  placeholder="Select or type city"
                  value={form.city || ""}
                  onChange={(e) => update("city", e.target.value)}
                />
                <datalist id="prospect-ghana-cities">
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
                  list="prospect-ghana-regions"
                  placeholder="Select or type region"
                  value={form.state || ""}
                  onChange={(e) => update("state", e.target.value)}
                />
                <datalist id="prospect-ghana-regions">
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
            </div>

            {/* Commercial & Financial */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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

              <FormField label="Credit Limit">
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
            </div>
          </fieldset>

          {/* Footer Actions */}
          {!isViewOnly && (
            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 flex items-center justify-end gap-3">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={handleBack}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="prominent"
                size="md"
                icon={<Save className="w-4 h-4" />}
                loading={loading}
              >
                {loading ? "Saving..." : "Save Prospective Customer"}
              </Button>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
