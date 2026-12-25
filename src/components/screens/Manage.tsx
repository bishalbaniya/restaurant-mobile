import Catalog from "./Catalog";
import Layout from "./Layout";
import { useState, useEffect } from "react";
import {
  Text,
  TextInput,
  ScrollView,
  View,
  Switch,
  BackHandler,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Session } from "../../api/core/client";
import type { Settings, TeamData } from "../../types/api";
import { Team } from "./Team";
import { Action } from "../ui/Action";
import { s } from "../../theme/styles";
type Props = { session: Session; refresh: () => Promise<void> };
const labels = {
  name: "Restaurant name",
  legalName: "Legal name",
  pan: "PAN",
  vat: "VAT (optional)",
  phone: "Phone",
  email: "Email",
  address: "Address",
  tax: "Branch tax (%)",
};
const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export default function Manage({ session, refresh }: Props) {
  const [page, go] = useState(""),
    [message, show] = useState(""),
    [busy, wait] = useState(false);
  const client = useQueryClient();
  const q = useQuery({
    enabled: session.owner,
    queryKey: ["team", session.restaurantId, "", 0],
    queryFn: () => api<TeamData>("team", session.token),
  });
  const settings = useQuery({
    queryKey: ["settings", session.restaurantId, session.branchId],
    queryFn: () => api<Settings>("settings", session.token),
    enabled: page === "settings",
  });
  useEffect(() => {
    if (!page) return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      go("");
      return true;
    });
    return () => listener.remove();
  }, [page]);
  async function submit(path: string, body: object) {
    if (busy) return;
    wait(true);
    show("");
    try {
      await api(path, session.token, body);
      await client.invalidateQueries({ queryKey: ["settings"] });
      await refresh();
      go("");
      show(path === "settings" ? "Settings saved" : "Branch selected");
    } catch (e) {
      show(
        e instanceof Error && e.message === "409"
          ? "Settings changed. Go back and reopen."
          : "Check your entries and connection before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <>
      {!!message && (
        <Text style={s.text} accessibilityLiveRegion="polite">
          {message}
        </Text>
      )}
      {!!page && (
        <Text style={s.link} onPress={() => go("")}>
          Back to management
        </Text>
      )}
      {page === "catalog" ? (
        <Catalog session={session} />
      ) : page === "layout" ? (
        <Layout session={session} />
      ) : page === "team" ? (
        <Team session={session} />
      ) : page === "settings" ? (
        settings.data ? (
          <Fields
            initial={settings.data}
            busy={busy}
            save={(b) => submit("settings", b)}
          />
        ) : (
          <Text style={s.link} onPress={() => settings.refetch()}>
            {settings.isError ? "Retry loading settings" : "Loading…"}
          </Text>
        )
      ) : (
        <ScrollView contentContainerStyle={{ gap: 8 }}>
          <Text
            accessibilityRole="button"
            style={[s.link, { textAlign: "center" }]}
            onPress={() => go("catalog")}
          >
            Menu and availability
          </Text>
          <Text
            accessibilityRole="button"
            style={[s.link, { textAlign: "center" }]}
            onPress={() => go("layout")}
          >
            Floors and tables
          </Text>
          {session.owner && (
            <>
              <View style={[s.card, { gap: 4, marginBottom: 0 }]}>
                <Text style={s.title}>Working branch</Text>
                {q.isError && (
                  <Text style={s.link} onPress={() => q.refetch()}>
                    Retry
                  </Text>
                )}
                {q.data?.branches.map((b) => (
                  <Text
                    style={[
                      s.link,
                      {
                        textAlign: "center",
                        paddingVertical: 12,
                        borderRadius: 10,
                        backgroundColor:
                          session.branchId === b.id ? "#e1eee8" : "white",
                      },
                    ]}
                    key={b.id}
                    disabled={busy || session.branchId === b.id}
                    onPress={() => submit("account/branch", { branch: b.id })}
                  >
                    {b.name}
                    {session.branchId === b.id ? " · Current" : ""}
                  </Text>
                ))}
              </View>
              <Action
                title="Restaurant settings"
                onPress={() => {
                  show("");
                  go("settings");
                }}
              />
              <Text
                accessibilityRole="button"
                style={[s.link, { textAlign: "center" }]}
                onPress={() => {
                  show("");
                  go("team");
                }}
              >
                Employees and branches
              </Text>
            </>
          )}
        </ScrollView>
      )}
    </>
  );
}
function Fields({
  initial,
  save,
  busy,
}: {
  initial: Settings;
  save: (b: Settings) => void;
  busy: boolean;
}) {
  const [data, set] = useState(initial);
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 14, paddingBottom: 24 }}
    >
      <Text style={s.title}>Restaurant settings</Text>
      {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
        <View key={k}>
          <Text style={s.muted}>{labels[k]}</Text>
          <TextInput
            accessibilityLabel={labels[k]}
            style={s.input}
            value={data[k] ?? ""}
            autoCapitalize={k === "email" ? "none" : "words"}
            keyboardType={
              k === "tax"
                ? "decimal-pad"
                : k === "email"
                  ? "email-address"
                  : "default"
            }
            onChangeText={(v) => set({ ...data, [k]: v })}
          />
        </View>
      ))}
      <Text style={s.title}>Opening hours</Text>
      {!data.hours.length ? (
        <Action
          title="Set weekly hours"
          onPress={() =>
            set({
              ...data,
              hours: days.map((_, day) => ({
                day,
                open: "09:00",
                close: "18:00",
                closed: true,
              })),
            })
          }
        />
      ) : (
        days.map((label, day) => {
          const h = data.hours.find((v) => v.day === day);
          function change(p: Partial<Settings["hours"][number]>) {
            set({
              ...data,
              hours: [
                ...data.hours.filter((v) => v.day !== day),
                {
                  day,
                  open: "09:00",
                  close: "18:00",
                  closed: false,
                  ...h,
                  ...p,
                },
              ],
            });
          }
          return (
            <View key={day} style={s.card}>
              <View style={s.row}>
                <Text style={s.text}>{label}</Text>
                <Switch
                  accessibilityLabel={label + " open"}
                  value={!!h && !h.closed}
                  onValueChange={(v) => change({ closed: !v })}
                />
              </View>
              {h && !h.closed && (
                <View style={s.row}>
                  {(["open", "close"] as const).map((k) => (
                    <View key={k} style={{ flex: 1 }}>
                      <Text style={s.muted}>{k} · HH:MM</Text>
                      <TextInput
                        accessibilityLabel={label + " " + k}
                        style={s.input}
                        maxLength={5}
                        value={h[k]}
                        onChangeText={(v) => change({ [k]: v })}
                      />
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        })
      )}
      <Action
        title="Save settings"
        disabled={busy}
        onPress={() => save(data)}
      />
    </ScrollView>
  );
}
