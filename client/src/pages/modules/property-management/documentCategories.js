export const DEFAULT_DOCUMENT_CATEGORIES = [
  { value: "INSURANCE", label: "Insurance Policy", type: "INSURANCE" },
  { value: "TITLE_DEED", label: "Title Deed", type: "DOCUMENT" },
  { value: "LEASE", label: "Lease Agreement", type: "DOCUMENT" },
  { value: "COMPLIANCE", label: "Statutory Certificate", type: "DOCUMENT" },
  { value: "VALUATION", label: "Valuation Report", type: "DOCUMENT" },
  { value: "GENERAL", label: "General", type: "DOCUMENT" },
];

export function normalizeDocumentCategories(value) {
  if (!Array.isArray(value)) return DEFAULT_DOCUMENT_CATEGORIES;

  return value
    .map((item) => {
      if (typeof item === "string") {
        const label = item.trim();
        if (!label) return null;
        const categoryValue = label.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
        return {
          value: categoryValue,
          label,
          type: categoryValue === "INSURANCE" ? "INSURANCE" : "DOCUMENT",
        };
      }
      if (!item || typeof item !== "object") return null;
      const categoryValue = String(item.value || "").trim();
      const label = String(item.label || "").trim();
      if (!categoryValue || !label) return null;
      return {
        value: categoryValue,
        label,
        type: item.type === "INSURANCE" ? "INSURANCE" : "DOCUMENT",
      };
    })
    .filter(Boolean);
}
