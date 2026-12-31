import { Pressable, View } from "react-native";

import { FOOTER_NOTE, PERIOD } from "../logic/config";
import { shortLabel } from "../logic/board";
import type { BoardView, Cell } from "../logic/board";
import { Chart } from "../ui/Chart";
import { tick } from "../ui/haptics";
import { Note, Section, T } from "../ui/kit";
import { colors, tabular } from "../ui/theme";

const WEEK_HEAD = ["M", "T", "W", "T", "F", "S", "S"]; // Period starts on a Monday (Oct 26)

function cellColors(c: Cell): { bg: string; fg: string; border: string; dashed?: boolean } {
  switch (c.kind) {
    case "hit": return { bg: colors.cellHitBg, fg: colors.go, border: colors.goDim };
    case "mid": return { bg: colors.cellMidBg, fg: colors.heat, border: colors.cellMidBorder };
    case "miss": return { bg: colors.cellMissBg, fg: colors.bad, border: colors.cellMissBorder };
    case "skip": return { bg: colors.cellSkipBg, fg: colors.mute, border: colors.line };
    case "warmup": return { bg: colors.cellWarmBg, fg: colors.mute, border: colors.cellWarmBorder, dashed: true };
    case "future": return { bg: "transparent", fg: colors.mute, border: colors.line };
    default: return { bg: colors.paper, fg: colors.mute, border: colors.line };
  }
}

function Legend() {
  const items: [string, string, boolean?][] = [
    ["80+", colors.go], ["50–79", colors.heat], ["<50", colors.bad], ["empty", colors.fill, true],
  ];
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 8 }}>
      {items.map(([label, c, outline]) => (
        <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 9, height: 9, backgroundColor: c, borderWidth: outline ? 1 : 0, borderColor: colors.line }} />
          <Note style={{ fontSize: 13 }}>{label}</Note>
        </View>
      ))}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View style={{ width: 12, height: 2, backgroundColor: colors.ink }} />
        <Note style={{ fontSize: 13 }}>total</Note>
      </View>
    </View>
  );
}

export function PeriodScreen({ v, view, onPick }: { v: BoardView; view: string; onPick: (iso: string) => void }) {
  const pick = (iso: string) => {
    tick();
    onPick(iso);
  };
  return (
    <View>
      <Section
        title="Daily scores"
        right={<T mono style={[{ color: colors.mute, fontSize: 13, flexShrink: 1, textAlign: "right" }, tabular]}>{v.chart.meta}</T>}
        style={{ marginTop: 20 }}
      >
        <Chart chart={v.chart} view={view} onSelect={pick} />
        <Legend />
        <Note style={{ marginTop: 6, fontSize: 13 }}>Tap a bar or a day to open it.</Note>
      </Section>

      <Section title={PERIOD.name} right={<Note style={{ fontSize: 13 }}>{shortLabel(PERIOD.start)} – {shortLabel(v.cells[v.cells.length - 1].iso)}</Note>}>
        <View style={{ flexDirection: "row", gap: 6, marginBottom: 6 }}>
          {WEEK_HEAD.map((d, i) => (
            <T key={i} mono style={{ flex: 1, textAlign: "center", color: colors.mute, fontSize: 12 }}>{d}</T>
          ))}
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -3 }}>
          {v.cells.map((c) => {
            const k = cellColors(c);
            return (
              <View key={c.iso} style={{ width: `${100 / 7}%`, padding: 3 }}>
                <Pressable
                  onPress={() => pick(c.iso)}
                  accessibilityRole="button"
                  accessibilityLabel={`${shortLabel(c.iso)}${c.today ? ", today" : ""}, ${c.kind}`}
                  accessibilityState={{ selected: c.selected }}
                  style={({ pressed }) => ({
                    aspectRatio: 1,
                    minHeight: 40,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: k.bg,
                    borderWidth: c.selected ? 2 : 1,
                    borderStyle: k.dashed ? "dashed" : "solid",
                    borderColor: c.selected || c.today ? colors.ink : k.border,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <T mono style={{ color: c.today ? colors.ink : k.fg, fontSize: 14 }}>{c.label}</T>
                </Pressable>
              </View>
            );
          })}
        </View>
      </Section>

      <Note style={{ marginTop: 28, fontSize: 13, lineHeight: 20 }}>{FOOTER_NOTE}</Note>
    </View>
  );
}
