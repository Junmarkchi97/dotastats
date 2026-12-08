"use client";

import { useEffect } from "react";
import { addRecent, type Recent } from "@/lib/recents";

/** Adds the open profile to "Recently viewed" on this device. */
export function RecordVisit({ entry }: { entry: Recent }) {
  const key = JSON.stringify(entry);
  useEffect(() => {
    addRecent(JSON.parse(key) as Recent);
  }, [key]);
  return null;
}
