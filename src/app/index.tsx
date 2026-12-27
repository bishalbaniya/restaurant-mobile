import { Accent } from "../theme/styles";
import { Notices } from "../components/ui/Notices";
import Setup from "../components/screens/Setup";
import { useState, useEffect } from "react";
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
    () =>
      storage.getItem("restaurantName") ||
      process.env.EXPO_PUBLIC_RESTAURANT_NAME ||
      "",
  );
  useEffect(() => {
    if (session) {
      storage.setItem("restaurantName", session.restaurant);
      remember(session.restaurant);
    }
  }, [session?.restaurant]);
  const accent =
    session?.color && session.color !== "#17634e" ? session.color : "#ab4526";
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
  async function exit() {
    if (session)
      void api("session", session.token, undefined, "DELETE").catch(() => {});
    await storage.deleteItemAsync("session");
    client.clear();
    set(null);
  }
  return (
    <Accent.Provider value={accent}>
      <SafeAreaView style={s.page}>
        {session &&
          session.role !== "admin" &&
          !session.temporary &&
          session.setup &&
          session.status === "ACTIVE" && (
            <Notices
              key={session.employee + "-" + session.branchId}
              session={session}
            />
          )}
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
            <Kitchen session={{ ...session, color: accent }} exit={exit} />
          ) : (
            <Service
              key={
                session.employee + "-" + session.branchId + "-" + session.role
              }
              session={session}
              refresh={refresh}
              exit={exit}
            />
          )
        ) : (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: "center",
              paddingVertical: 20,
            }}
          >
            <View style={s.auth}>
              <Text accessibilityRole="header" style={s.heading}>
                Sign in
              </Text>
              {[
                ["Restaurant name", restaurant, remember],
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
                    autoComplete={
                      label === "Username"
                        ? "username"
                        : label === "Password"
                          ? "current-password"
                          : "off"
                    }
                    secureTextEntry={label === "Password"}
                    value={String(value)}
                    onChangeText={update as (v: string) => void}
                  />
                </View>
              ))}
              {!!error && (
                <Text accessibilityRole="alert" style={s.error}>
                  {error}
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={
                  busy || !restaurant.trim() || !username.trim() || !password
                }
                onPress={login}
                style={({ pressed }) => [
                  s.button,
                  { backgroundColor: accent },
                  { opacity: busy || pressed ? 0.65 : 1 },
                ]}
              >
                <Text style={s.label}>{busy ? "Signing in…" : "Sign in"}</Text>
              </Pressable>
            </View>
          </ScrollView>
        )}
      </SafeAreaView>
    </Accent.Provider>
  );
}
