// Scoring + state logic, ported 1:1 from the inline script in public/index.html.
// Every function is pure: the board state is passed in instead of read from a global.
// test/parity.test.ts runs the ORIGINAL script side by side with this file.

import {
  BANK, BASE_WD, BASE_WE, BONUS_COUNTERS, DAYS, HABIT_META, HABITS_WD, HABITS_WE, MAX, START,
  TZ, WARMUP_DAYS,
} from "./config.ts";
import type { BonusKey, HabitId, HabitMeta, Weights } from "./config.ts";

export interface Bonus {
  stretch: boolean;
  parents: number;
  sister: number;
  wife: number;
}

export interface Day {
  hits: Partial<Record<HabitId, boolean>>;
  rest: boolean;
  skip: boolean;
  holiday: boolean;
  bonus: Bonus;
}

export interface Friend {
  name: string;
  contact: string;
}

export interface BoardState {
  days: Record<string, Day>;
  fundHolder: string;
  friends: Friend[];
}

// ---------- dates ----------

const DAY_MS = 86400000;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function isoToUtc(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(iso: string, n: number): string {
  return new Date(isoToUtc(iso) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Calendar date "now" in Pacific time (the board's home timezone). */
export function todayISO(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const out = `${get("year")}-${get("month")}-${get("day")}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(out)) return out;
  } catch {
    // fall through to device-local date
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function weekday(iso: string): number {
  return new Date(isoToUtc(iso)).getUTCDay();
}

/** "Sunday, Nov 22" (same as toLocaleDateString en-US weekday long / month short / day numeric). */
export function longLabel(iso: string): string {
  const d = new Date(isoToUtc(iso));
  return `${WEEKDAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "Oct 26" */
export function shortLabel(iso: string): string {
  const d = new Date(isoToUtc(iso));
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export const END = addDays(START, DAYS - 1);

export function periodIsos(): string[] {
  return Array.from({ length: DAYS }, (_, i) => addDays(START, i));
}

export function inPeriod(iso: string): boolean {
  return iso >= START && iso <= END;
}

export function isWeekend(iso: string): boolean {
  const wd = weekday(iso);
  return wd === 0 || wd === 6;
}

export function isWarmup(iso: string): boolean {
  return iso >= START && iso < addDays(START, WARMUP_DAYS);
}

/** Day the app opens on: today if inside the period, else clamped to the period. */
export function initialView(today: string): string {
  let view = inPeriod(today) ? today : START;
  if (view < START) view = START;
  if (view > END) view = END;
  return view;
}

// ---------- state shape ----------

export function blankFriends(): Friend[] {
  return [
    { name: "", contact: "" },
    { name: "", contact: "" },
    { name: "", contact: "" },
  ];
}

export function normalizeFriends(arr: unknown): Friend[] {
  const out = blankFriends();
  (Array.isArray(arr) ? arr : []).slice(0, 3).forEach((f, i) => {
    const o = (f && typeof f === "object" ? f : {}) as Partial<Friend>;
    out[i] = { name: o.name || "", contact: o.contact || "" };
  });
  return out;
}

export function normalizeState(raw: unknown): BoardState {
  const src = (raw && typeof raw === "object" ? raw : {}) as Partial<BoardState>;
  return {
    days: src.days && typeof src.days === "object" ? (src.days as Record<string, Day>) : {},
    fundHolder: typeof src.fundHolder === "string" ? src.fundHolder : "",
    friends: normalizeFriends(src.friends),
  };
}

export function emptyDay(): Day {
  const hits: Partial<Record<HabitId, boolean>> = {};
  HABIT_META.forEach((h) => { hits[h.id] = false; });
  return {
    hits, rest: false, skip: false, holiday: false,
    bonus: { stretch: false, parents: 0, sister: 0, wife: 0 },
  };
}

export function dayBonus(day: Partial<Day> | undefined | null): Bonus {
  const b = ((day && day.bonus) || {}) as Partial<Bonus>;
  const clamp = (v: unknown) => Math.max(0, Math.min(30, Number(v) || 0));
  return {
    stretch: !!b.stretch,
    parents: clamp(b.parents),
    sister: clamp(b.sister),
    wife: clamp(b.wife),
  };
}

// ---------- schedule / weights ----------

function isOffSchedule(s: BoardState, iso: string, day?: Day): boolean {
  const d = day || (s.days && s.days[iso]) || ({} as Partial<Day>);
  return isWeekend(iso) || !!d.holiday;
}
export function baseFor(s: BoardState, iso: string, day?: Day): Weights {
  return isOffSchedule(s, iso, day) ? BASE_WE : BASE_WD;
}
export function habitsFor(s: BoardState, iso: string, day?: Day): readonly HabitMeta[] {
  return isOffSchedule(s, iso, day) ? HABITS_WE : HABITS_WD;
}

function adaptWeights(s: BoardState, prev: Weights | null, iso: string, day: Day): Weights {
  const base = baseFor(s, iso, day);
  const next: Weights = {};
  (Object.keys(base) as HabitId[]).forEach((id) => {
    next[id] = prev && prev[id] != null ? prev[id] : base[id];
  });
  const ids = Object.keys(next) as HabitId[];
  const sum = ids.reduce((acc, id) => acc + (next[id] as number), 0);
  if (sum !== 100) {
    const diff = 100 - sum;
    const pivot: HabitId = ids.includes("exercise") ? "exercise" : ids[0];
    next[pivot] = Math.max(3, Math.min(40, (next[pivot] as number) + diff));
  }
  return next;
}

// ---------- weeks / rest ----------

export function weekIndex(iso: string): number {
  return Math.floor(Math.round((isoToUtc(iso) - isoToUtc(START)) / DAY_MS) / 7);
}
export function weekIsos(iso: string): string[] {
  const w = weekIndex(iso);
  return periodIsos().filter((d) => weekIndex(d) === w);
}
function monthIsos(iso: string): string[] {
  const m = iso.slice(0, 7);
  return periodIsos().filter((d) => d.slice(0, 7) === m);
}
function isWorkoutDay(day: Day | undefined): boolean {
  if (!day || day.skip || day.rest) return false;
  return !!(day.hits && day.hits.exercise);
}
export function workoutCountInWeek(s: BoardState, iso: string): number {
  return weekIsos(iso).filter((d) => isWorkoutDay(s.days[d])).length;
}
export function restCountInWeek(s: BoardState, iso: string, exclude?: string): number {
  const w = weekIndex(iso);
  let n = 0;
  periodIsos().forEach((d) => {
    if (weekIndex(d) !== w || d === exclude) return;
    if (s.days[d] && s.days[d].rest) n++;
  });
  return n;
}
function restPaysInWeek(s: BoardState, iso: string): boolean {
  const rests = restCountInWeek(s, iso);
  if (rests === 0) return false;
  return workoutCountInWeek(s, iso) >= rests + 1;
}
export function exerciseHit(s: BoardState, day: Day, iso: string): boolean {
  if (day.rest) return restPaysInWeek(s, iso);
  return !!(day.hits && day.hits.exercise);
}
function habitHit(s: BoardState, day: Day, iso: string, id: HabitId): boolean {
  return id === "exercise" ? exerciseHit(s, day, iso) : !!(day.hits && day.hits[id]);
}

// ---------- bonuses ----------

function bonusPeriodIsos(iso: string, period: "week" | "month"): string[] {
  return period === "week" ? weekIsos(iso) : monthIsos(iso);
}
export function bonusCountInPeriod(s: BoardState, iso: string, key: BonusKey, period: "week" | "month"): number {
  let n = 0;
  bonusPeriodIsos(iso, period).forEach((d) => {
    const day = s.days[d];
    if (day) n += dayBonus(day)[key];
  });
  return n;
}
/** First day in the week/month where the running counter crosses min; the unlock banks once on that day. */
export function bonusUnlockIso(s: BoardState, iso: string, key: BonusKey, min: number, period: "week" | "month"): string | null {
  let run = 0;
  for (const d of bonusPeriodIsos(iso, period)) {
    const day = s.days[d];
    const prev = run;
    run += day ? dayBonus(day)[key] : 0;
    if (prev < min && run >= min) return d;
  }
  return null;
}

export interface BonusPart { id: string; label: string; pts: number }

export function bonusPointsOnDay(s: BoardState, iso: string, day?: Day): { pts: number; parts: BonusPart[] } {
  const d = day || s.days[iso] || emptyDay();
  const b = dayBonus(d);
  let pts = 0;
  const parts: BonusPart[] = [];
  if (b.stretch && !d.skip) {
    pts += 5;
    parts.push({ id: "stretch", label: "stretch", pts: 5 });
  }
  BONUS_COUNTERS.forEach((cfg) => {
    if (bonusUnlockIso(s, iso, cfg.key, cfg.min, cfg.period) === iso) {
      pts += cfg.points;
      parts.push({ id: cfg.key, label: cfg.key, pts: cfg.points });
    }
  });
  return { pts, parts };
}

export function periodBonusTotal(s: BoardState, through?: string): number {
  let n = 0;
  for (const iso of periodIsos()) {
    if (through && iso > through) break;
    if (!s.days[iso] || isWarmup(iso)) continue;
    n += bonusPointsOnDay(s, iso, s.days[iso]).pts;
  }
  return n;
}

// ---------- scoring ----------

function inflate(s: BoardState, w: Weights, day: Day, iso: string): Weights {
  if (day.skip) return adaptWeights(s, w, iso, day);
  const base = baseFor(s, iso, day);
  const habits = habitsFor(s, iso, day);
  const next = adaptWeights(s, w, iso, day);
  const hits: HabitId[] = [];
  const misses: HabitId[] = [];
  habits.forEach((h) => {
    (habitHit(s, day, iso, h.id) ? hits : misses).push(h.id);
  });
  misses.forEach((id) => { next[id] = Math.min(40, (next[id] as number) + 3); });
  hits.forEach((id) => {
    if ((next[id] as number) > (base[id] as number)) next[id] = (next[id] as number) - 1;
  });
  if (hits.length && misses.length) {
    const extra = misses.reduce((acc, id) => acc + ((next[id] as number) - (w[id] != null ? (w[id] as number) : (base[id] as number))), 0);
    let left = Math.max(0, extra);
    hits.forEach((id, i) => {
      const cur = next[id] as number;
      const take = i === hits.length - 1 ? left : Math.min(cur - 3, Math.round(extra / hits.length));
      const n = Math.max(3, cur - take);
      left -= cur - n;
      next[id] = n;
    });
  }
  const sum = habits.reduce((acc, h) => acc + (next[h.id] as number), 0);
  if (sum !== 100) {
    const diff = 100 - sum;
    const target = diff > 0 ? misses[0] || hits[0] : hits[0] || misses[0];
    if (target) next[target] = Math.max(3, Math.min(40, (next[target] as number) + diff));
  }
  return next;
}

export function dayScore(s: BoardState, weights: Weights, day: Day, iso: string): number {
  if (day.skip) return 80;
  let score = 0;
  habitsFor(s, iso, day).forEach((h) => {
    if (habitHit(s, day, iso, h.id)) score += weights[h.id] || 0;
  });
  return score;
}

export interface DayRecord {
  weights: Weights;
  score: number;
  bonus: number;
  bonusParts: BonusPart[];
  logged: boolean;
  day: Day;
  warmup: boolean;
}

export interface Replay {
  weights: Weights;
  total: number;
  skipsLeft: number;
  byDay: Record<string, DayRecord>;
}

export function replay(s: BoardState, through: string): Replay {
  let w: Weights | null = null;
  let total = 0;
  let skipsUsed = 0;
  const byDay: Record<string, DayRecord> = {};
  for (const iso of periodIsos()) {
    const day = s.days[iso] || emptyDay();
    w = adaptWeights(s, w, iso, day);
    const weights = { ...w };
    let score: number;
    if (day.skip) {
      score = 80;
      skipsUsed += 1;
    } else {
      score = dayScore(s, weights, day, iso);
    }
    const bonusInfo = bonusPointsOnDay(s, iso, day);
    const logged = !!s.days[iso];
    const warmup = isWarmup(iso);
    if (logged && !warmup) {
      total += score + bonusInfo.pts;
      w = inflate(s, weights, day, iso);
    }
    byDay[iso] = { weights, score, bonus: bonusInfo.pts, bonusParts: bonusInfo.parts, logged, day, warmup };
    if (iso === through) break;
  }
  return { weights: byDay[through] ? byDay[through].weights : (w as Weights), total, skipsLeft: 2 - skipsUsed, byDay };
}

// ---------- sync / merge ----------

export function hasContent(s: BoardState): boolean {
  const days = Object.keys(s.days || {}).length;
  const friends = (s.friends || []).some((f) => (f.name || "").trim() || (f.contact || "").trim());
  return days > 0 || !!(s.fundHolder || "").trim() || friends;
}

function dayRichness(d: Day | undefined): number {
  if (!d) return -1;
  if (d.skip) return 100;
  let n = d.rest ? 1 : 0;
  HABIT_META.forEach((h) => { if (d.hits && d.hits[h.id]) n += 1; });
  const b = dayBonus(d);
  if (b.stretch) n += 1;
  n += b.parents + b.sister + b.wife;
  return n;
}

export function mergeDays(serverDays: Record<string, Day>, localDays: Record<string, Day>): Record<string, Day> {
  const out = { ...(serverDays || {}) };
  Object.keys(localDays || {}).forEach((iso) => {
    const local = localDays[iso];
    if (!out[iso] || dayRichness(local) >= dayRichness(out[iso])) out[iso] = local;
  });
  return out;
}

export function mergeState(server: BoardState, local: BoardState): BoardState {
  if (!hasContent(local) && hasContent(server)) return normalizeState(server);
  const localFriends = (local.friends || []).some((f) => (f.name || "").trim() || (f.contact || "").trim());
  return {
    days: mergeDays(server.days, local.days),
    fundHolder: (local.fundHolder || "").trim() ? local.fundHolder : server.fundHolder || "",
    friends: localFriends ? normalizeFriends(local.friends) : normalizeFriends(server.friends),
  };
}

// ---------- crew ping ----------

export function isEmail(c: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((c || "").trim());
}

export function pingText(score: number, shareUrl: string): string {
  const line = score >= 100
    ? "Ricky earned all his points!!"
    : "Ricky missed the mark today, send him a word of encouragement!";
  return line + "\n" + shareUrl;
}

export function pingSubject(score: number): string {
  return score >= 100 ? "Ricky earned all his points!!" : "Ricky missed the mark today";
}

/** Live score for today (used by Ping crew). */
export function todayLiveScore(s: BoardState, today: string): number {
  const snap = replay(s, today);
  const day = s.days[today] || emptyDay();
  return dayScore(s, snap.weights, day, today);
}

// ---------- mutations (return new state; never mutate the input) ----------

function withDay(s: BoardState, iso: string, fn: (d: Day) => void): BoardState {
  const prev = s.days[iso];
  const d: Day = prev
    ? { ...prev, hits: { ...(prev.hits || {}) }, bonus: dayBonus(prev) }
    : emptyDay();
  if (!prev?.hits || typeof prev.hits !== "object") {
    HABIT_META.forEach((h) => { if (d.hits[h.id] == null) d.hits[h.id] = false; });
  }
  fn(d);
  return { ...s, days: { ...s.days, [iso]: d } };
}

export function toggleHabit(s: BoardState, iso: string, id: HabitId): BoardState {
  return withDay(s, iso, (d) => { d.hits[id] = !d.hits[id]; });
}

export function toggleStretch(s: BoardState, iso: string): BoardState {
  return withDay(s, iso, (d) => { d.bonus.stretch = !d.bonus.stretch; });
}

export function bumpBonus(s: BoardState, iso: string, key: BonusKey, delta: 1 | -1): BoardState {
  const cur = s.days[iso] ? dayBonus(s.days[iso])[key] : 0;
  if (delta < 0 && cur <= 0) return s;
  return withDay(s, iso, (d) => { d.bonus[key] = Math.max(0, Math.min(30, cur + delta)); });
}

export function toggleRest(s: BoardState, iso: string): BoardState {
  const existing = s.days[iso];
  if (!(existing && existing.rest) && restCountInWeek(s, iso, iso) >= 2) return s;
  return withDay(s, iso, (d) => {
    d.rest = !d.rest;
    if (d.rest) d.skip = false;
  });
}

export function toggleSkip(s: BoardState, iso: string): BoardState {
  const existing = s.days[iso];
  if (!(existing && existing.skip)) {
    const used = Object.values(s.days).filter((x) => x && x.skip).length;
    if (used >= 2) return s;
  }
  return withDay(s, iso, (d) => {
    d.skip = !d.skip;
    if (d.skip) d.rest = false;
  });
}

export function toggleHoliday(s: BoardState, iso: string): BoardState {
  if (isWeekend(iso)) return s;
  if (s.days[iso] && s.days[iso].skip) return s;
  return withDay(s, iso, (d) => { d.holiday = !d.holiday; });
}

export function setSettings(s: BoardState, fundHolder: string, friends: Friend[]): BoardState {
  return { ...s, fundHolder, friends: friends.map((f) => ({ name: f.name, contact: f.contact })) };
}

// ---------- view model (what render() in the web app computed) ----------

export interface HabitRow {
  id: HabitId;
  name: string;
  hint: string;
  on: boolean;
  disabled: boolean;
  weight: number;
  hot: boolean;
}

export interface BonusRow {
  key: BonusKey;
  label: string;
  hint: string;
  progress: string;
  todayCount: number;
  banked: boolean;
}

export interface ChartPoint {
  iso: string;
  score: number;
  bonus: number;
  logged: boolean;
  warmup: boolean;
}

export type CellKind = "future" | "warmup" | "skip" | "hit" | "mid" | "miss" | "empty";

export interface Cell {
  iso: string;
  label: string;
  kind: CellKind;
  warmupScore?: "hit" | "mid" | "miss";
  today: boolean;
  selected: boolean;
}

export interface BoardView {
  projected: number;
  bonusShown: number;
  daysLeft: number;
  barPct: number;
  status: { text: string; tone: "ok" | "hot" | "plain" };
  dayLabel: string;
  ptsLabel: string;
  habits: HabitRow[];
  stretch: { on: boolean; ptsLabel: string };
  bonuses: BonusRow[];
  rest: { on: boolean; label: string; disabled: boolean };
  holiday: { on: boolean; label: string; disabled: boolean };
  skip: { on: boolean };
  skipsLeft: number;
  canPrev: boolean;
  canNext: boolean;
  chart: { points: ChartPoint[]; totals: { i: number; total: number }[]; meta: string };
  cells: Cell[];
}

export function scoreBand(score: number): "hit" | "mid" | "miss" {
  if (score >= 80) return "hit";
  if (score >= 50) return "mid";
  return "miss";
}

export function buildView(s: BoardState, view: string, today: string, isOwner: boolean): BoardView {
  const snap = replay(s, END);
  const viewSnap = replay(s, view);
  const day = s.days[view] || emptyDay();
  const w = viewSnap.weights;
  const live = dayScore(s, w, day, view);
  const liveBonusInfo = bonusPointsOnDay(s, view, day);
  const liveBonus = liveBonusInfo.pts;
  const viewLogged = !!s.days[view];
  const viewRec = viewLogged && viewSnap.byDay[view] ? viewSnap.byDay[view] : null;
  const viewStored = viewRec ? viewRec.score + (viewRec.bonus || 0) : 0;
  const projected = isWarmup(view) ? snap.total : snap.total - viewStored + live + liveBonus;

  const bonusBanked = periodBonusTotal(s, END);
  let bonusShown = bonusBanked;
  if (!isWarmup(view) && viewLogged) {
    bonusShown = bonusBanked - (viewRec ? viewRec.bonus || 0 : 0) + liveBonus;
  } else if (!isWarmup(view) && !viewLogged && liveBonus) {
    bonusShown = bonusBanked + liveBonus;
  }

  const daysLeft = periodIsos().filter((d) => d >= today && !isWarmup(d)).length;
  const need = BANK - projected;
  let status: BoardView["status"];
  if (projected >= BANK) {
    status = { text: "Slice is banked if you hold this." + (bonusShown ? ` Incl. +${bonusShown} bonus.` : ""), tone: "ok" };
  } else if (need > daysLeft * 100) {
    status = { text: "Behind. Max remaining cannot hit the bank line.", tone: "hot" };
  } else {
    status = { text: `${need} more to bank the slice · ${Math.ceil(need / Math.max(daysLeft, 1))}/day from here.`, tone: "plain" };
  }

  const isToday = view === today;
  const dayLabel = (isToday ? "Today · " : "") + longLabel(view) + (isWarmup(view) ? " · warmup" : "");
  let ptsLabel = `${live} / 100`;
  if (liveBonus) {
    ptsLabel += ` · +${liveBonus} bonus (${liveBonusInfo.parts.map((p) => `${p.label} +${p.pts}`).join(", ")})`;
  }
  if (isWarmup(view)) ptsLabel += " (practice)";

  const baseToday = baseFor(s, view, day);
  const habits: HabitRow[] = habitsFor(s, view, day).map((h) => {
    const on = day.skip || habitHit(s, day, view, h.id);
    const weight = w[h.id] || 0;
    return {
      id: h.id, name: h.name, hint: h.hint, on,
      disabled: !isOwner || day.skip || (h.id === "exercise" && day.rest),
      weight,
      hot: weight > (baseToday[h.id] || 0),
    };
  });

  const b = dayBonus(day);
  const stretch = {
    on: b.stretch,
    ptsLabel: b.stretch && !day.skip ? "+5" : b.stretch && day.skip ? "+0 skip" : "+5",
  };
  const bonuses: BonusRow[] = BONUS_COUNTERS.map((cfg) => {
    const periodCount = bonusCountInPeriod(s, view, cfg.key, cfg.period);
    const unlocked = periodCount >= cfg.min;
    const unlockedToday = bonusUnlockIso(s, view, cfg.key, cfg.min, cfg.period) === view;
    const st = unlocked
      ? unlockedToday ? `banked +${cfg.points} today` : `banked +${cfg.points}`
      : `need ${Math.max(0, cfg.min - periodCount)} more`;
    return {
      key: cfg.key,
      label: cfg.label,
      hint: `${cfg.hint} · ${st}`,
      progress: `${cfg.short} ${periodCount}/${cfg.min}`,
      todayCount: b[cfg.key],
      banked: unlocked,
    };
  });

  const restsUsed = restCountInWeek(s, view, view) + (day.rest ? 1 : 0);
  const workouts = workoutCountInWeek(s, view);
  const needWorkouts = restsUsed > 0 ? restsUsed + 1 : 2;
  const restPays = restsUsed > 0 && workouts >= needWorkouts;
  const rest = {
    on: !!day.rest,
    label: restsUsed === 0
      ? "Rest day (0/2 this week)"
      : `Rest day (${Math.min(restsUsed, 2)}/2 · ${workouts}/${needWorkouts} workouts${restPays ? " · pays" : " · no credit yet"})`,
    disabled: !isOwner || (!day.rest && restCountInWeek(s, view, view) >= 2),
  };
  const holiday = {
    on: !!day.holiday || isWeekend(view),
    label: isWeekend(view) ? "Holiday / vacation (weekend)" : "Holiday / vacation",
    disabled: !isOwner || isWeekend(view) || !!day.skip,
  };

  // Chart (same quirks as renderChart in the web app).
  let loggedN = 0;
  let sum = 0;
  let total = 0;
  const points: ChartPoint[] = [];
  const totals: { i: number; total: number }[] = [];
  periodIsos().forEach((iso, i) => {
    const rec = snap.byDay[iso];
    let score = rec ? rec.score : 0;
    let bonus = rec ? rec.bonus || 0 : 0;
    let logged = !!(rec && rec.logged);
    if (iso === view && logged) {
      score = live;
      bonus = liveBonus;
    }
    if (iso === today && !logged && (live > 0 || liveBonus > 0) && view === today) {
      logged = !!s.days[iso];
      if (logged) {
        score = live;
        bonus = liveBonus;
      }
    }
    if (logged) {
      loggedN += 1;
      sum += score;
      if (!isWarmup(iso)) total += score + bonus;
    }
    points.push({ iso, score, bonus, logged, warmup: isWarmup(iso) });
    if (logged && !isWarmup(iso)) totals.push({ i, total });
  });
  const avg = loggedN ? Math.round(sum / loggedN) : 0;
  const bonusSum = points.reduce((acc, p) => acc + (p.logged && !p.warmup ? p.bonus || 0 : 0), 0);
  const meta = loggedN
    ? `avg ${avg} · ${loggedN} logged · total ${total}${bonusSum ? ` · +${bonusSum} bonus` : ""}`
    : "no days logged yet";

  const cells: Cell[] = periodIsos().map((iso) => {
    const rec = snap.byDay[iso];
    let kind: CellKind = "empty";
    let warmupScore: Cell["warmupScore"];
    if (iso > today) kind = "future";
    else if (isWarmup(iso)) {
      kind = "warmup";
      if (rec && rec.logged) warmupScore = scoreBand(rec.score);
    } else if (rec && rec.day.skip) kind = "skip";
    else if (rec && rec.logged) kind = scoreBand(rec.score);
    return {
      iso, label: String(parseInt(iso.slice(8), 10)), kind, warmupScore,
      today: iso === today, selected: iso === view,
    };
  });

  return {
    projected,
    bonusShown,
    daysLeft,
    barPct: Math.min(100, Math.max(0, (projected / MAX) * 100)),
    status,
    dayLabel,
    ptsLabel,
    habits,
    stretch,
    bonuses,
    rest,
    holiday,
    skip: { on: !!day.skip },
    skipsLeft: snap.skipsLeft,
    canPrev: view > START,
    canNext: view < END,
    chart: { points, totals, meta },
    cells,
  };
}
