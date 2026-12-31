// Regression tests for claim / owner-save data safety, against the REAL src/worker.js
// on an in-memory KV (never the live board).
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

import { fetchState, pushState } from "../src/api.ts";
import { normalizeState, toggleHabit, emptyDay } from "../src/logic/board.ts";
import type { BoardState, Day } from "../src/logic/board.ts";
import { claimBoard, pushOwnerState } from "../src/sync.ts";
import { startMockServer } from "../scripts/mock-board-server.mjs";
import type { MockServer } from "../scripts/mock-board-server.d.mts";

const CODE = "owner-code";
const DEAD = "http://127.0.0.1:1"; // connection refused = failed GET

function day(hits: Partial<Day["hits"]>): Day {
  const d = emptyDay();
  d.hits = { ...d.hits, ...hits };
  return d;
}

function seed(): BoardState {
  return {
    days: {
      "2026-10-26": day({ exercise: true, sleep: true }),
      "2026-10-27": day({ protein: true }),
      "2026-10-28": day({ alcohol: true, work: true }),
      "2026-10-29": day({ outdoor: true }),
      "2026-10-30": day({ veggies: true, sweets: true }),
    },
    fundHolder: "Demo Holder",
    friends: [{ name: "Sam", contact: "sam@example.com" }, { name: "Lee", contact: "@lee" }, { name: "", contact: "" }],
  };
}

let server: MockServer;
beforeEach(async () => { server = await startMockServer({ seed: seed(), writeKey: CODE }); });
afterEach(async () => { await server.close(); });

const kvState = () => JSON.parse(server.kv.get("state") as string) as BoardState;

test("regression: failed initial load, then claim with the right code keeps all server data", async () => {
  // Boot GET failed -> the app shows an empty local board and is not from the server.
  const current = normalizeState({});
  const out = await claimBoard({ code: CODE, current, currentFromServer: false, base: server.url });
  assert.equal(out.ok, true);
  assert.equal(out.sent, true);
  const after = kvState();
  assert.equal(Object.keys(after.days).length, 5, "days preserved");
  assert.equal(after.fundHolder, "Demo Holder");
  assert.equal(after.friends[0].name, "Sam");
  assert.deepEqual(out.state, normalizeState(seed()), "app now shows the server board");
});

test("claim while the board is still unreachable sends nothing and does not accept the code", async () => {
  const before = server.kv.get("state");
  const out = await claimBoard({ code: CODE, current: normalizeState({}), currentFromServer: false, base: DEAD });
  assert.equal(out.ok, false);
  assert.equal(out.sent, false);
  assert.match(out.message, /Could not load the live board/);
  assert.equal(server.kv.get("state"), before);
});

test("claim after the server changed keeps the newer server edits (stale viewer copy does not win)", async () => {
  const staleViewerCopy = await fetchState(server.url);
  // Meanwhile the web app (owner) un-ticks a habit, adds a day and renames the fund holder.
  let newer = toggleHabit(staleViewerCopy, "2026-10-26", "sleep");
  newer = toggleHabit(newer, "2026-11-02", "exercise");
  newer = { ...newer, fundHolder: "New Holder" };
  assert.equal(await pushState(newer, CODE, server.url), "ok");

  const out = await claimBoard({ code: CODE, current: staleViewerCopy, currentFromServer: true, base: server.url });
  assert.equal(out.ok, true);
  const after = kvState();
  assert.equal(after.days["2026-10-26"].hits.sleep, false, "un-tick made on the web is kept");
  assert.equal(after.days["2026-11-02"].hits.exercise, true, "new day kept");
  assert.equal(after.fundHolder, "New Holder");
});

test("claim merges device-only local data into the server board", async () => {
  const local: BoardState = { days: { "2026-11-03": day({ curfew: true }) }, fundHolder: "", friends: normalizeState({}).friends };
  const out = await claimBoard({ code: CODE, current: local, currentFromServer: false, base: server.url });
  assert.equal(out.ok, true);
  const after = kvState();
  assert.equal(Object.keys(after.days).length, 6);
  assert.equal(after.days["2026-11-03"].hits.curfew, true);
  assert.equal(after.fundHolder, "Demo Holder");
});

test("wrong code is rejected and the board is untouched", async () => {
  const before = server.kv.get("state");
  const out = await claimBoard({ code: "wrong", current: normalizeState({}), currentFromServer: false, base: server.url });
  assert.equal(out.ok, false);
  assert.match(out.message, /did not match/);
  assert.equal(server.kv.get("state"), before);
  assert.equal(server.kv.get("write-key"), CODE);
  assert.deepEqual(out.state, normalizeState(seed()), "shows the server board, still view-only");
});

test("blank code sends nothing", async () => {
  const out = await claimBoard({ code: "   ", current: normalizeState({}), currentFromServer: false, base: DEAD });
  assert.equal(out.sent, false);
  assert.equal(out.ok, false);
});

test("claim never makes a new owner out of thin air on an unowned board without a code", async () => {
  server.kv.delete("write-key");
  await claimBoard({ code: "", current: normalizeState({}), currentFromServer: false, base: server.url });
  assert.equal(server.kv.has("write-key"), false);
});

test("owner offline at launch: first save merges with the server instead of overwriting it", async () => {
  const localOnly = toggleHabit(normalizeState({}), "2026-11-04", "snacks");
  const out = await pushOwnerState({ key: CODE, current: localOnly, needsServerMerge: true, base: server.url });
  assert.equal(out.result, "ok");
  const after = kvState();
  assert.equal(Object.keys(after.days).length, 6);
  assert.equal(after.fundHolder, "Demo Holder");
  assert.equal(after.days["2026-11-04"].hits.snacks, true);
});

test("owner save that still cannot load the server sends nothing", async () => {
  const before = server.kv.get("state");
  const out = await pushOwnerState({ key: CODE, current: normalizeState({}), needsServerMerge: true, base: DEAD });
  assert.equal(out.result, "fetch-failed");
  assert.equal(server.kv.get("state"), before);
});

test("owner save after reconciling sends the board as edited (un-ticks stick)", async () => {
  const synced = await fetchState(server.url);
  const edited = toggleHabit(synced, "2026-10-26", "exercise");
  const out = await pushOwnerState({ key: CODE, current: edited, needsServerMerge: false, base: server.url });
  assert.equal(out.result, "ok");
  assert.equal(kvState().days["2026-10-26"].hits.exercise, false);
});
