"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Spinner } from "./Loading";
import { ChevronDownIcon, SendIcon } from "./Icons";
import { useRecents } from "@/lib/recents";

type ChatMessage = { id: string; name: string; text: string; ts: number };

const NAME_KEY = "dotainfo:chat-name";
const NAME_EVENT = "dotainfo:chat-name-change";
const OPEN_KEY = "dotainfo:chat-open";
const POLL_MS = 3000;
const MAX_TEXT = 200;

// In-game player slot colours, picked per name so a speaker keeps one colour.
const COLORS = ["#3375ff", "#66ffbf", "#bf00bf", "#f3f00b", "#ff6b00", "#fe86c2", "#a1b447", "#65d9f7", "#008321", "#a46900"];
function colorFor(name: string) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
}

function subscribeName(cb: () => void) {
  window.addEventListener(NAME_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(NAME_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
function setStoredName(name: string) {
  localStorage.setItem(NAME_KEY, name);
  window.dispatchEvent(new Event(NAME_EVENT));
}

function time(ts: number) {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** The bottom-centre bar, styled after the in-game "To (All)" chat. */
export function GlobalChat() {
  const recents = useRecents();
  const stored = useSyncExternalStore(
    subscribeName,
    () => localStorage.getItem(NAME_KEY),
    () => null,
  );
  const name = stored || recents[0]?.name || "Anonymous";
  const open = useSyncExternalStore(
    subscribeName,
    () => localStorage.getItem(OPEN_KEY) !== "0",
    () => true,
  );

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const lastTs = useRef(0);
  const logRef = useRef<HTMLOListElement>(null);

  function merge(incoming: ChatMessage[]) {
    if (!incoming.length) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const next = [...prev, ...incoming.filter((m) => !seen.has(m.id))].sort((a, b) => a.ts - b.ts);
      return next.slice(-100);
    });
    lastTs.current = Math.max(lastTs.current, ...incoming.map((m) => m.ts));
  }

  // Poll while the tab is visible.
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function tick() {
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch(`/api/chat?after=${lastTs.current}`, { cache: "no-store" });
          if (res.ok) {
            const data = (await res.json()) as { messages?: ChatMessage[] };
            if (!stopped) merge(data.messages ?? []);
          }
        } catch {
          // Network blip: try again next tick.
        }
      }
      if (!stopped) timer = setTimeout(tick, POLL_MS);
    }
    tick();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        tick();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  // Keep the log pinned to the newest message.
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open]);

  async function send() {
    const text = value.trim();
    if (!text || sending) return;
    setError(null);

    const nick = /^\/nick(?:\s+(.*))?$/i.exec(text);
    if (nick) {
      const next = (nick[1] ?? "").trim().slice(0, 24);
      if (!next) {
        setError("Usage: /nick <name>");
        return;
      }
      setStoredName(next);
      setValue("");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, text }),
      });
      const data = (await res.json()) as { message?: ChatMessage; error?: string };
      if (data.message) {
        merge([data.message]);
        setValue("");
        if (!open) toggle();
      } else {
        setError(data.error ?? "Couldn't send.");
      }
    } catch {
      setError("Couldn't send.");
    } finally {
      setSending(false);
    }
  }

  function toggle() {
    localStorage.setItem(OPEN_KEY, open ? "0" : "1");
    window.dispatchEvent(new Event(NAME_EVENT));
  }

  return (
    <div className="chat">
      {open && messages.length > 0 && (
        <ol className="chat__log" ref={logRef} aria-live="polite" aria-label="Global chat">
          {messages.map((m) => (
            <li key={m.id}>
              <span className="chat__time">{time(m.ts)}</span>{" "}
              <span className="chat__name" style={{ color: colorFor(m.name) }}>
                {m.name}
              </span>
              <span className="chat__sep">:</span> <span className="chat__text">{m.text}</span>
            </li>
          ))}
        </ol>
      )}
      <form
        className="chatbar"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {error && (
          <div className="chatbar__error" role="alert">
            {error}
          </div>
        )}
        <button
          type="button"
          className="chatbar__toggle"
          onClick={toggle}
          title={open ? "Hide chat" : "Show chat"}
          aria-expanded={open}
        >
          <ChevronDownIcon className={`chatbar__icon${open ? "" : " is-flipped"}`} />
        </button>
        <label htmlFor="chat-input">To (All):</label>
        <input
          id="chat-input"
          value={value}
          maxLength={MAX_TEXT}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          placeholder={`Chatting as ${name}. Type /nick <name> to change. Press Enter.`}
          autoComplete="off"
        />
        <button type="submit" title="Send" disabled={sending} aria-busy={sending}>
          {sending ? <Spinner /> : <SendIcon className="chatbar__icon" />}
        </button>
      </form>
    </div>
  );
}
