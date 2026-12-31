import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

export function tick(): void {
  if (Platform.OS === "web") return;
  Haptics.selectionAsync().catch(() => {});
}

export function success(): void {
  if (Platform.OS === "web") return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
