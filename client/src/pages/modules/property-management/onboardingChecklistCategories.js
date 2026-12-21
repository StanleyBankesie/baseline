export const ONBOARDING_CHECKLIST_CATEGORIES = [
  { value: "LEGAL_CONTRACTS", label: "Legal & Contracts" },
  { value: "ASSET_INVENTORY", label: "Asset Inventory" },
  { value: "BUILDING_DRAWINGS", label: "Building Drawings" },
  { value: "UTILITY_SETUP", label: "Utility Setup" },
  { value: "EMERGENCY_HSE", label: "Emergency & HSE" },
  { value: "ACCESS_KEYS", label: "Access & Keys" },
  { value: "SERVICE_SCHEDULES", label: "Service Schedules" },
];

export const DEFAULT_ONBOARDING_CHECKLIST_CATEGORY = "ASSET_INVENTORY";

export function onboardingChecklistCategoryLabel(value) {
  const found = ONBOARDING_CHECKLIST_CATEGORIES.find((c) => c.value === value);
  return found ? found.label : String(value || "Asset Inventory");
}

export function normalizeTemplateItem(item = {}, index = 0) {
  return {
    category: item.category || DEFAULT_ONBOARDING_CHECKLIST_CATEGORY,
    title: item.title || "",
    description: item.description || "",
    is_mandatory:
      item.is_mandatory === true ||
      item.is_mandatory === 1 ||
      item.is_mandatory === "1",
    sort_order: index,
  };
}
