// Runs the ORIGINAL scoring code from ../public/index.html in a VM next to the
// TypeScript port and checks that they agree on many random boards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import * as port from "../src/logic/board.ts";
import { DAYS, HABIT_META, START } from "../src/logic/config.ts";

const html = readFileSync(fileURLToPath(new URL("../../public/index.html", import.meta.url)), "utf8");
const script = html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));
const partA = script.slice(0, script.indexOf("let writeKey = null;"));
const partB = script.slice(script.indexOf("function weekIndex(iso)"), script.indexOf("el.rest.addEventListener"));
assert.ok(partA.includes("function replay(") && partB.includes("function exerciseHit("), "could not slice original script");

const ctx = vm.createContext({
  location: { search: "", origin: "https://example.test", pathname: "/" },
  localStorage: { getItem: () => null, setItem: () => {} },
  URLSearchParams,
  console,
});
vm.runInContext("var state = { days: {} }; var view = " + JSON.stringify(START) + ";\n" + partA + "\n" + partB, ctx);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const orig = (expr: string): any => vm.runInContext(expr, ctx);

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBoard(r: () => number): port.BoardState {
  const days: Record<string, port.Day> = {};
  const density = r();
  for (let i = 0; i < DAYS; i++) {
    if (r() > density) continue;
    const iso = port.addDays(START, i);
    const hits: port.Day["hits"] = {};
    const hitRate = r();
    HABIT_META.forEach((h) => { hits[h.id] = r() < hitRate; });
    days[iso] = {
      hits,
      rest: r() < 0.15,
      skip: r() < 0.06,
      holiday: r() < 0.1,
      bonus: {
        stretch: r() < 0.5,
        parents: r() < 0.3 ? Math.floor(r() * 3) : 0,
        sister: r() < 0.2 ? 1 : 0,
        wife: r() < 0.08 ? 1 : 0,
      },
    };
  }
  const fund = r() < 0.5 ? "Alex" : "";
  return {
    days,
    fundHolder: fund,
    friends: [{ name: r() < 0.3 ? "Sam" : "", contact: r() < 0.3 ? "sam@example.com" : "" }, { name: "", contact: "" }, { name: "", contact: "" }],
  };
}

const plain = (v: unknown) => JSON.parse(JSON.stringify(v));
const isos = Array.from({ length: DAYS }, (_, i) => port.addDays(START, i));

test("original script sliced and its date helpers match the port", () => {
  for (const iso of isos) {
    assert.equal(port.isWeekend(iso), orig(`isWeekend(${JSON.stringify(iso)})`), iso);
    assert.equal(port.weekIndex(iso), orig(`weekIndex(${JSON.stringify(iso)})`), iso);
    for (const n of [-1, 1, 7, 27]) assert.equal(port.addDays(iso, n), orig(`addDays(${JSON.stringify(iso)}, ${n})`));
  }
  assert.equal(port.END, orig("addDays(START, DAYS - 1)"));
});

test("replay / scoring / bonuses match the original on 150 random boards", () => {
  const r = rng(20261231);
  for (let n = 0; n < 150; n++) {
    const s = randomBoard(r);
    ctx.state = JSON.parse(JSON.stringify(s));
    const full = orig(`replay(state, ${JSON.stringify(port.END)})`);
    const mine = port.replay(s, port.END);
    assert.equal(mine.total, full.total, `total board ${n}`);
    assert.equal(mine.skipsLeft, full.skipsLeft, `skips board ${n}`);
    assert.deepEqual(plain(mine.weights), plain(full.weights), `weights board ${n}`);
    for (const iso of isos) {
      const a = mine.byDay[iso];
      const b = full.byDay[iso];
      assert.equal(a.score, b.score, `score ${iso} board ${n}`);
      assert.equal(a.bonus, b.bonus, `bonus ${iso} board ${n}`);
      assert.equal(a.logged, b.logged);
      assert.deepEqual(plain(a.weights), plain(b.weights), `weights ${iso} board ${n}`);
      assert.deepEqual(plain(a.bonusParts), plain(b.bonusParts));
      const viewSnap = orig(`replay(state, ${JSON.stringify(iso)})`);
      assert.deepEqual(plain(port.replay(s, iso).weights), plain(viewSnap.weights), `view weights ${iso} board ${n}`);
      assert.equal(port.restCountInWeek(s, iso, iso), orig(`restCountInWeek(${JSON.stringify(iso)}, ${JSON.stringify(iso)})`));
      assert.equal(port.workoutCountInWeek(s, iso), orig(`workoutCountInWeek(${JSON.stringify(iso)})`));
    }
    assert.equal(port.periodBonusTotal(s, port.END), orig(`periodBonusTotal(${JSON.stringify(port.END)})`));
  }
});

test("mergeState matches the original", () => {
  const r = rng(7);
  for (let n = 0; n < 200; n++) {
    const server = randomBoard(r);
    const local = r() < 0.2 ? port.normalizeState({}) : randomBoard(r);
    ctx.__server = JSON.parse(JSON.stringify(server));
    ctx.__local = JSON.parse(JSON.stringify(local));
    assert.deepEqual(plain(port.mergeState(server, local)), plain(orig("mergeState(__server, __local)")), `merge ${n}`);
  }
});

test("normalizeState matches the original for odd inputs", () => {
  for (const raw of [null, 5, "x", {}, { days: [] }, { friends: [{ name: "a" }, null, {}, { name: "d" }] }, { fundHolder: 3 }]) {
    ctx.__raw = raw;
    assert.deepEqual(plain(port.normalizeState(raw)), plain(orig("normalizeState(__raw)")));
  }
});
