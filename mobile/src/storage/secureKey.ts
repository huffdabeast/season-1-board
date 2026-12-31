// Native (Expo Go / iOS): sync code lives in the iOS Keychain via expo-secure-store.
import * as SecureStore from "expo-secure-store";

const KEY = "season1-write-key";

export async function getWriteKey(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function setWriteKey(value: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, value);
}

export async function clearWriteKey(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}
