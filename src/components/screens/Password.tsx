import { useState } from "react";
import { Text, TextInput, ScrollView } from "react-native";
import { api, type Session } from "../../api/core/client";
import { s } from "../../theme/styles";
import { Action } from "../ui/Action";
export function Password({
  session,
  exit,
}: {
  session: Session;
  exit: () => void;
}) {
  const [current, old] = useState(""),
    [password, update] = useState(""),
    [repeat, confirm] = useState(""),
    [error, show] = useState(false),
    [busy, wait] = useState(false);
  return (
    <ScrollView
      contentContainerStyle={{ gap: 16, paddingVertical: 24 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={s.heading}>Change password</Text>
      <Text style={s.muted}>
        Use at least 12 characters. Sign in again after saving.
      </Text>
      <TextInput
        style={s.input}
        secureTextEntry
        placeholder="Current password"
        onChangeText={old}
      />
      <TextInput
        style={s.input}
        secureTextEntry
        placeholder="New password"
        onChangeText={update}
      />
      <TextInput
        style={s.input}
        secureTextEntry
        placeholder="Repeat new password"
        onChangeText={confirm}
      />
      {error && (
        <Text style={s.error}>Check your password and connection.</Text>
      )}
      <Action
        title="Save password"
        disabled={
          busy ||
          !current ||
          password.trim().length < 12 ||
          password !== repeat ||
          current === password
        }
        onPress={async () => {
          wait(true);
          try {
            await api("account/password", session.token, { current, password });
            exit();
          } catch {
            show(true);
          } finally {
            wait(false);
          }
        }}
      />
      <Text style={s.link} onPress={exit}>
        Sign out
      </Text>
    </ScrollView>
  );
}
