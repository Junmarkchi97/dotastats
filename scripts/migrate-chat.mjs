// One-time copy of the global chat from Upstash Redis to Supabase. Reads Upstash with a
// single command, changes nothing there, and is safe to re-run (existing ids are skipped).
//
//   node --env-file=.env.migrate scripts/migrate-chat.mjs
//
// .env.migrate needs KV_REST_API_URL, KV_REST_API_TOKEN, SUPABASE_URL, SUPABASE_SECRET_KEY.

// Let Node exit on its own: process.exit() right after a fetch crashes on Windows.
process.on("uncaughtException", (err) => {
  console.error(err.message);
  process.exitCode = 1;
});

const env = (name) => {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing ${name} in .env.migrate`);
  return v.replace(/\/+$/, "");
};
const from = { url: env("KV_REST_API_URL"), token: env("KV_REST_API_TOKEN") };
const to = { url: env("SUPABASE_URL"), key: env("SUPABASE_SECRET_KEY") };

const read = await fetch(from.url, {
  method: "POST",
  headers: { Authorization: `Bearer ${from.token}`, "Content-Type": "application/json" },
  body: JSON.stringify(["LRANGE", "dotainfo:chat", 0, 99]),
});
const data = await read.json().catch(() => ({}));
if (!read.ok || data.error) {
  throw new Error(`Upstash refused the read (${read.status}): ${data.error ?? "no details"}\nNothing was copied.`);
}

const rows = [];
let skipped = 0;
for (const raw of data.result ?? []) {
  try {
    const { id, name, text, ts, share } = JSON.parse(raw);
    if (!id || typeof name !== "string" || typeof text !== "string" || !Number.isSafeInteger(ts)) throw 0;
    rows.push({ id, name, text, ts, share: share ?? null });
  } catch {
    skipped++;
  }
}
console.log(`Read ${rows.length} messages from Upstash${skipped ? ` (${skipped} unreadable, skipped)` : ""}.`);
if (!rows.length) throw new Error("Nothing to copy.");

const write = await fetch(`${to.url}/rest/v1/chat_messages?on_conflict=id`, {
  method: "POST",
  headers: {
    apikey: to.key,
    ...(to.key.startsWith("eyJ") && { Authorization: `Bearer ${to.key}` }),
    "Content-Type": "application/json",
    Prefer: "resolution=ignore-duplicates,return=minimal",
  },
  body: JSON.stringify(rows),
});
if (!write.ok) {
  throw new Error(`Supabase refused the write (${write.status}): ${await write.text()}`);
}
console.log("Copied to Supabase. The chat keeps the newest 100 messages.");
