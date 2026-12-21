import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Settings, ArrowLeft } from "lucide-react";
import PmSettingsPanel from "./components/PmSettingsPanel.jsx";
import PmOnboardingChecklistSetup from "./components/PmOnboardingChecklistSetup.jsx";

export default function PropertySetupPage() {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState("checklists");
  const setupSections = [
    { id: "checklists", label: "Onboarding Checklists" },
    { id: "rules", label: "Property Rules & Billing" },
    { id: "insurance-options", label: "Insurance Options" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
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
              <Settings className="w-6 h-6 text-slate-700 dark:text-slate-300" />
              Property Master Setup &amp; Billing Rules
            </h1>
            <p className="text-slate-500 text-sm mt-0.5">
              Manage onboarding checklists, billing rules, portal access, and insurance options.
            </p>
          </div>
        </div>
      </div>

      <div className="flex border-b mb-6 overflow-x-auto" role="group" aria-label="Property setup sections">
        {setupSections.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={activeSection === id}
            onClick={() => setActiveSection(id)}
            className={`px-4 py-2 text-sm font-medium whitespace-nowrap ${
              activeSection === id
                ? "border-b-2 border-brand text-brand"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <section aria-label="Onboarding checklists" hidden={activeSection !== "checklists"}>
        <PmOnboardingChecklistSetup />
      </section>
      <section aria-label="Property settings" hidden={activeSection === "checklists"}>
        <PmSettingsPanel section={activeSection === "checklists" ? "rules" : activeSection} />
      </section>
    </div>
  );
}
