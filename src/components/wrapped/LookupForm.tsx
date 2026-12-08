"use client";

import { useState } from "react";
import { Spinner } from "../Loading";
import { useLookup } from "../useLookup";

export function LookupForm({
  defaultValue = "",
  autoFocus = true,
  target = "players",
}: {
  defaultValue?: string;
  autoFocus?: boolean;
  /** Where a found player opens: their profile or their Wrapped. */
  target?: "players" | "wrapped";
}) {
  const [value, setValue] = useState(defaultValue);
  const { go, error, busy } = useLookup(target);

  return (
    <>
      <form
        className="lookup-form"
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
      >
        <div className="field">
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Friend ID, Steam profile link or name"
            aria-label="Friend ID, Steam profile link or name"
            autoFocus={autoFocus}
          />
        </div>
        <button className="btn btn--play" style={{ fontSize: 18, padding: "12px 24px" }} disabled={busy} aria-busy={busy}>
          {busy ? <Spinner /> : "Go"}
        </button>
      </form>
      {error && <p className="red" style={{ margin: 0 }}>{error}</p>}
    </>
  );
}
