import { Pressable, View } from "react-native";

import { BANK, MAX } from "../logic/config";
import { addDays, bumpBonus, toggleHabit, toggleHoliday, toggleRest, toggleSkip, toggleStretch } from "../logic/board";
import type { BoardView } from "../logic/board";
import type { Board } from "../useBoard";
import { Check } from "../ui/Check";
import { tick } from "../ui/haptics";
import { Btn, Note, s, T } from "../ui/kit";
import { colors, tabular } from "../ui/theme";

export function BankCard({ v }: { v: BoardView }) {
  const statusColor = v.status.tone === "ok" ? colors.go : v.status.tone === "hot" ? colors.heat : colors.mute;
  return (
    <View style={{ marginTop: 22 }} accessibilityLabel={`Period score ${v.projected} of ${BANK}`}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
        <T mono weight="semi" style={[{ fontSize: 46, lineHeight: 50, letterSpacing: -1.5 }, tabular]}>
          {v.projected}
          <T mono weight="semi" style={{ fontSize: 19, color: colors.mute }}> / {BANK}</T>
        </T>
        <View style={{ alignItems: "flex-end" }}>
          <Note>{v.daysLeft} days left</Note>
          <Note>{MAX} max</Note>
          {v.bonusShown ? <Note>+{v.bonusShown} bonus</Note> : null}
        </View>
      </View>
      <View style={{ height: 10, backgroundColor: colors.fill, marginTop: 12, overflow: "visible" }}>
        <View style={{ height: 10, width: `${v.barPct}%`, backgroundColor: colors.go }} />
        <View
          style={{
            position: "absolute", top: -3, bottom: -3, width: 2,
            left: `${(BANK / MAX) * 100}%`, backgroundColor: colors.ink, opacity: 0.85,
          }}
        />
      </View>
      <T style={{ color: statusColor, fontSize: 14, marginTop: 8 }}>{v.status.text}</T>
    </View>
  );
}

export function TodayScreen({ board, v }: { board: Board; v: BoardView }) {
  const { view, setView, update, isOwner } = board;
  const act = (fn: Parameters<Board["update"]>[0]) => {
    tick();
    update(fn);
  };

  return (
    <View>
      <BankCard v={v} />

      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginTop: 30, gap: 12 }}>
        <T weight="semi" style={{ fontSize: 17, flexShrink: 1 }}>{v.dayLabel}</T>
      </View>
      <T mono style={[{ color: colors.mute, fontSize: 14, marginBottom: 10 }, tabular]}>{v.ptsLabel}</T>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
        <Btn label="‹ Previous" disabled={!v.canPrev} onPress={() => { tick(); setView(addDays(view, -1)); }} />
        <Btn label="Next ›" disabled={!v.canNext} onPress={() => { tick(); setView(addDays(view, 1)); }} />
      </View>

      <View style={{ borderTopWidth: 1, borderTopColor: colors.line }}>
        {v.habits.map((h) => (
          <Pressable
            key={h.id}
            disabled={h.disabled}
            onPress={() => act((st) => toggleHabit(st, view, h.id))}
            accessibilityRole={isOwner ? "checkbox" : "text"}
            accessibilityState={{ checked: h.on, disabled: h.disabled }}
            accessibilityLabel={`${h.name}, ${h.weight} points`}
            style={({ pressed }) => [rowStyle, pressed ? { backgroundColor: colors.paper } : null]}
          >
            <Check on={h.on} />
            <View style={{ flex: 1 }}>
              <T weight="medium" style={{ color: h.on ? colors.ink : colors.mute }}>{h.name}</T>
              <Note style={{ fontSize: 13, lineHeight: 18 }}>{h.hint}</Note>
            </View>
            <T mono style={[{ color: h.hot ? colors.heat : h.on ? colors.ink : colors.mute, fontSize: 15 }, tabular]}>{h.weight}</T>
          </Pressable>
        ))}
      </View>

      <View style={{ marginTop: 22, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 6 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginVertical: 8 }}>
          <T weight="semi" style={{ fontSize: 15 }}>Bonuses</T>
          <T mono style={{ color: colors.heat, fontSize: 12, letterSpacing: 0.3 }}>EXTRA · NOT CORE</T>
        </View>
        <Pressable
          disabled={!isOwner}
          onPress={() => act((st) => toggleStretch(st, view))}
          accessibilityRole={isOwner ? "checkbox" : "text"}
          accessibilityState={{ checked: v.stretch.on }}
          style={({ pressed }) => [rowStyle, pressed ? { backgroundColor: colors.paper } : null]}
        >
          <Check on={v.stretch.on} color={colors.heat} />
          <View style={{ flex: 1 }}>
            <T weight="medium" style={{ color: v.stretch.on ? colors.ink : colors.mute }}>Morning back stretch</T>
            <Note style={{ fontSize: 13, lineHeight: 18 }}>bonus · daily · resets each day</Note>
          </View>
          <T mono style={{ color: v.stretch.on ? colors.go : colors.heat, fontSize: 14 }}>{v.stretch.ptsLabel}</T>
        </Pressable>
        {v.bonuses.map((b) => (
          <View key={b.key} style={[rowStyle, { gap: 10 }]}>
            <View style={{ flex: 1 }}>
              <T weight="medium" style={{ color: b.banked ? colors.ink : colors.mute }}>{b.label}</T>
              <Note style={{ fontSize: 13, lineHeight: 18 }}>{b.hint}</Note>
              <T mono style={{ color: b.banked ? colors.go : colors.heat, fontSize: 13, marginTop: 2 }}>{b.progress}</T>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Btn
                label="−"
                accessibilityLabel={`Decrease ${b.label}`}
                disabled={!isOwner || b.todayCount <= 0}
                onPress={() => act((st) => bumpBonus(st, view, b.key, -1))}
                style={{ width: 44, alignItems: "center", paddingHorizontal: 0 }}
              />
              <T mono style={[{ minWidth: 32, textAlign: "center" }, tabular]}>{b.todayCount}</T>
              <Btn
                label="+"
                accessibilityLabel={`Increase ${b.label}`}
                disabled={!isOwner}
                onPress={() => act((st) => bumpBonus(st, view, b.key, 1))}
                style={{ width: 44, alignItems: "center", paddingHorizontal: 0 }}
              />
            </View>
          </View>
        ))}
      </View>

      {isOwner ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 18 }}>
          <Btn label={v.rest.label} pressed={v.rest.on} disabled={v.rest.disabled} onPress={() => act((st) => toggleRest(st, view))} />
          <Btn label={v.holiday.label} pressed={v.holiday.on} disabled={v.holiday.disabled} onPress={() => act((st) => toggleHoliday(st, view))} />
          <Btn label="Skip token · 80 pts" tone="heat" pressed={v.skip.on} onPress={() => act((st) => toggleSkip(st, view))} />
        </View>
      ) : null}
      <T style={{ color: colors.mute, fontSize: 14, marginTop: 12 }}>
        Skip tokens left: <T weight="semi" style={{ fontSize: 14 }}>{v.skipsLeft}</T> of 2
      </T>
    </View>
  );
}

const rowStyle = [
  s.row,
  {
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 2,
    minHeight: 56,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
];
