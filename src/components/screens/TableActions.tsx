import { useState } from "react";
import { Modal, ScrollView, Text, TextInput, Alert, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Action } from "../ui/Action";
import { s } from "../../theme/styles";
import type { Table } from "../../types/api";
import type { Basket } from "../../utils/service";

export function TableActions({
  t,
  tables,
  drafts,
  close,
  submit,
  busy,
  error,
}: {
  t: Table;
  tables: Table[];
  drafts: Basket[];
  close: () => void;
  submit: (body: object, target?: Table) => void;
  busy: boolean;
  error: string;
}) {
  const now = new Date();
  const local = new Date(
    now.getTime() - now.getTimezoneOffset() * 60000,
  ).toISOString();
  const [name, setName] = useState(""),
    [date, setDate] = useState(local.slice(0, 10)),
    [time, setTime] = useState(local.slice(11, 16)),
    [count, setCount] = useState("2"),
    [minutes, setMinutes] = useState("90"),
    [moving, move] = useState(false);
  const draft = drafts.find((d) => d.table === t.id);
  const targets = tables.filter(
    (x) =>
      x.status === "free" &&
      !x.bookings.some((b) => b.active) &&
      !drafts.some((d) => d.table === x.id),
  );
  const start = new Date(date + "T" + time + ":00");
  const valid =
    !!name.trim() &&
    Number.isFinite(start.getTime()) &&
    Number.isInteger(+count) &&
    +count > 0 &&
    +count <= t.capacity &&
    Number.isInteger(+minutes) &&
    +minutes >= 15 &&
    +minutes <= 720;
  return (
    <Modal visible onRequestClose={close} animationType="slide">
      <SafeAreaView style={s.page}>
        <View style={s.row}>
          <Text style={[s.title, { flex: 1 }]}>
            {t.label} · {t.floor}
          </Text>
          <Text style={s.link} onPress={close}>
            Close
          </Text>
        </View>
        {error && <Text style={s.error}>{error}</Text>}
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 10, paddingBottom: 30 }}
        >
          {t.bookings.map((b) => (
            <View key={b.id} style={s.card}>
              <Text style={s.title}>
                {b.customer} · {b.guests} guests
              </Text>
              <Text style={s.text}>
                {new Date(b.starts).toLocaleString()} –{" "}
                {new Date(b.ends).toLocaleTimeString()}
              </Text>
              {b.active && !t.session && (
                <Action
                  title="Seat party"
                  disabled={busy}
                  onPress={() => submit({ action: "seat", booking: b.id })}
                />
              )}
              <Action
                secondary
                title="Cancel booking"
                disabled={busy}
                onPress={() =>
                  Alert.alert(
                    "Cancel booking for " + b.customer + "?",
                    undefined,
                    [
                      { text: "Keep" },
                      {
                        text: "Cancel booking",
                        onPress: () =>
                          submit({ action: "cancel", booking: b.id }),
                      },
                    ],
                  )
                }
              />
            </View>
          ))}
          {!t.session && !draft && !t.bookings.some((b) => b.active) && (
            <Action
              title="Seat now"
              disabled={busy}
              onPress={() => submit({ action: "seat" })}
            />
          )}
          {t.session && !t.checkout && !draft?.sent && (
            <>
              {!t.ordered && !draft && (
                <Action
                  secondary
                  title="Release table"
                  disabled={busy}
                  onPress={() =>
                    submit({ action: "release", session: t.session })
                  }
                />
              )}
              <Action
                secondary
                title={moving ? "Hide tables" : "Move party and orders"}
                onPress={() => move(!moving)}
              />
              {moving &&
                (!targets.length ? (
                  <Text style={s.muted}>No free tables</Text>
                ) : (
                  targets.map((x) => (
                    <Action
                      key={x.id}
                      title={
                        x.label +
                        " · " +
                        x.floor +
                        " · " +
                        x.capacity +
                        " seats"
                      }
                      disabled={busy}
                      onPress={() =>
                        Alert.alert(
                          "Move to " + x.label + "?",
                          "All orders will move with the party.",
                          [
                            { text: "Cancel" },
                            {
                              text: "Move",
                              onPress: () =>
                                submit(
                                  {
                                    action: "move",
                                    session: t.session,
                                    target: x.id,
                                  },
                                  x,
                                ),
                            },
                          ],
                        )
                      }
                    />
                  ))
                ))}
            </>
          )}
          <View style={s.card}>
            <Text style={s.title}>New reservation</Text>
            {(
              [
                ["Guest name", name, setName],
                ["Guests · up to " + t.capacity, count, setCount],
                ["Date · YYYY-MM-DD", date, setDate],
                ["Arrival · HH:MM", time, setTime],
                ["Minutes · 15–720", minutes, setMinutes],
              ] as const
            ).map(([label, value, set], i) => (
              <View key={label}>
                <Text style={s.muted}>{label}</Text>
                <TextInput
                  style={s.input}
                  value={value}
                  accessibilityLabel={label}
                  onChangeText={set}
                  keyboardType={i === 1 || i === 4 ? "number-pad" : "default"}
                  maxLength={100}
                />
              </View>
            ))}
            <Action
              title="Reserve table"
              disabled={!valid || busy}
              onPress={() =>
                submit({
                  action: "reserve",
                  customer: name,
                  guests: +count,
                  starts: start.toISOString(),
                  minutes: +minutes,
                })
              }
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
