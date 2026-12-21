import { useEffect, useState } from "react";
import ownerApi from "../api/client.js";
import { useOwnerAuth } from "../context/OwnerAuthContext.jsx";

export default function ExpensesPage() {
  const { token, logout } = useOwnerAuth();
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    ownerApi
      .dashboard(token)
      .then((res) => setExpenses(res.data?.data?.expenses || []))
      .catch(() => logout())
      .finally(() => setLoading(false));
  }, [token, logout]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Property Expenses</h1>
        <p className="text-sm text-slate-500">
          Maintenance, utilities, and operating expenses recorded against your properties.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="p-3.5">Date</th>
              <th className="p-3.5">Property</th>
              <th className="p-3.5">Category</th>
              <th className="p-3.5">Description</th>
              <th className="p-3.5 text-right">Amount</th>
              <th className="p-3.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-400">
                  Loading expenses...
                </td>
              </tr>
            ) : expenses.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-slate-400">
                  No expenses recorded for your properties yet.
                </td>
              </tr>
            ) : (
              expenses.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/70">
                  <td className="p-3.5 font-mono">{String(e.expense_date).slice(0, 10)}</td>
                  <td className="p-3.5 font-semibold">{e.property_name}</td>
                  <td className="p-3.5">{e.category}</td>
                  <td className="p-3.5 text-slate-600">{e.description}</td>
                  <td className="p-3.5 text-right font-mono font-bold">
                    {Number(e.amount || 0).toLocaleString()}
                  </td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold">
                      {e.status}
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
