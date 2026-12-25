import { Notices } from "../components/ui/Notices";
import Setup from "../components/screens/Setup";
import { useState } from "react";
import { ScrollView, Text, TextInput, View, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as storage from "expo-secure-store";
import { useQueryClient } from "@tanstack/react-query";
import { api, Session } from "../api/core/client";
import { s } from "../theme/styles";
import Kitchen from "../components/screens/Kitchen";
import { useLive } from "../hooks/useLive";
import Service from "../components/screens/Service";
import { Password } from "../components/screens/Password";
export default function Home() {
  const client = useQueryClient();
  const [session, set] = useState<Session | null>(() =>
    JSON.parse(storage.getItem("session") || "null"),
  );
  const [restaurant, remember] = useState(
    () => storage.getItem("restaurant") || "",
  );
  const [username, user] = useState("");
  const [password, pass] = useState("");
  const [error, show] = useState("");
  const [busy, wait] = useState(false);
  const refresh = useLive(
    session,
    (next) => {
      if (next.branchId !== session?.branchId || next.role !== session?.role)
        client.clear();
      storage.setItem("session", JSON.stringify(next));
      set(next);
    },
    () => void exit(),
  );
  async function login() {
    wait(true);
    show("");
    try {
      const result = await api<Session>("session", undefined, {
        restaurant,
        username,
        password,
      });
      storage.setItem("restaurant", restaurant);
      storage.setItem("session", JSON.stringify(result));
      pass("");
      user("");
      set(result);
    } catch (e) {
      show(
        e instanceof Error && e.message === "401"
          ? "Check your account details."
          : "Couldn’t sign in. Check your connection and try again.",
      );
    } finally {
      wait(false);
    }
  }
  async function exit(change = false) {
    if (session)
      void api("session", session.token, undefined, "DELETE").catch(() => {});
    await storage.deleteItemAsync("session");
    if (change) {
      await storage.deleteItemAsync("restaurant");
      remember("");
    }
    client.clear();
    set(null);
  }
  return (
    <SafeAreaView style={s.page}>
      {session &&
        session.role !== "admin" &&
        !session.temporary &&
        session.setup &&
        session.status === "ACTIVE" && <Notices session={session} />}
      {session ? (
        session.temporary ? (
          <Password session={session} exit={() => exit()} />
        ) : !session.setup && session.role === "admin" ? (
          <Setup session={session} refresh={refresh} exit={() => exit()} />
        ) : session.status !== "ACTIVE" || !session.setup ? (
          <View>
            <Text style={s.heading}>Waiting for activation</Text>
            <Text style={s.link} onPress={refresh}>
              Check status
            </Text>
            <Text style={s.link} onPress={() => exit()}>
              Sign out
            </Text>
          </View>
        ) : session.role === "kitchen" ? (
          <Kitchen session={session} exit={exit} />
        ) : (
          <Service
            refresh={refresh}
            key={session.employee + "-" + session.branchId + "-" + session.role}
            session={session}
            exit={exit}
          />
        )
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 420,
              alignSelf: "center",
              gap: 12,
            }}
          >
            <Text style={s.link}>BARESTO</Text>
            <Text style={s.heading}>Start your shift</Text>
            {[
              ["Restaurant identifier", restaurant, remember],
              ["Username", username, user],
              ["Password", password, pass],
            ].map(([label, value, update]) => (
              <View key={String(label)} style={{ gap: 6 }}>
                <Text style={s.muted}>{String(label)}</Text>
                <TextInput
                  accessibilityLabel={String(label)}
                  style={s.input}
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry={label === "Password"}
                  value={String(value)}
                  onChangeText={update as (v: string) => void}
                />
              </View>
            ))}
            {error && <Text style={s.error}>{error}</Text>}
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={login}
              style={s.button}
            >
              <Text style={s.label}>{busy ? "Signing in…" : "Sign in"}</Text>
            </Pressable>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
