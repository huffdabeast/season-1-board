import { test } from "node:test";
import assert from "node:assert/strict";

import * as b from "../src/logic/board.ts";
import { BANK } from "../src/logic/config.ts";

const empty = () => b.normalizeState({});

test("dates: period bounds, Pacific 'today', labels", () => {
  assert.equal(b.END, "2026-11-22");
  // same as the web app: outside the period it opens on the first day
  assert.equal(b.initialView("2026-12-31"), "2026-10-26");
  assert.equal(b.initialView("2026-11-03"), "2026-11-03");
  assert.equal(b.initialView("2026-01-01"), "2026-10-26");
  // 2027-01-01 06:00 UTC is still Dec 31 in Los Angeles
  assert.equal(b.todayISO(new Date("2027-01-01T06:00:00Z")), "2026-12-31");
  assert.equal(b.longLabel("2026-11-22"), "Sunday, Nov 22");
  assert.equal(b.isWeekend("2026-10-31"), true);
  assert.equal(b.isWeekend("2026-10-26"), false);
});

test("mutations never touch the input", () => {
  const s = empty();
  const frozen = JSON.stringify(s);
  const t = b.toggleHabit(s, "2026-10-26", "sleep");
  assert.equal(JSON.stringify(s), frozen);
  assert.equal(t.days["2026-10-26"].hits.sleep, true);
  assert.equal(b.toggleHabit(t, "2026-10-26", "sleep").days["2026-10-26"].hits.sleep, false);
});

test("skip tokens: max 2, skip clears rest", () => {
  let s = b.toggleRest(empty(), "2026-10-26");
  s = b.toggleSkip(s, "2026-10-26");
  assert.equal(s.days["2026-10-26"].rest, false);
  s = b.toggleSkip(s, "2026-10-27");
  const third = b.toggleSkip(s, "2026-10-28");
  assert.equal(third, s, "third skip refused");
  assert.equal(b.replay(s, b.END).skipsLeft, 0);
  assert.equal(b.replay(s, b.END).byDay["2026-10-26"].score, 80);
});

test("rest days: max 2 per week", () => {
  let s = b.toggleRest(empty(), "2026-10-26");
  s = b.toggleRest(s, "2026-10-27");
  assert.equal(b.toggleRest(s, "2026-10-28"), s);
  // next week is fine
  assert.equal(b.toggleRest(s, "2026-11-02").days["2026-11-02"].rest, true);
});

test("holiday ignored on weekends and skip days; holiday switches to weekend weights", () => {
  const s = empty();
  assert.equal(b.toggleHoliday(s, "2026-10-31"), s);
  const h = b.toggleHoliday(s, "2026-10-26");
  const v = b.buildView(h, "2026-10-26", "2026-10-26", true);
  assert.equal(v.habits.length, 9);
  assert.ok(!v.habits.some((x) => x.id === "work"));
  assert.equal(v.holiday.on, true);
});

test("bonuses bank once on the unlock day", () => {
  let s = b.bumpBonus(empty(), "2026-10-26", "parents", 1);
  assert.equal(b.bonusPointsOnDay(s, "2026-10-26").pts, 0);
  s = b.bumpBonus(s, "2026-10-28", "parents", 1);
  assert.equal(b.bonusPointsOnDay(s, "2026-10-28").pts, 15);
  s = b.bumpBonus(s, "2026-10-29", "parents", 1);
  assert.equal(b.bonusPointsOnDay(s, "2026-10-29").pts, 0);
  assert.equal(b.bumpBonus(empty(), "2026-10-26", "wife", -1).days["2026-10-26"], undefined);
});

test("buildView: perfect weekday scores 100 and owner/viewer permissions differ", () => {
  let s = empty();
  for (const id of ["exercise", "sleep", "alcohol", "protein", "work", "curfew", "snacks", "sweets", "veggies", "outdoor"] as const) {
    s = b.toggleHabit(s, "2026-10-26", id);
  }
  const owner = b.buildView(s, "2026-10-26", "2026-10-26", true);
  assert.equal(owner.ptsLabel, "100 / 100");
  assert.equal(owner.projected, 100);
  assert.equal(owner.status.text, `${BANK - 100} more to bank the slice · 77/day from here.`);
  assert.equal(owner.dayLabel, "Today · Monday, Oct 26");
  assert.ok(owner.habits.every((h) => !h.disabled));
  const viewer = b.buildView(s, "2026-10-26", "2026-10-26", false);
  assert.ok(viewer.habits.every((h) => h.disabled));
  assert.equal(viewer.rest.disabled, true);
  assert.equal(owner.cells[0].kind, "hit");
  assert.equal(owner.chart.meta, "avg 100 · 1 logged · total 100");
});

test("buildView after the period: nothing left, status says behind", () => {
  const v = b.buildView(empty(), "2026-11-22", "2026-12-31", true);
  assert.equal(v.daysLeft, 0);
  assert.equal(v.status.tone, "hot");
  assert.equal(v.canNext, false);
  assert.ok(v.cells.every((c) => c.kind === "empty"));
});

test("ping text and email detection", () => {
  assert.equal(b.pingText(100, "u"), "Ricky earned all his points!!\nu");
  assert.match(b.pingText(40, "u"), /missed the mark/);
  assert.equal(b.isEmail(" a@b.co "), true);
  assert.equal(b.isEmail("@slack"), false);
});
