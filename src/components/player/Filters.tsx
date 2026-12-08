"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

export type FilterField = {
  name: string;
  label: string;
  options: { value: string; label: string }[];
};

/**
 * A row of dropdowns that rewrite the URL's search params, so every filtered
 * view is a shareable link. Changing a filter resets paging.
 */
export function Filters({ fields }: { fields: FilterField[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  const set = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete("page");
    start(() => router.push(`${pathname}?${next}`, { scroll: false }));
  };

  const active = fields.some((f) => params.get(f.name));

  return (
    <div className={`pp-filters${pending ? " is-pending" : ""}`} aria-busy={pending}>
      {fields.map((f) => (
        <label key={f.name} className="pp-filter">
          <span>{f.label}</span>
          <select value={params.get(f.name) ?? ""} onChange={(e) => set(f.name, e.target.value)}>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ))}
      {active && (
        <button
          type="button"
          className="pp-filters__reset"
          onClick={() => {
            const next = new URLSearchParams();
            const tab = params.get("tab");
            if (tab) next.set("tab", tab);
            start(() => router.push(`${pathname}?${next}`, { scroll: false }));
          }}
        >
          Clear filters
        </button>
      )}
    </div>
  );
}
