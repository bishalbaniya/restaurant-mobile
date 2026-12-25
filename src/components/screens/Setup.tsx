import { useState } from "react";
import { ScrollView, Text, TextInput, Pressable, View } from "react-native";
import { api, type Session } from "../../api/core/client";
import type { paths } from "../../types/api/schema";
import { s } from "../../theme/styles";
type Business =
  paths["/api/v2/setup"]["post"]["requestBody"]["content"]["application/json"];
const fields = {
  name: "Restaurant name",
  legalName: "Legal business name",
  pan: "PAN",
  vat: "VAT number (optional)",
  branch: "Primary branch",
  address: "Address",
  phone: "Contact number",
  email: "Email",
};
export default function Setup({
  session,
  refresh,
  exit,
}: {
  session: Session;
  refresh: () => Promise<void>;
  exit: () => void;
}) {
  const [form, set] = useState<Business>({
    name: session.restaurant,
    legalName: "",
    pan: "",
    vat: "",
    branch: "",
    address: "",
    phone: "",
    email: "",
  });
  const [busy, wait] = useState(false),
    [error, show] = useState("");
  async function submit() {
    if (busy) return;
    if (
      Object.keys(fields).some(
        (key) => key !== "vat" && !form[key as keyof Business]?.trim(),
      )
    )
      return show("Complete all required fields.");
    wait(true);
    show("");
    try {
      await api("setup", session.token, form);
      await refresh();
    } catch (e) {
      if (e instanceof Error && ["409", "401"].includes(e.message))
        await refresh();
      show(
        e instanceof Error && e.message === "400"
          ? "Check your email and business details."
          : "Couldn’t confirm setup. Check your connection and sign in again before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingVertical: 20,
        gap: 16,
        width: "100%",
        maxWidth: 540,
        alignSelf: "center",
      }}
    >
      <Text style={s.heading}>Set up your restaurant</Text>
      <Text style={s.muted}>
        Your first branch will use the address and phone number below.
      </Text>
      {(Object.keys(fields) as (keyof Business)[]).map((key) => (
        <View key={key} style={{ gap: 6 }}>
          <Text style={s.text}>{fields[key]}</Text>
          <TextInput
            accessibilityLabel={fields[key]}
            style={s.input}
            value={form[key]}
            editable={!busy}
            autoCapitalize={key === "email" ? "none" : "words"}
            keyboardType={
              key === "email"
                ? "email-address"
                : key === "phone"
                  ? "phone-pad"
                  : "default"
            }
            onChangeText={(v) => set((prev) => ({ ...prev, [key]: v }))}
          />
        </View>
      ))}
      {!!error && (
        <Text style={s.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        style={s.button}
        onPress={submit}
      >
        <Text style={s.label}>
          {busy ? "Saving…" : "Save business details"}
        </Text>
      </Pressable>
      <Text style={s.link} onPress={exit}>
        Sign out
      </Text>
    </ScrollView>
  );
}
