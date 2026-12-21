import { Link } from "react-router-dom";
import { KeyRound } from "lucide-react";
import { useOwnerAuth } from "../context/OwnerAuthContext.jsx";

export default function ProfilePage() {
  const { owner } = useOwnerAuth();

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Owner Profile</h1>
          <p className="text-sm text-slate-500">Your registered contact and bank payout details.</p>
        </div>
        <Link
          to="/change-password"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <KeyRound size={14} /> Change Password
        </Link>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
        {[
          { label: "Owner Code", val: owner?.owner_code },
          { label: "Owner Type", val: owner?.owner_type },
          { label: "Full Name / Entity", val: owner?.owner_name },
          { label: "Email", val: owner?.email },
          { label: "Phone", val: owner?.phone },
          { label: "Address", val: owner?.address },
          { label: "Bank Name", val: owner?.bank_name },
          { label: "Bank Account No", val: owner?.bank_account_no },
        ].map((item) => (
          <div key={item.label}>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {item.label}
            </div>
            <div className="mt-0.5 font-medium text-slate-900">{item.val || "—"}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
