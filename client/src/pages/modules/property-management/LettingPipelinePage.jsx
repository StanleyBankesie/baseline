import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, UserPlus } from "lucide-react";
import { api } from "../../../api/client.js";
import LettingPipelineTab from "./components/LettingPipelineTab.jsx";

export default function LettingPipelinePage() {
  const navigate = useNavigate();
  const [properties, setProperties] = useState([]);
  const [spaces, setSpaces] = useState([]);

  const loadRefs = useCallback(async () => {
    const [pRes, sRes] = await Promise.all([
      api.get("/property-management/properties").catch(() => ({ data: { data: [] } })),
      api.get("/property-management/spaces").catch(() => ({ data: { data: [] } })),
    ]);
    setProperties(pRes.data?.data || []);
    setSpaces(sRes.data?.data || []);
  }, []);

  useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/property-management" className="btn btn-secondary btn-sm gap-1.5">
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserPlus className="w-6 h-6 text-indigo-600" />
              Letting & Vacancy Applications
            </h1>
            <p className="text-sm text-slate-500">
              Manage prospective tenant enquiries, viewings, screening, offers, and one-click lease conversion
            </p>
          </div>
        </div>
        <Link to="/property-management/tenants" className="btn btn-outline btn-sm">
          View Active Tenants
        </Link>
      </div>

      <LettingPipelineTab
        properties={properties}
        spaces={spaces}
        onConverted={() => navigate("/property-management/tenants")}
      />
    </div>
  );
}
