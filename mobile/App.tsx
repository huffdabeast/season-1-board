import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, RefreshControl, ScrollView, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { useFonts } from "expo-font";
// Import single weights so only these five font files are bundled.
import { IBMPlexSans_400Regular } from "@expo-google-fonts/ibm-plex-sans/400Regular";
import { IBMPlexSans_500Medium } from "@expo-google-fonts/ibm-plex-sans/500Medium";
import { IBMPlexSans_600SemiBold } from "@expo-google-fonts/ibm-plex-sans/600SemiBold";
import { IBMPlexMono_500Medium } from "@expo-google-fonts/ibm-plex-mono/500Medium";
import { IBMPlexMono_600SemiBold } from "@expo-google-fonts/ibm-plex-mono/600SemiBold";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { PERIOD } from "./src/logic/config";
import { buildView, shortLabel, END } from "./src/logic/board";
import { useBoard } from "./src/useBoard";
import type { SyncState } from "./src/useBoard";
import { CrewScreen } from "./src/screens/CrewScreen";
import { PeriodScreen } from "./src/screens/PeriodScreen";
import { TodayScreen } from "./src/screens/TodayScreen";
import { tick } from "./src/ui/haptics";
import { InstallBanner } from "./src/ui/InstallBanner";
import { Note, T } from "./src/ui/kit";
import { colors, MAX_WIDTH } from "./src/ui/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

type Tab = "today" | "period" | "crew";

function initialTab(): Tab {
  if (Platform.OS === "web" && typeof location !== "undefined") {
    const t = new URLSearchParams(location.search).get("tab");
    if (t === "period" || t === "crew") return t;
  }
  return "today";
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSans_400Regular, IBMPlexSans_500Medium, IBMPlexSans_600SemiBold, IBMPlexMono_500Medium, IBMPlexMono_600SemiBold,
  });
  const fontsReady = fontsLoaded || !!fontError;
  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync().catch(() => {});
  }, [fontsReady]);
  if (!fontsReady) return null;
  return (
    <SafeAreaProvider style={{ backgroundColor: colors.bg }}>
      <StatusBar style="light" />
      <Main />
    </SafeAreaProvider>
  );
}

const SYNC_LABEL: Record<SyncState, string> = {
  loading: "Loading…",
  synced: "Synced",
  saving: "Saving…",
  offline: "Offline · saved on device",
  "view-only": "View only",
};

function Main() {
  const board = useBoard();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [refreshing, setRefreshing] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const v = useMemo(() => buildView(board.state, board.view, board.today, board.isOwner), [board.state, board.view, board.today, board.isOwner]);

  const go = (t: Tab) => {
    if (t === tab) scroll.current?.scrollTo({ y: 0, animated: true });
    tick();
    setTab(t);
  };
  const holder = board.state.fundHolder.trim();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: 32, paddingHorizontal: 20, width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center" }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            tintColor={colors.mute}
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await board.refresh();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T mono weight="semi" style={{ fontSize: 22, lineHeight: 28, letterSpacing: -0.6 }}>Season 1</T>
            <Note style={{ fontSize: 15 }}>
              {shortLabel(PERIOD.start)} – {shortLabel(END)} · scored · ${PERIOD.fund} on the line
            </Note>
          </View>
          <View
            accessibilityLabel={"Sync status: " + SYNC_LABEL[board.sync]}
            style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 6 }}
          >
            <View
              style={{
                width: 7, height: 7, borderRadius: 4,
                backgroundColor: board.sync === "synced" ? colors.go : board.sync === "offline" ? colors.heat : colors.mute,
              }}
            />
            <Note style={{ fontSize: 12 }}>{SYNC_LABEL[board.sync]}</Note>
          </View>
        </View>
        <Pressable
          disabled={!board.isOwner}
          onPress={() => go("crew")}
          accessibilityRole={board.isOwner ? "button" : "text"}
          style={{ minHeight: 40, justifyContent: "center" }}
        >
          <Note style={{ fontSize: 15 }}>
            Held by{" "}
            {holder ? <T weight="semi" style={{ fontSize: 15 }}>{holder}</T> : board.isOwner ? "— tap to set" : "—"}
          </Note>
        </Pressable>
        {!board.isOwner && board.ready ? (
          <View style={{ borderLeftWidth: 2, borderLeftColor: colors.go, paddingLeft: 12, marginTop: 4 }}>
            <Note>Live board · view only · paste your sync code in Crew to edit</Note>
          </View>
        ) : null}
        <InstallBanner />

        {tab === "today" ? <TodayScreen board={board} v={v} /> : null}
        {tab === "period" ? (
          <PeriodScreen
            v={v}
            view={board.view}
            onPick={(iso) => {
              board.setView(iso);
              setTab("today");
              scroll.current?.scrollTo({ y: 0, animated: false });
            }}
          />
        ) : null}
        {tab === "crew" ? <CrewScreen board={board} /> : null}
      </ScrollView>

      <TabBar tab={tab} onTab={go} bottom={insets.bottom} />
    </View>
  );
}

function TabIcon({ name, color }: { name: Tab; color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22" fill="none" stroke={color} strokeWidth={1.7}>
      {name === "today" ? (
        <>
          <Rect x={3} y={3} width={16} height={16} />
          <Path d="M6.5 11.2 L9.6 14.3 L15.5 7.8" />
        </>
      ) : name === "period" ? (
        <>
          <Path d="M3 19 H19" />
          <Path d="M6 16 V10 M10 16 V6 M14 16 V12 M18 16 V8" />
        </>
      ) : (
        <>
          <Circle cx={8} cy={8} r={3} />
          <Circle cx={15} cy={9} r={2.4} />
          <Path d="M2.8 18.5 C3.5 14.5 12.5 14.5 13.2 18.5 M13.6 14 C16.5 13.4 19 14.8 19.4 17.6" />
        </>
      )}
    </Svg>
  );
}

function TabBar({ tab, onTab, bottom }: { tab: Tab; onTab: (t: Tab) => void; bottom: number }) {
  const items: { id: Tab; label: string }[] = [
    { id: "today", label: "Today" },
    { id: "period", label: "Period" },
    { id: "crew", label: "Crew" },
  ];
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        borderTopWidth: 1,
        borderTopColor: colors.line,
        backgroundColor: colors.paper,
        paddingBottom: Math.max(bottom, 6),
        paddingTop: 6,
      }}
    >
      {items.map((it) => {
        const on = it.id === tab;
        const c = on ? colors.go : colors.mute;
        return (
          <Pressable
            key={it.id}
            onPress={() => onTab(it.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={it.label}
            style={{ flex: 1, alignItems: "center", justifyContent: "center", minHeight: 48, gap: 2 }}
          >
            <TabIcon name={it.id} color={c} />
            <T style={{ fontSize: 11, lineHeight: 14, color: c }} weight={on ? "semi" : "medium"}>{it.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}
