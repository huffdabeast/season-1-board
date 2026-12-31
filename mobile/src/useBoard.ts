// Board state + sync. Same rules as the web app's boot()/persist()/putState(), except
// this app never makes up a sync code: it is view-only until the user pastes one,
// and it never PUTs a board it has not reconciled with the server copy (see sync.ts).
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { fetchState } from "./api";
import { claimBoard, pushOwnerState } from "./sync";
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
  const [claiming, setClaiming] = useState(false);
  const [today, setToday] = useState(() => todayISO());
  const [view, setView] = useState(() => initialView(todayISO()));

  const stateRef = useRef(state);
  const keyRef = useRef<string | null>(null);
  const ownerRef = useRef(false);
  const readyRef = useRef(false);
  const claimingRef = useRef(false);
  /** Owner: merged with a successful server GET since launch. Until then, saves GET+merge first. */
  const serverMergedRef = useRef(false);
  /** Viewer: the board on screen is a plain server copy (no device-only data in it). */
  const fromServerRef = useRef(false);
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
      fromServerRef.current = true;
      void saveLocal(server);
    } catch {
      // keep what we have
    }
  }, [setState]);

  const putNow = useCallback(async () => {
    const key = keyRef.current;
    if (!ownerRef.current || !key) return;
    setSync("saving");
    const snapshot = stateRef.current;
    const out = await pushOwnerState({ key, current: snapshot, needsServerMerge: !serverMergedRef.current });
    if (out.result === "fetch-failed") {
      setSync("offline"); // nothing sent; kept on device, retried on next edit / foreground
      return;
    }
    if (out.result === "forbidden") {
      await becomeViewer();
      return;
    }
    if (out.result === "error") {
      setSync("offline");
      return;
    }
    serverMergedRef.current = true;
    if (out.state !== snapshot) {
      // Server data was merged in. Keep any edits made while the request was in flight.
      const latest = stateRef.current === snapshot ? out.state : mergeState(out.state, stateRef.current);
      setState(latest);
      void saveLocal(latest);
    }
    setSync("synced");
  }, [becomeViewer, setState]);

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
      serverMergedRef.current = true;
      setState(merged);
      void saveLocal(merged);
      if (JSON.stringify(merged) !== JSON.stringify(server)) schedulePut();
      else setSync("synced");
    } else {
      setState(server);
      fromServerRef.current = true;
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
        serverMergedRef.current = !!server;
        const merged = server ? mergeState(server, local) : local;
        setState(merged);
        void saveLocal(merged);
        if (server && JSON.stringify(merged) !== JSON.stringify(server)) schedulePut();
        else setSync(server ? "synced" : "offline");
      } else {
        const useServer = !!server && hasContent(server);
        const next = useServer && server ? server : local;
        fromServerRef.current = useServer;
        setState(next);
        setSync("view-only");
      }
      readyRef.current = true;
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

  /**
   * Paste a sync code from another device. Fetches the live board first, merges, then sends
   * one PUT to check the code (see claimBoard). Nothing is sent if the board cannot be loaded.
   */
  const claim = useCallback(async (raw: string): Promise<ClaimResult> => {
    if (!readyRef.current) return { ok: false, message: "Still loading the board. Try again in a moment." };
    if (claimingRef.current) return { ok: false, message: "Already checking a code…" };
    if (ownerRef.current) return { ok: true, message: "This device can already edit." };
    claimingRef.current = true;
    setClaiming(true);
    try {
      const out = await claimBoard({ code: raw, current: stateRef.current, currentFromServer: fromServerRef.current });
      if (out.state) {
        setState(out.state);
        fromServerRef.current = !out.ok;
        void saveLocal(out.state);
      }
      if (!out.ok) return { ok: false, message: out.message };
      const code = raw.trim();
      await setWriteKey(code);
      keyRef.current = code;
      ownerRef.current = true;
      serverMergedRef.current = true;
      setWriteKeyState(code);
      setIsOwner(true);
      setSync("synced");
      return { ok: true, message: out.message };
    } finally {
      claimingRef.current = false;
      setClaiming(false);
    }
  }, [setState]);

  /** Remove the sync code from this device (back to view-only). Does not touch the server. */
  const forget = useCallback(async () => {
    await clearWriteKey();
    keyRef.current = null;
    serverMergedRef.current = false;
    setWriteKeyState(null);
    await becomeViewer();
  }, [becomeViewer]);

  return { state, view, setView, today, isOwner, writeKey, ready, claiming, sync, update, claim, forget, refresh };
}

export type Board = ReturnType<typeof useBoard>;
