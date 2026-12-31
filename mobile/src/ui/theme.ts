// Same palette as the web app (:root CSS variables in public/index.html).
import { Platform } from "react-native";

export const colors = {
  bg: "#16130f",
  paper: "#1e1a14",
  ink: "#f3ead8",
  mute: "#b6a890",
  line: "#3d362c",
  go: "#c5d15c",
  goDim: "#8a9438",
  heat: "#e0843f",
  bad: "#c45c4a",
  fill: "#2c271f",
  cellHitBg: "#2a3118",
  cellMidBg: "#322616",
  cellMidBorder: "#8a5a2c",
  cellMissBg: "#2a1614",
  cellMissBorder: "#7a3a32",
  cellSkipBg: "#2a2418",
  cellWarmBg: "#242018",
  cellWarmBorder: "#5a5040",
} as const;

export const fonts = {
  sans: "IBMPlexSans_400Regular",
  sansMedium: "IBMPlexSans_500Medium",
  sansSemi: "IBMPlexSans_600SemiBold",
  mono: "IBMPlexMono_500Medium",
  monoSemi: "IBMPlexMono_600SemiBold",
} as const;

export const tabular = Platform.OS === "web" ? {} : { fontVariant: ["tabular-nums" as const] };

export const MAX_WIDTH = 672; // 42rem, same as the web app's .wrap
