import { PasswordInput } from "../components/ui/PasswordInput";
import { Accent } from "../theme/styles";
import { Notices } from "../components/ui/Notices";
import Setup from "../components/screens/Setup";
import { useState, useEffect, useRef } from "react";
import { ScrollView, Text, View, Pressable, Switch } from "react-native";
import { KeyboardPage } from "../components/ui/KeyboardPage";
import * as storage from "expo-secure-store";
import { useQueryClient } from "@tanstack/react-query";
import { api, Session } from "../api/core/client";
import { s } from "../theme/styles";
import Kitchen from "../components/screens/Kitchen";
import { useLive } from "../hooks/useLive";
import Service from "../components/screens/Service";
import { Password } from "../components/screens/Password";

function savedSession(): Session | null {
  try {
    const value = JSON.parse(storage.getItem("session") || "null");
    return typeof value?.refresh === "string" && Number.isFinite(value.expires)
      ? value
      : null;
  } catch {
    return null;
  }
}

export default function Home() {
  const client = useQueryClient();
  const [session, set] = useState(savedSession);
  const currentSession = useRef(session);
  const [restoring, setRestoring] = useState(
    () => !!session && session.expires <= Date.now(),
  );
  const [keepSignedIn, setKeepSignedIn] = useState(true);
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
  useEffect(() => {
    if (session)
      void client.invalidateQueries({
        type: "active",
        predicate: (query) => query.state.error?.message === "401",
      });
  }, [session?.token, client]);
  const accent =
    session?.color && session.color !== "#17634e" ? session.color : "#ab4526";
  const [username, user] = useState("");
  const [password, pass] = useState("");
  const [error, show] = useState("");
  const [busy, wait] = useState(false);
  const { refresh, retrying } = useLive(
    session,
    (next) => {
      if (currentSession.current !== session) {
        void api("session", next.token, undefined, "DELETE").catch(() => {});
        return;
      }
      if (next.branchId !== session?.branchId || next.role !== session?.role)
        client.clear();
      if (keepSignedIn) storage.setItem("session", JSON.stringify(next));
      currentSession.current = next;
      set(next);
      setRestoring(false);
    },
    () => {
      if (currentSession.current === session) void exit("Sign in again.");
    },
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

      if (keepSignedIn) storage.setItem("session", JSON.stringify(result));
      else await storage.deleteItemAsync("session");
      pass("");
      user("");
      currentSession.current = result;
      set(result);
    } catch (e) {
      show(
        e instanceof Error && e.message === "401"
          ? "Incorrect sign-in details."
          : "Can’t sign in.",
      );
    } finally {
      wait(false);
    }
  }
  async function exit(message = "") {
    const previous = currentSession.current;
    if (!previous) return;
    currentSession.current = null;
    wait(true);
    setRestoring(false);
    set(null);
    client.clear();
    show(message);
    void api("session", previous.token, undefined, "DELETE").catch(() => {});
    try {
      await storage.deleteItemAsync("session");
    } catch {
      show("Can’t clear the saved sign-in.");
    } finally {
      wait(false);
    }
  }
  return (
    <Accent.Provider value={accent}>
      <KeyboardPage>
        {session &&
          !restoring &&
          session.role !== "admin" &&
          !session.temporary &&
          session.setup &&
          session.status === "ACTIVE" && (
            <Notices
              key={session.employee + "-" + session.branchId}
              session={session}
            />
          )}
        {session && restoring ? (
          <View style={[s.auth, { marginTop: 24 }]}>
            <Text style={s.heading}>
              {retrying ? "Can’t reconnect" : "Signing you in…"}
            </Text>
            {retrying && (
              <Pressable accessibilityRole="button" onPress={refresh}>
                <Text style={s.link}>Try again</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" onPress={() => void exit()}>
              <Text style={s.link}>Sign out</Text>
            </Pressable>
          </View>
        ) : session ? (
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
            <Kitchen
              session={{ ...session, color: accent }}
              exit={() => exit()}
              refresh={refresh}
            />
          ) : (
            <Service
              key={
                session.employee + "-" + session.branchId + "-" + session.role
              }
              session={session}
              refresh={refresh}
              exit={() => exit()}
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
                  <PasswordInput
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
              <View style={s.row}>
                <Text style={s.text}>Remember me</Text>
                <Switch
                  accessibilityLabel="Remember me"
                  value={keepSignedIn}
                  onValueChange={setKeepSignedIn}
                  disabled={busy}
                />
              </View>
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
      </KeyboardPage>
    </Accent.Provider>
  );
}
