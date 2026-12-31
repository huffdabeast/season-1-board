import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { StyleProp, TextStyle, ViewStyle } from "react-native";

import { colors, fonts } from "./theme";

export function T({ children, style, mono, weight, numberOfLines }: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  mono?: boolean;
  weight?: "regular" | "medium" | "semi";
  numberOfLines?: number;
}) {
  const family = mono
    ? weight === "semi" ? fonts.monoSemi : fonts.mono
    : weight === "semi" ? fonts.sansSemi : weight === "medium" ? fonts.sansMedium : fonts.sans;
  return (
    <Text numberOfLines={numberOfLines} style={[{ color: colors.ink, fontFamily: family, fontSize: 16, lineHeight: 24 }, style]}>
      {children}
    </Text>
  );
}

export function Btn({ label, onPress, pressed, tone = "go", disabled, style, accessibilityLabel }: {
  label: string;
  onPress: () => void;
  pressed?: boolean;
  tone?: "go" | "heat";
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const accent = tone === "heat" ? colors.heat : colors.go;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: !!disabled, selected: pressed }}
      style={({ pressed: down }) => [
        s.btn,
        pressed ? { borderColor: accent } : null,
        down ? { opacity: 0.7 } : null,
        style,
      ]}
    >
      <T style={{ color: pressed ? accent : disabled ? colors.mute : colors.ink, fontSize: 15 }}>{label}</T>
    </Pressable>
  );
}

export function Section({ title, right, children, style }: {
  title?: string;
  right?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ marginTop: 28 }, style]}>
      {title ? (
        <View style={s.sectionHead}>
          <T weight="semi" style={{ fontSize: 17 }}>{title}</T>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Note({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <T style={[{ color: colors.mute, fontSize: 14, lineHeight: 21 }, style]}>{children}</T>;
}

export const s = StyleSheet.create({
  btn: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 10,
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: "center",
  },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 10,
    gap: 12,
  },
  row: { flexDirection: "row", alignItems: "center" },
  panel: {
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
    padding: 16,
  },
  input: {
    backgroundColor: colors.fill,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 10,
    paddingHorizontal: 12,
    minHeight: 44,
    marginTop: 4,
    color: colors.ink,
    fontFamily: fonts.sans,
    fontSize: 16,
  },
});
