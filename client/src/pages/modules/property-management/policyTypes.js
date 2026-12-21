export const DEFAULT_POLICY_TYPES = [
  { value: "BUILDING_FIRE", label: "Building & Fire" },
  { value: "PUBLIC_LIABILITY", label: "Public Liability" },
  { value: "LANDLORD_ALL_RISK", label: "Landlord All-Risk" },
  { value: "LOSS_OF_RENT", label: "Loss of Rent" },
  { value: "FLOOD_STORM", label: "Flood & Storm" },
  { value: "STATUTORY_PERMIT", label: "Statutory Permit / Fire Cert" },
  { value: "OTHER", label: "Other" },
];

export function normalizePolicyTypes(value) {
  if (!Array.isArray(value)) return DEFAULT_POLICY_TYPES;

  return value
    .map((item) => {
      if (typeof item === "string") {
        const label = item.trim();
        return label ? { value: label, label } : null;
      }
      if (!item || typeof item !== "object") return null;
      const typeValue = String(item.value || "").trim();
      const label = String(item.label || "").trim();
      return typeValue && label ? { value: typeValue, label } : null;
    })
    .filter(Boolean);
}
