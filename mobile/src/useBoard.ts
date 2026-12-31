// Board state + sync. Same rules as the web app's boot()/persist()/putState(), except
// this app never makes up a sync code: it is view-only until the user pastes one.
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { fetchState, pushState } from "./api";
import { hasContent, initialView, mergeState, normalizeState, todayISO } from "./logic/board";
import type { BoardState } from "./logic/board";
import { loadLocal, saveLocal } from "./storage/localBoard";
import { clearWriteKey, getWriteKey, setWriteKey } from "./storage/secureKey";

const PUT_DEBOUNCE_MS = 400;
const POLL_MS = 5000;

export type SyncState = "loading" | "synced" | "saving" | "offline" | "view-only";

export interface ClaimResult {
  ok: boolean;
  message: string;
}

export function useBoard() {
  const [state, setStateRaw] = useState<BoardState>(() => normalizeState({}));
  const [writeKey, setWriteKeyState] = useState<string | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncState>("loading");
  const [today, setToday] = useState(() => todayISO());
  const [view, setView] = useState(() => initialView(todayISO()));

  const stateRef = useRef(state);
  const keyRef = useRef<string | null>(null);
  const ownerRef = useRef(false);
  const putTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setState = useCallback((next: BoardState) => {
    stateRef.current = next;
    setStateRaw(next);
  }, []);

  const becomeViewer = useCallback(async () => {
    ownerRef.current = false;
    setIsOwner(false);
    setSync("view-only");
    try {
      const server = await fetchState();
      setState(server);
      void saveLocal(server);
    } catch {
      // keep what we have
    }
  }, [setState]);

  const putNow = useCallback(async () => {
    const key = keyRef.current;
    if (!ownerRef.current || !key) return;
    setSync("saving");
    const res = await pushState(stateRef.current, key);
    if (res === "ok") setSync("synced");
    else if (res === "forbidden") await becomeViewer();
    else setSync("offline");
  }, [becomeViewer]);

  const schedulePut = useCallback(() => {
    if (!ownerRef.current || !keyRef.current) return;
    if (putTimer.current) clearTimeout(putTimer.current);
    putTimer.current = setTimeout(() => { void putNow(); }, PUT_DEBOUNCE_MS);
  }, [putNow]);

  /** Apply an edit (owner only), save locally, sync to the board. */
  const update = useCallback((fn: (s: BoardState) => BoardState) => {
    if (!ownerRef.current) return;
    const next = fn(stateRef.current);
    if (next === stateRef.current) return;
    setState(next);
    void saveLocal(next);
    schedulePut();
  }, [setState, schedulePut]);

  // Pull the server copy; owners merge it with local edits, viewers just take it.
  const refresh = useCallback(async () => {
    setToday(todayISO());
    let server: BoardState;
    try {
      server = await fetchState();
    } catch {
      setSync(ownerRef.current ? "offline" : "view-only");
      return;
    }
    if (ownerRef.current) {
      const merged = mergeState(server, stateRef.current);
      setState(merged);
      void saveLocal(merged);
      if (JSON.stringify(merged) !== JSON.stringify(server)) schedulePut();
      else setSync("synced");
    } else {
      setState(server);
      void saveLocal(server);
      setSync("view-only");
    }
  }, [setState, schedulePut]);

  // Boot
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [local, key] = await Promise.all([loadLocal(), getWriteKey()]);
      if (cancelled) return;
      keyRef.current = key;
      ownerRef.current = !!key;
      setWriteKeyState(key);
      setIsOwner(!!key);
      setState(local);
      let server: BoardState | null = null;
      try {
        server = await fetchState();
      } catch {
        server = null;
      }
      if (cancelled) return;
      if (key) {
        const merged = server ? mergeState(server, local) : local;
        setState(merged);
        void saveLocal(merged);
        if (server && JSON.stringify(merged) !== JSON.stringify(server)) schedulePut();
        else setSync(server ? "synced" : "offline");
      } else {
        const next = server && hasContent(server) ? server : local;
        setState(next);
        setSync("view-only");
      }
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [setState, schedulePut]);

  // Viewers poll every 5 s while the app is in the foreground (like ?watch=1).
  // Everyone refreshes when the app comes back to the foreground.
  useEffect(() => {
    if (!ready) return;
    let poll: ReturnType<typeof setInterval> | null = null;
    const startPoll = () => {
      if (!poll && !isOwner) poll = setInterval(() => { void refresh(); }, POLL_MS);
    };
    const stopPoll = () => {
      if (poll) clearInterval(poll);
      poll = null;
    };
    if (AppState.currentState === "active" || AppState.currentState == null) startPoll();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        void refresh();
        startPoll();
      } else {
        stopPoll();
      }
    });
    return () => {
      stopPoll();
      sub.remove();
    };
  }, [ready, isOwner, refresh]);

  useEffect(() => () => {
    if (putTimer.current) clearTimeout(putTimer.current);
  }, []);

  /** Paste a sync code from another device. Sends one PUT to check it (same as the web app). */
  const claim = useCallback(async (raw: string): Promise<ClaimResult> => {
    const code = raw.trim();
    if (!code) return { ok: false, message: "Paste the sync code from your other device first." };
    const res = await pushState(stateRef.current, code);
    if (res === "forbidden") {
      return { ok: false, message: "That code did not match. Copy it again from the device that can edit." };
    }
    if (res === "error") return { ok: false, message: "Could not reach the board. Check your connection and try again." };
    await setWriteKey(code);
    keyRef.current = code;
    ownerRef.current = true;
    setWriteKeyState(code);
    setIsOwner(true);
    setSync("synced");
    return { ok: true, message: "Editing enabled on this device." };
  }, []);

  /** Remove the sync code from this device (back to view-only). Does not touch the server. */
  const forget = useCallback(async () => {
    await clearWriteKey();
    keyRef.current = null;
    setWriteKeyState(null);
    await becomeViewer();
  }, [becomeViewer]);

  return { state, view, setView, today, isOwner, writeKey, ready, sync, update, claim, forget, refresh };
}

export type Board = ReturnType<typeof useBoard>;
