import { useCallback, useEffect, useState } from "react";
import { Building2, FileSpreadsheet, Receipt, Users, Wallet } from "lucide-react";
import ownerApi from "../api/client.js";
import { useOwnerAuth } from "../context/OwnerAuthContext.jsx";

export default function DashboardPage() {
  const { token, logout } = useOwnerAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ownerApi.dashboard(token);
      setData(res.data?.data || null);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        logout();
      }
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = data?.summary || {};
  const properties = data?.properties || [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Portfolio Dashboard</h1>
        <p className="text-sm text-slate-500">
          Overview of your owned properties, co-ownership shares, occupancy, and payouts.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Owned Properties",
            val: summary.propertiesCount ?? 0,
            icon: <Building2 size={20} className="text-slate-700" />,
          },
          {
            label: "Units Occupied",
            val: `${summary.occupiedUnits ?? 0} / ${summary.totalUnits ?? 0}`,
            icon: <FileSpreadsheet size={20} className="text-emerald-600" />,
          },
          {
            label: "Paid Distributions",
            val: Number(summary.paidDistributions || 0).toLocaleString(),
            icon: <Wallet size={20} className="text-sky-600" />,
          },
          {
            label: "Pending Payouts",
            val: Number(summary.pendingDistributions || 0).toLocaleString(),
            icon: <Receipt size={20} className="text-amber-600" />,
          },
        ].map((k) => (
          <div
            key={k.label}
            className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between shadow-sm"
          >
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {k.label}
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{k.val}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50">{k.icon}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">
            My Properties &amp; Ownership Shares ({properties.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-3.5">Property</th>
                <th className="p-3.5">City</th>
                <th className="p-3.5 text-right">My Share %</th>
                <th className="p-3.5">Co-Owners / Partners</th>
                <th className="p-3.5 text-right">Mgmt Fee</th>
                <th className="p-3.5 text-right">WHT %</th>
                <th className="p-3.5 text-right">Occupied / Units</th>
                <th className="p-3.5 text-right">Monthly Rent Roll</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    Loading portfolio...
                  </td>
                </tr>
              ) : properties.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    No properties are currently linked to your owner account.
                  </td>
                </tr>
              ) : (
                properties.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="p-3.5">
                      <div className="font-semibold text-slate-900">{p.property_name}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {p.property_code || p.property_type}
                      </div>
                    </td>
                    <td className="p-3.5 text-slate-600">{p.city || "—"}</td>
                    <td className="p-3.5 text-right font-mono font-bold text-slate-900">
                      {p.ownership_pct}%
                    </td>
                    <td className="p-3.5">
                      {(p.co_owners || []).length <= 1 ? (
                        <span className="text-slate-400">Sole Owner</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {(p.co_owners || []).map((co) => (
                            <span
                              key={`${p.id}-${co.owner_id}`}
                              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                            >
                              <Users size={10} />
                              {co.owner_name}: <strong>{co.ownership_pct}%</strong>
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="p-3.5 text-right font-mono">
                      {p.management_fee_value}
                      {p.management_fee_type === "PERCENTAGE" ? "%" : ""}
                    </td>
                    <td className="p-3.5 text-right font-mono">{p.wht_pct || 0}%</td>
                    <td className="p-3.5 text-right font-mono">
                      {p.occupied_units} / {p.total_units}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold">
                      {Number(p.monthly_rent_roll || 0).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
