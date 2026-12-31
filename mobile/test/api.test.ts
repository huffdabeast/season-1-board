// API client against the real Worker code running locally (never the live board).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

import { fetchState, pushState, shareUrl } from "../src/api.ts";
import { normalizeState, toggleHabit } from "../src/logic/board.ts";
import { startMockServer } from "../scripts/mock-board-server.mjs";

let server: { url: string; kv: Map<string, string>; close: () => Promise<void> };

before(async () => {
  server = await startMockServer({
    seed: { days: { "2026-10-27": { hits: { exercise: true }, rest: false, skip: false, holiday: false, bonus: { stretch: true, parents: 0, sister: 0, wife: 0 } } }, fundHolder: "Pat", friends: [] },
    writeKey: "owner-code",
  });
});
after(async () => { await server.close(); });

test("fetchState reads and normalizes the board", async () => {
  const s = await fetchState(server.url);
  assert.equal(s.fundHolder, "Pat");
  assert.equal(s.friends.length, 3);
  assert.equal(s.days["2026-10-27"].hits.exercise, true);
});

test("pushState with the wrong code is forbidden and does not change KV", async () => {
  const before = server.kv.get("state");
  const s = toggleHabit(await fetchState(server.url), "2026-10-28", "sleep");
  assert.equal(await pushState(s, "not-the-code", server.url), "forbidden");
  assert.equal(server.kv.get("state"), before);
  assert.equal(server.kv.get("write-key"), "owner-code");
});

test("pushState with no code never reaches the server", async () => {
  assert.equal(await pushState(normalizeState({}), "", server.url), "error");
  assert.equal(server.kv.get("write-key"), "owner-code");
});

test("pushState with the right code saves, and the data round-trips", async () => {
  const s = toggleHabit(await fetchState(server.url), "2026-10-28", "sleep");
  assert.equal(await pushState(s, "owner-code", server.url), "ok");
  const back = await fetchState(server.url);
  assert.equal(back.days["2026-10-28"].hits.sleep, true);
  assert.equal(back.days["2026-10-27"].bonus.stretch, true);
});

test("pushState reports network errors", async () => {
  assert.equal(await pushState(normalizeState({}), "x", "http://127.0.0.1:1"), "error");
});

test("CORS preflight allows the sync header (PWA on another origin)", async () => {
  const r = await fetch(server.url + "/api/state", { method: "OPTIONS" });
  assert.equal(r.status, 204);
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.match(r.headers.get("access-control-allow-headers") || "", /x-board-key/);
});

test("share link is the view-only board link", () => {
  assert.equal(shareUrl("https://b.example"), "https://b.example/?watch=1");
});
