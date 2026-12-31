// Web / PWA fallback: expo-secure-store has no web implementation, so use localStorage.
// Same key name as the original web app, so a PWA on the same origin shares the code.
const KEY = "season1-write-key";

function ls(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export async function getWriteKey(): Promise<string | null> {
  try {
    return ls()?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
}

export async function setWriteKey(value: string): Promise<void> {
  ls()?.setItem(KEY, value);
}

export async function clearWriteKey(): Promise<void> {
  ls()?.removeItem(KEY);
}
