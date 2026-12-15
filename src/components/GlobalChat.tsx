"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ChatMessage, SharedProfile } from "@/lib/chat";
import { NAME_EVENT, NAME_KEY, postChat } from "@/lib/chatClient";
import { useRecents, type Recent } from "@/lib/recents";
import { Spinner } from "./Loading";
import { ChevronDownIcon, SendIcon, ShareIcon } from "./Icons";
import { RankMedal } from "./RankMedal";
import { Avatar } from "./Sidebar";

const OPEN_KEY = "dotainfo:chat-open";
// Poll quickly while people are talking, slowly once the chat goes quiet.
const POLL_ACTIVE_MS = 5000;
const POLL_IDLE_MS = 20_000;
const ACTIVE_FOR_MS = 2 * 60_000;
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

/** A shared player, shown as a link to their Wrapped. */
function SharedCard({ p }: { p: SharedProfile }) {
  const stats = p.games
    ? [
        `${p.label} Wrapped`,
        `${p.games.toLocaleString("en-US")} matches`,
        `${Math.round(p.winRate * 100)}% WR`,
        p.topHero ? `#1 ${p.topHero.name}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : `No public matches in ${p.label} yet`;
  return (
    <Link href={`/wrapped/${p.accountId}`} className="chat-card">
      <Avatar src={p.avatar} name={p.name} size="sm" />
      <span className="chat-card__body">
        <span className="chat-card__title">
          <b>{p.name}</b>
          {p.persona && <em>{p.persona}</em>}
        </span>
        <small>{stats}</small>
      </span>
      <RankMedal rankTier={p.rankTier} leaderboardRank={p.leaderboardRank} size={44} />
      <span className="chat-card__cta">View</span>
    </Link>
  );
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
  const [menuOpen, setMenuOpen] = useState(false);
  const lastTs = useRef(0);
  const lastActivity = useRef(0);
  const logRef = useRef<HTMLOListElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function merge(incoming: ChatMessage[]) {
    if (!incoming.length) return;
    setMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const next = [...prev, ...incoming.filter((m) => !seen.has(m.id))].sort((a, b) => a.ts - b.ts);
      return next.slice(-100);
    });
    lastActivity.current = Date.now();
  }

  // Poll while the tab is visible and the chat is open.
  useEffect(() => {
    if (!open) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function tick() {
      if (document.visibilityState === "visible") {
        try {
          const res = await fetch(`/api/chat?after=${lastTs.current}`, { cache: "no-store" });
          if (res.ok) {
            const data = (await res.json()) as { messages?: ChatMessage[] };
            const incoming = data.messages ?? [];
            if (stopped) return;
            merge(incoming);
            // Only polls move the cursor: advancing it on our own posts would skip
            // messages others sent just before them.
            lastTs.current = Math.max(lastTs.current, ...incoming.map((m) => m.ts));
          }
        } catch {
          // Network blip: try again next tick.
        }
      }
      const active = Date.now() - lastActivity.current < ACTIVE_FOR_MS;
      clearTimeout(timer);
      if (!stopped) timer = setTimeout(tick, active ? POLL_ACTIVE_MS : POLL_IDLE_MS);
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
  }, [open]);

  // Keep the log pinned to the newest message.
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, open]);

  // Close the share menu on outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  async function submit(body: { text?: string; share?: { accountId: number } }) {
    if (sending) return;
    setError(null);
    setSending(true);
    const result = await postChat(body);
    setSending(false);
    if ("message" in result) {
      merge([result.message]);
      setValue("");
      if (!open) toggle();
    } else {
      setError(result.error);
    }
  }

  function share(player: Recent | undefined, caption = value.trim()) {
    setMenuOpen(false);
    if (!player) {
      setError("Look up your profile first, then you can share it.");
      return;
    }
    submit({ share: { accountId: player.accountId }, ...(caption && { text: caption }) });
  }

  function send() {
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

    const shareCmd = /^\/share(?:\s+(.*))?$/i.exec(text);
    if (shareCmd) {
      share(recents[0], (shareCmd[1] ?? "").trim());
      return;
    }

    submit({ text });
  }

  function toggle() {
    localStorage.setItem(OPEN_KEY, open ? "0" : "1");
    window.dispatchEvent(new Event(NAME_EVENT));
  }

  return (
    <div className="chat">
      {open && messages.length > 0 && (
        <ol className="chat__log scroll-slim" ref={logRef} aria-live="polite" aria-label="Global chat">
          {messages.map((m) => (
            <li key={m.id}>
              <span className="chat__time">{time(m.ts)}</span>{" "}
              <span className="chat__name" style={{ color: colorFor(m.name) }}>
                {m.name}
              </span>
              <span className="chat__sep">:</span>{" "}
              {m.text ? (
                <span className="chat__text">{m.text}</span>
              ) : (
                m.share && (
                  <span className="chat__shared">
                    shared {m.share.name === m.name ? "their" : `${m.share.name}'s`} Wrapped
                  </span>
                )
              )}
              {m.share && <SharedCard p={m.share} />}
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
          placeholder={`Chatting as ${name}. Type /nick <name> to change, /share to post your Wrapped.`}
          autoComplete="off"
        />
        <div className="chatbar__share" ref={menuRef}>
          <button
            type="button"
            title="Share a Wrapped"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            disabled={sending}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <ShareIcon className="chatbar__icon" />
          </button>
          {menuOpen && (
            <div className="chatbar__menu" role="menu">
              <div className="chatbar__menu-head">
                Share a Wrapped{value.trim() ? " with your message" : ""}
              </div>
              {recents.slice(0, 5).map((r, i) => (
                <button key={r.accountId} type="button" role="menuitem" onClick={() => share(r)}>
                  <Avatar src={r.avatar} name={r.name} size="sm" />
                  <span>{r.name}</span>
                  {i === 0 && <small>You</small>}
                </button>
              ))}
              <Link href="/wrapped" className="chatbar__menu-link" role="menuitem" onClick={() => setMenuOpen(false)}>
                {recents.length ? "Look up another player" : "Look up your profile to share it"}
              </Link>
            </div>
          )}
        </div>
        <button type="submit" title="Send" disabled={sending} aria-busy={sending}>
          {sending ? <Spinner /> : <SendIcon className="chatbar__icon" />}
        </button>
      </form>
    </div>
  );
}
