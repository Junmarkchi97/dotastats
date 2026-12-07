"use client";

import { useState } from "react";
import { Spinner } from "./Loading";
import { useLookup } from "./useLookup";

/** The bottom-centre bar, styled after the in-game party chat box. */
export function LookupBar() {
  const [value, setValue] = useState("");
  const { go, error, busy, clearError } = useLookup();

  return (
    <form
      className="chatbar"
      onSubmit={(e) => {
        e.preventDefault();
        go(value);
      }}
    >
      {error && (
        <div className="chatbar__error" role="alert">
          {error}
        </div>
      )}
      <label htmlFor="chat-lookup">To (Wrapped):</label>
      <input
        id="chat-lookup"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (error) clearError();
        }}
        placeholder="Type a Friend ID, Steam profile link or player name. Press Enter."
        autoComplete="off"
      />
      <button type="submit" title="Look up" disabled={busy} aria-busy={busy}>
        {busy ? <Spinner /> : "↵"}
      </button>
    </form>
  );
}
