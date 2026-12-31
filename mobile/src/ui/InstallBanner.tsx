// PWA "Add to Home Screen" helper. Renders only on web, and only when not already installed.
// - iOS Safari has no install prompt API, so show the Share → Add to Home Screen steps.
// - Chrome/Edge/Android fire `beforeinstallprompt`; show an Install button for it.
import { useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";

import { loadUiPref, saveUiPref } from "../storage/localBoard";
import { Btn, Note, T } from "./kit";
import { colors } from "./theme";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return true;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return !!nav.standalone || !!window.matchMedia?.("(display-mode: standalone)").matches;
}

function isIosSafari(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

export function InstallBanner() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState(true);
  const [ios] = useState(() => Platform.OS === "web" && isIosSafari());

  useEffect(() => {
    if (Platform.OS !== "web" || isStandalone()) return;
    let alive = true;
    loadUiPref("install-dismissed").then((v) => {
      if (alive && v !== "1") setHidden(false);
    });
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => setHidden(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      alive = false;
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (Platform.OS !== "web" || hidden) return null;
  if (!ios && !prompt) {
    // Desktop browsers without an install prompt: keep quiet.
    return null;
  }

  const dismiss = () => {
    setHidden(true);
    void saveUiPref("install-dismissed", "1");
  };

  return (
    <View
      accessibilityRole="summary"
      style={{ borderWidth: 1, borderColor: colors.go, backgroundColor: colors.paper, padding: 14, marginTop: 14, gap: 8 }}
    >
      <T weight="semi" style={{ fontSize: 15 }}>Install Season 1 on your home screen</T>
      {ios ? (
        <Note>
          In Safari, tap the Share button (square with an arrow), then choose <T weight="semi" style={{ fontSize: 14 }}>Add to Home Screen</T>.
          It opens full screen like an app, with no App Store needed.
        </Note>
      ) : (
        <Note>Opens full screen like an app, with no App Store needed.</Note>
      )}
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        {prompt ? (
          <Btn
            label="Install"
            pressed
            onPress={async () => {
              await prompt.prompt();
              const choice = await prompt.userChoice.catch(() => null);
              setPrompt(null);
              if (choice?.outcome === "accepted") setHidden(true);
            }}
          />
        ) : null}
        <Pressable onPress={dismiss} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}>
          <Note>Not now</Note>
        </Pressable>
      </View>
    </View>
  );
}
