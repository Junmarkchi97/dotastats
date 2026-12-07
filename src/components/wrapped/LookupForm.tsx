"use client";

import { useState } from "react";
import { useLookup } from "../useLookup";

export function LookupForm() {
  const [value, setValue] = useState("");
  const { go, error, busy } = useLookup();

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
            autoFocus
          />
        </div>
        <button className="btn btn--play" style={{ fontSize: 18, padding: "12px 24px" }} disabled={busy}>
          {busy ? "…" : "Go"}
        </button>
      </form>
      {error && <p className="red" style={{ margin: 0 }}>{error}</p>}
    </>
  );
}
