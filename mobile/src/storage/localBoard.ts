// Device copy of the board (AsyncStorage works in Expo Go and falls back to localStorage on web).
import AsyncStorage from "@react-native-async-storage/async-storage";

import { PERIOD } from "../logic/config.ts";
import { normalizeState } from "../logic/board.ts";
import type { BoardState } from "../logic/board.ts";

export async function loadLocal(): Promise<BoardState> {
  try {
    const raw = await AsyncStorage.getItem(PERIOD.storageKey);
    return normalizeState(raw ? JSON.parse(raw) : {});
  } catch {
    return normalizeState({});
  }
}

export async function saveLocal(state: BoardState): Promise<void> {
  try {
    await AsyncStorage.setItem(PERIOD.storageKey, JSON.stringify(state));
  } catch {
    // storage full / unavailable: the server copy is still the source of truth
  }
}

const UI_PREFIX = "season1-ui-";

export async function loadUiPref(name: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(UI_PREFIX + name);
  } catch {
    return null;
  }
}

export async function saveUiPref(name: string, value: string): Promise<void> {
  try {
    await AsyncStorage.setItem(UI_PREFIX + name, value);
  } catch {
    // ignore
  }
}
