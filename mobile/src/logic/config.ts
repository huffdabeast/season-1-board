// Period configuration. Mirrors the constants at the top of public/index.html.
// Period 3: Oct 26 – Nov 22, 2026, every day scored.
// A future period should get its own config (and archive the old KV state first),
// see PLAN.md "Open questions".

export const PERIOD = {
  name: "Period 3",
  start: "2026-10-26",
  days: 28,
  warmupDays: 0,
  bank: 2240,
  max: 2800,
  fund: 333,
  storageKey: "season1-p3",
} as const;

export const START = PERIOD.start;
export const DAYS = PERIOD.days;
export const WARMUP_DAYS = PERIOD.warmupDays;
export const BANK = PERIOD.bank;
export const MAX = PERIOD.max;

export const TZ = "America/Los_Angeles";

export type HabitId =
  | "exercise"
  | "sleep"
  | "alcohol"
  | "protein"
  | "work"
  | "curfew"
  | "snacks"
  | "sweets"
  | "veggies"
  | "outdoor";

export type Weights = Partial<Record<HabitId, number>>;

export const BASE_WD: Record<HabitId, number> = {
  exercise: 22, sleep: 12, alcohol: 12, protein: 12,
  work: 8, curfew: 8, snacks: 6, sweets: 8, veggies: 6, outdoor: 6,
};

// Weekends: no work, 8 pts redistributed.
export const BASE_WE: Weights = {
  exercise: 24, sleep: 13, alcohol: 12, protein: 13,
  curfew: 8, snacks: 7, sweets: 8, veggies: 7, outdoor: 8,
};

export interface HabitMeta {
  id: HabitId;
  name: string;
  hint: string;
}

export const HABIT_META: readonly HabitMeta[] = [
  { id: "exercise", name: "Exercise", hint: "30 min" },
  { id: "sleep", name: "Sleep", hint: "7h+ and no screens (Kindle ok)" },
  { id: "alcohol", name: "No alcohol", hint: "binary" },
  { id: "protein", name: "Protein", hint: "3 units: eggs, shake, bar" },
  { id: "work", name: "Work < 8.5h", hint: "lunch counts · weekdays" },
  { id: "curfew", name: "No food after 7pm", hint: "water ok, calories count" },
  { id: "snacks", name: "< 3 snacks", hint: "meals don't count" },
  { id: "sweets", name: "No sweets", hint: "fruit is fine" },
  { id: "veggies", name: "Modest lunch", hint: "real meal, not oversized" },
  { id: "outdoor", name: "Outdoor / sun", hint: "20 min outside" },
];

export const HABITS_WD = HABIT_META;
export const HABITS_WE = HABIT_META.filter((h) => h.id !== "work");

export type BonusKey = "parents" | "sister" | "wife";

export interface BonusCounterCfg {
  key: BonusKey;
  label: string;
  short: string;
  hint: string;
  min: number;
  points: number;
  period: "week" | "month";
}

export const BONUS_COUNTERS: readonly BonusCounterCfg[] = [
  { key: "parents", label: "Call parents", short: "Parents", hint: "bonus · weekly · bank +15 at 2", min: 2, points: 15, period: "week" },
  { key: "sister", label: "Call sister", short: "Sister", hint: "bonus · weekly · bank +10 at 1", min: 1, points: 10, period: "week" },
  { key: "wife", label: "Meaningful thing for wife", short: "Wife", hint: "bonus · monthly · bank +25 at 1 · outside ordinary", min: 1, points: 25, period: "month" },
];

export const FOOTER_NOTE =
  "20 min outside covers sun. Fruit is not sweets. Sleep is last night: 7h+ and no screens except Kindle. " +
  "Kitchen closes at 7pm PT. Work under 8.5 hours weekdays only. Weekends redistribute those pts. " +
  "Rest days (max 2/week) only credit exercise when that week has at least rests+1 workout days. " +
  "Modest lunch replaces veggies. Bonuses are extras (stretch +5/day; parents +15 at 2 calls/week; " +
  "sister +10 at 1/week; wife +25 at 1 meaningful thing/month) and do not replace core misses.";
