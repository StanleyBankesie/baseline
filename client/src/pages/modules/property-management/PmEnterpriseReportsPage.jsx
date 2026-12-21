import React from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, FileSpreadsheet } from "lucide-react";
import PmEnterpriseReportsPanel from "./components/PmEnterpriseReportsPanel.jsx";

export default function PmEnterpriseReportsPage() {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate("/property-management")}
          className="btn btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-sm"
        >
          <ArrowLeft size={16} /> Back
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            Property, Lease, Deposit &amp; Owner Reports
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Comprehensive property register, ownership, valuation, rent collection, deposit liability, and distribution reports.
          </p>
        </div>
      </div>

      <PmEnterpriseReportsPanel />
    </div>
  );
}
