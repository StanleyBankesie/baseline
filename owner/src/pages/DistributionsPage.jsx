import { useEffect, useState } from "react";
import ownerApi from "../api/client.js";
import { useOwnerAuth } from "../context/OwnerAuthContext.jsx";

export default function DistributionsPage() {
  const { token, logout } = useOwnerAuth();
  const [distributions, setDistributions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    ownerApi
      .dashboard(token)
      .then((res) => setDistributions(res.data?.data?.distributions || []))
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, [token, logout]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Owner Distributions</h1>
        <p className="text-sm text-slate-500">
          Review periodic gross rental income, expenses, management fees, WHT, and net payouts.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="p-3.5">Period</th>
              <th className="p-3.5">Property</th>
              <th className="p-3.5 text-right">Share %</th>
              <th className="p-3.5 text-right">Gross Income</th>
              <th className="p-3.5 text-right">Expenses</th>
              <th className="p-3.5 text-right">Mgmt Fee</th>
              <th className="p-3.5 text-right">WHT</th>
              <th className="p-3.5 text-right">Net Payout</th>
              <th className="p-3.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-400">
                  Loading distributions...
                </td>
              </tr>
            ) : distributions.length === 0 ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-slate-400">
                  No distributions recorded yet.
                </td>
              </tr>
            ) : (
              distributions.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="p-3.5 font-mono">{d.period_month}</td>
                  <td className="p-3.5 font-semibold">{d.property_name}</td>
                  <td className="p-3.5 text-right font-mono">{d.ownership_pct}%</td>
                  <td className="p-3.5 text-right font-mono">
                    {Number(d.gross_income || 0).toLocaleString()}
                  </td>
                  <td className="p-3.5 text-right font-mono text-rose-600">
                    {Number(d.total_expenses || 0).toLocaleString()}
                  </td>
                  <td className="p-3.5 text-right font-mono">
                    {Number(d.management_fee || 0).toLocaleString()}
                  </td>
                  <td className="p-3.5 text-right font-mono">
                    {Number(d.wht_amount || 0).toLocaleString()}
                  </td>
                  <td className="p-3.5 text-right font-mono font-bold text-emerald-700">
                    {Number(d.net_distribution || 0).toLocaleString()}
                  </td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold">
                      {d.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
