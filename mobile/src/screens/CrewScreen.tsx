import { useState } from "react";
import { Alert, Linking, Platform, Share, TextInput, View } from "react-native";
import * as Clipboard from "expo-clipboard";

import { API_URL, shareUrl } from "../api";
import { PERIOD } from "../logic/config";
import { isEmail, pingSubject, pingText, setSettings, todayLiveScore } from "../logic/board";
import type { Friend } from "../logic/board";
import type { Board } from "../useBoard";
import { success, tick } from "../ui/haptics";
import { Btn, Note, s, Section, T } from "../ui/kit";
import { colors, fonts } from "../ui/theme";

function Field({ label, value, onChange, editable, placeholder, maxLength, mono, keyboardType }: {
  label: string;
  value: string;
  onChange?: (v: string) => void;
  editable: boolean;
  placeholder?: string;
  maxLength: number;
  mono?: boolean;
  keyboardType?: "default" | "email-address";
}) {
  return (
    <View style={{ marginTop: 12, flex: 1 }}>
      <Note style={{ fontSize: 13 }}>{label}</Note>
      <TextInput
        value={value}
        onChangeText={onChange}
        editable={editable}
        placeholder={placeholder}
        placeholderTextColor="#7d7262"
        maxLength={maxLength}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        keyboardType={keyboardType}
        accessibilityLabel={label}
        style={[s.input, mono ? { fontFamily: fonts.mono, fontSize: 14 } : null, editable ? null : { color: colors.mute }]}
      />
    </View>
  );
}

function confirm(title: string, message: string, onYes: () => void) {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.confirm(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Remove", style: "destructive", onPress: onYes },
  ]);
}

export function CrewScreen({ board }: { board: Board }) {
  const { state, isOwner, writeKey, update, claim, forget, today, ready, claiming } = board;
  // Controlled straight from board state: owner edits apply synchronously, viewers get polled updates.
  const fund = state.fundHolder;
  const friends = state.friends;
  const [codeIn, setCodeIn] = useState("");
  const [claimMsg, setClaimMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [copyMsg, setCopyMsg] = useState("");
  const [syncMsg, setSyncMsg] = useState("");

  const live = todayLiveScore(state, today);
  const message = pingText(live, shareUrl());
  const emailFriends = state.friends.filter((f) => isEmail(f.contact));

  const saveSettings = (nextFund: string, nextFriends: Friend[]) => {
    update((st) => setSettings(st, nextFund, nextFriends));
  };
  const setFriend = (i: number, patch: Partial<Friend>) => {
    saveSettings(fund, friends.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  };

  const copy = async (text: string, done: (m: string) => void, ok: string) => {
    try {
      await Clipboard.setStringAsync(text);
      success();
      done(ok);
    } catch {
      done("Copy failed. Select the text and copy it.");
    }
  };

  const share = async () => {
    tick();
    try {
      await Share.share({ message });
    } catch {
      await copy(message, setCopyMsg, "Sharing is unavailable here. Copied instead.");
    }
  };

  const email = (f: Friend) => {
    tick();
    const url = "mailto:" + encodeURIComponent(f.contact.trim()) +
      "?subject=" + encodeURIComponent(pingSubject(live)) +
      "&body=" + encodeURIComponent(message);
    Linking.openURL(url).catch(() => setCopyMsg("No mail app available."));
  };

  const doClaim = async () => {
    if (!ready || busy || claiming) return;
    setBusy(true);
    const r = await claim(codeIn);
    setBusy(false);
    setClaimMsg(r.message);
    if (r.ok) {
      success();
      setCodeIn("");
    }
  };

  return (
    <View>
      {isOwner ? (
        <Section title="Ping crew" style={{ marginTop: 20 }}>
          <Note style={{ marginBottom: 10 }}>Share or copy this. Nothing is sent until you choose where it goes.</Note>
          <View style={[s.panel, { backgroundColor: colors.fill }]}>
            <T mono style={{ fontSize: 14, lineHeight: 21 }}>{message}</T>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            <Btn label="Share…" onPress={share} />
            <Btn label="Copy message" onPress={() => { tick(); void copy(message, setCopyMsg, "Copied."); }} />
            {emailFriends.map((f, i) => (
              <Btn key={i} label={"Email " + (f.name.trim() || f.contact.trim())} onPress={() => email(f)} />
            ))}
          </View>
          {copyMsg ? <Note style={{ marginTop: 8 }} >{copyMsg}</Note> : null}
        </Section>
      ) : null}

      <Section title="Board settings" style={isOwner ? undefined : { marginTop: 20 }}>
        <View style={s.panel}>
          {isOwner ? (
            <View>
              <Note>To edit on another phone or computer, copy this sync code and paste it there under Settings.</Note>
              <Field label="Sync code" value={writeKey || ""} editable={false} maxLength={80} mono />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                <Btn label="Copy sync code" onPress={() => { tick(); void copy(writeKey || "", setSyncMsg, "Sync code copied."); }} />
                <Btn
                  label="Stop editing on this device"
                  onPress={() =>
                    confirm(
                      "Stop editing here?",
                      "This removes the sync code from this device only. The board and other devices are not changed. Keep a copy of the code first.",
                      () => { void forget(); setSyncMsg(""); },
                    )
                  }
                />
              </View>
              {syncMsg ? <Note style={{ marginTop: 8 }}>{syncMsg}</Note> : null}
            </View>
          ) : (
            <View>
              <Note>
                View only. To edit from this device, open the board on a device that already edits it, go to Settings, copy the sync
                code, and paste it here.
              </Note>
              <Field label="Paste sync code" value={codeIn} onChange={setCodeIn} editable={!busy} placeholder="Code from your other device" maxLength={80} mono />
              <View style={{ flexDirection: "row", marginTop: 10 }}>
                <Btn
                  label={!ready ? "Loading board…" : busy || claiming ? "Checking…" : "Enable editing on this device"}
                  disabled={!ready || busy || claiming}
                  onPress={doClaim}
                />
              </View>
              {claimMsg ? <Note style={{ marginTop: 8 }} >{claimMsg}</Note> : null}
            </View>
          )}

          <View style={{ height: 1, backgroundColor: colors.line, marginVertical: 16 }} />
          <Note>Fund holder and up to three friends who can watch the live board. Leave blank until you have names.</Note>
          <Field
            label={`Fund holder ($${PERIOD.fund})`}
            value={fund}
            onChange={(v) => saveSettings(v, friends)}
            editable={isOwner}
            placeholder={`Who holds the $${PERIOD.fund}`}
            maxLength={80}
          />
          <Note style={{ marginTop: 14 }}>Support friends: name plus Slack handle or email. They get a view-only link.</Note>
          {friends.map((f, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 8 }}>
              <Field label={`Friend ${i + 1} name`} value={f.name} onChange={(v) => setFriend(i, { name: v })} editable={isOwner} placeholder="Friend name" maxLength={80} />
              <Field
                label={`Friend ${i + 1} contact`}
                value={f.contact}
                onChange={(v) => setFriend(i, { contact: v })}
                editable={isOwner}
                placeholder="@slack or email"
                maxLength={120}
                keyboardType="email-address"
              />
            </View>
          ))}
        </View>
      </Section>

      <Section title="Live board">
        <Note>View-only link for friends:</Note>
        <T mono style={{ fontSize: 13, color: colors.ink }} >{shareUrl()}</T>
        <Note style={{ marginTop: 6, fontSize: 13 }}>Data: {API_URL}/api/state · saved on this device and synced to the live board.</Note>
      </Section>
    </View>
  );
}
