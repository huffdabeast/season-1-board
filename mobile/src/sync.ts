// Sync rules that protect the server board. Pure async functions (no React) so they are
// testable against the real Worker code in test/sync.test.ts.
//
// Rule: never PUT a board this client has not reconciled with the server copy.
// A failed or skipped GET means "send nothing", never "send what we have".
import { API_URL, fetchState, pushState } from "./api.ts";
import type { PutResult } from "./api.ts";
import { mergeState } from "./logic/board.ts";
import type { BoardState } from "./logic/board.ts";

export interface ClaimOutcome {
  ok: boolean;
  message: string;
  /** Board to show afterwards (server/merged copy), or null to keep the current one. */
  state: BoardState | null;
  /** True only when a PUT was actually sent. */
  sent: boolean;
}

/**
 * "Enable editing on this device".
 * 1. blank code -> nothing sent
 * 2. GET the current server board; on failure -> nothing sent, code not accepted
 * 3. if the current board came straight from the server, the fresh server copy wins as-is
 *    (a cached viewer copy must not undo newer edits made elsewhere); if it holds
 *    device-local data, merge it into the fresh server copy (same mergeState as the web app)
 * 4. PUT that with the code; 403 -> rejected, still view-only
 */
export async function claimBoard(opts: {
  code: string;
  current: BoardState;
  currentFromServer: boolean;
  base?: string;
}): Promise<ClaimOutcome> {
  const base = opts.base ?? API_URL;
  const code = opts.code.trim();
  if (!code) {
    return { ok: false, message: "Paste the sync code from your other device first.", state: null, sent: false };
  }
  let server: BoardState;
  try {
    server = await fetchState(base);
  } catch {
    return {
      ok: false,
      message: "Could not load the live board, so nothing was changed. Check your connection and try again.",
      state: null,
      sent: false,
    };
  }
  const next = opts.currentFromServer ? server : mergeState(server, opts.current);
  const res = await pushState(next, code, base);
  if (res === "forbidden") {
    return { ok: false, message: "That code did not match. Copy it again from the device that can edit.", state: server, sent: true };
  }
  if (res === "error") {
    return { ok: false, message: "Could not reach the board. Check your connection and try again.", state: server, sent: true };
  }
  return { ok: true, message: "Editing enabled on this device.", state: next, sent: true };
}

export interface PushOutcome {
  result: PutResult | "fetch-failed";
  /** Board that was sent (merged with the server when needed). */
  state: BoardState;
}

/**
 * Owner save. If this device has not reconciled with the server since it started
 * (e.g. offline at launch), GET + merge first; if that GET fails, send nothing.
 */
export async function pushOwnerState(opts: {
  key: string;
  current: BoardState;
  needsServerMerge: boolean;
  base?: string;
}): Promise<PushOutcome> {
  const base = opts.base ?? API_URL;
  let next = opts.current;
  if (opts.needsServerMerge) {
    try {
      next = mergeState(await fetchState(base), opts.current);
    } catch {
      return { result: "fetch-failed", state: opts.current };
    }
  }
  return { result: await pushState(next, opts.key, base), state: next };
}
