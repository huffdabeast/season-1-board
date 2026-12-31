// Talks to the existing Cloudflare Worker (src/worker.js). No changes to the backend.
import { normalizeState } from "./logic/board.ts";
import type { BoardState } from "./logic/board.ts";

export const DEFAULT_API_URL = "https://season-1.circular-knight.workers.dev";

export const API_URL: string = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL).replace(/\/+$/, "");

/** View-only link friends get (same as the web app's ?watch=1 link). */
export function shareUrl(base: string = API_URL): string {
  return base + "/?watch=1";
}

export async function fetchState(base: string = API_URL): Promise<BoardState> {
  const r = await fetch(base + "/api/state", { cache: "no-store", headers: { accept: "application/json" } });
  if (!r.ok) throw new Error("get failed: " + r.status);
  return normalizeState(await r.json());
}

export type PutResult = "ok" | "forbidden" | "error";

/** PUT the board. Only ever called with a sync code the user pasted. */
export async function pushState(state: BoardState, writeKey: string, base: string = API_URL): Promise<PutResult> {
  if (!writeKey) return "error";
  try {
    const r = await fetch(base + "/api/state", {
      method: "PUT",
      headers: { "content-type": "application/json", "x-board-key": writeKey },
      body: JSON.stringify(state),
    });
    if (r.status === 403) return "forbidden";
    return r.ok ? "ok" : "error";
  } catch {
    return "error";
  }
}
