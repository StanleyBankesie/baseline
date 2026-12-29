import React, { useMemo, useState } from "react";

/**
 * Searchable GL Account selector modeled directly on the Customer field in InvoiceForm.jsx.
 * Supports searching by account name or code, keyboard/click selection, clear-on-edit,
 * and native HTML required validation when no account is selected.
 */
export default function SearchableAccountInput({
  accounts = [],
  value = "",
  onChange,
  name,
  placeholder = "Search account...",
  required = false,
  disabled = false,
  className = "input w-full",
  emptyText = "Account not found.",
  maxResults = 12,
}) {
  const [search, setSearch] = useState("");
  const [focused, setFocused] = useState(false);

  // Deduplicate accounts by id while preserving caller's preferred ordering
  const uniqueAccounts = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const a of Array.isArray(accounts) ? accounts : []) {
      if (!a || a.id === undefined || a.id === null) continue;
      const key = String(a.id);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(a);
    }
    return out;
  }, [accounts]);

  const selectedAccount = useMemo(
    () => uniqueAccounts.find((a) => String(a.id) === String(value)),
    [uniqueAccounts, value],
  );

  const displayValue = selectedAccount
    ? selectedAccount.code
      ? `${selectedAccount.name || selectedAccount.account_name || ""} (${selectedAccount.code})`
      : selectedAccount.name || selectedAccount.account_name || ""
    : search;

  const queryText = search.trim().toLowerCase();
  const showDropdown = !disabled && (focused || Boolean(queryText));

  const matched = useMemo(() => {
    if (!queryText) {
      return uniqueAccounts.slice(0, maxResults);
    }
    return uniqueAccounts
      .filter((a) => {
        const nm = String(a.name || a.account_name || "").toLowerCase();
        const code = String(a.code || a.account_number || "").toLowerCase();
        return nm.includes(queryText) || code.includes(queryText);
      })
      .slice(0, maxResults);
  }, [uniqueAccounts, queryText, maxResults]);

  return (
    <div className="relative">
      <input
        type="text"
        name={name}
        className={className}
        placeholder={placeholder}
        required={required && !value}
        aria-required={required ? "true" : undefined}
        disabled={disabled}
        autoComplete="off"
        value={displayValue}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          // Delay briefly so option click handlers fire cleanly
          setTimeout(() => setFocused(false), 150);
        }}
        onChange={(e) => {
          const val = e.target.value;
          setSearch(val);
          setFocused(true);
          // Reset selected account ID to allow fresh search (matches InvoiceForm Customer field)
          if (value && typeof onChange === "function") {
            onChange("");
          }
        }}
      />

      {showDropdown &&
        (matched.length > 0 ? (
          <div className="absolute z-30 w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg shadow-lg mt-1 max-h-52 overflow-y-auto">
            {matched.map((a) => {
              const accName = a.name || a.account_name || `Account #${a.id}`;
              const accCode = a.code || a.account_number || "";
              const isSelected = String(a.id) === String(value);
              return (
                <button
                  key={a.id}
                  type="button"
                  className={`w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 border-b border-slate-100 dark:border-slate-700 last:border-b-0 ${
                    isSelected ? "bg-brand-50 dark:bg-brand-950/40" : ""
                  }`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    if (typeof onChange === "function") {
                      onChange(String(a.id));
                    }
                    setSearch("");
                    setFocused(false);
                  }}
                >
                  <div className="font-medium text-slate-800 dark:text-slate-200 text-sm">
                    {accName}
                  </div>
                  {accCode && (
                    <div className="text-xs text-slate-500">{accCode}</div>
                  )}
                </button>
              );
            })}
          </div>
        ) : queryText.length >= 2 ? (
          <div className="absolute z-30 w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg shadow-lg mt-1">
            <div className="p-3 text-sm text-slate-600 dark:text-slate-400 text-center">
              {emptyText}
            </div>
          </div>
        ) : null)}
    </div>
  );
}
