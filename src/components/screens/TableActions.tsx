import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/core/client";
import type { Round } from "../../types/api";
import { tableState } from "../../utils/serviceGroups";
import { useState } from "react";
import DateTimePicker from "@react-native-community/datetimepicker";
import {
  Pressable,
  Keyboard,
  Modal,
  ScrollView,
  Text,
  TextInput,
  Alert,
  View,
} from "react-native";
import { KeyboardPage } from "../ui/KeyboardPage";
import { Action } from "../ui/Action";
import { s } from "../../theme/styles";
import type { Table } from "../../types/api";
import type { Basket } from "../../utils/service";

export function TableActions({
  t,
  token,
  add,
  checkout,
  tables,
  drafts,
  close,
  submit,
  busy,
  error,
}: {
  t: Table;
  token: string;
  add: () => void;
  checkout: () => void;
  tables: Table[];
  drafts: Basket[];
  close: () => void;
  submit: (body: object, target?: Table) => void;
  busy: boolean;
  error: string;
}) {
  const [past, setPast] = useState(false),
    [booking, reserve] = useState(false);
  const history = useQuery({
    queryKey: ["orders", "table", t.id],
    queryFn: () => api<Round[]>("orders?table=" + t.id, token),
    enabled: past || t.ordered,
    refetchInterval: 15000,
  });
  const rounds =
    history.data
      ?.filter((o) => (past ? o.status === "paid" : o.session === t.session))
      .sort((a, b) => Date.parse(b.placed) - Date.parse(a.placed)) ?? [];
  const [start, setStart] = useState(
    () => new Date(Math.floor(Date.now() / 60000) * 60000),
  );
  const [picker, pick] = useState<"date" | "time">();
  const [name, setName] = useState(""),
    [count, setCount] = useState("2"),
    [minutes, setMinutes] = useState("90"),
    [moving, move] = useState(false);
  const draft = drafts.find((d) => d.table === t.id);
  const targets = tables.filter(
    (x) =>
      x.status === "free" &&
      x.capacity >= (t.covers ?? 1) &&
      !x.bookings.some((b) => b.active) &&
      !drafts.some((d) => d.table === x.id),
  );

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
      <KeyboardPage>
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
          <Text style={s.title}>
            {tableState(t)} · {t.capacity} seats
          </Text>
          {["Available", "Seated"].includes(tableState(t)) && (
            <Action
              title={
                draft ? "Resume draft" : t.session ? "Add round" : "Start order"
              }
              onPress={add}
              disabled={busy}
            />
          )}
          {(t.bill || (t.billable && !draft)) && (
            <Action
              title={t.bill ? "Undo checkout" : "Request checkout"}
              onPress={checkout}
              disabled={busy}
            />
          )}
          <Action
            secondary
            title={past ? "Back to current visit" : "Previous orders"}
            onPress={() => setPast(!past)}
          />
          {(past || t.ordered) && (
            <View style={s.card}>
              <Text style={s.title}>
                {past ? "Previous orders" : "Current visit"}
              </Text>
              {history.isError ? (
                <Text style={s.error} onPress={() => history.refetch()}>
                  Can’t load history. Retry.
                </Text>
              ) : history.isPending ? (
                <Text style={s.muted}>Loading…</Text>
              ) : (
                !rounds.length && <Text style={s.muted}>No orders yet</Text>
              )}
              {rounds.map((o) => (
                <View key={o.id}>
                  <Text style={s.muted}>
                    {new Date(o.placed).toLocaleString()}
                  </Text>
                  {o.items.map((i) => (
                    <Text key={i.id} style={s.text}>
                      {i.quantity} × {i.name} · {i.status} {i.notes}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          )}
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
          {tableState(t) === "Available" && !draft && (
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
          <Action
            secondary
            title={booking ? "Hide reservation form" : "New reservation"}
            onPress={() => reserve(!booking)}
          />
          {booking && (
            <View style={s.card}>
              {(
                [
                  ["Guest name", name, setName],
                  ["Guests · up to " + t.capacity, count, setCount],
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
                    keyboardType={i > 0 ? "number-pad" : "default"}
                    maxLength={100}
                  />
                </View>
              ))}
              <View style={s.row}>
                {(["date", "time"] as const).map((mode) => (
                  <Pressable
                    key={mode}
                    accessibilityRole="button"
                    style={[
                      s.tool,
                      { flex: 1, flexDirection: "column", paddingVertical: 7 },
                    ]}
                    onPress={() => {
                      Keyboard.dismiss();
                      pick(mode);
                    }}
                  >
                    <Text style={s.muted}>
                      {mode === "date" ? "Date" : "Arrival"}
                    </Text>
                    <Text style={s.navLabel}>
                      {mode === "date"
                        ? start.toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })
                        : start.toLocaleTimeString(undefined, {
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {picker && (
                <DateTimePicker
                  value={start}
                  mode={picker}
                  onChange={(event, value) => {
                    pick(undefined);
                    if (event.type === "set" && value) setStart(value);
                  }}
                />
              )}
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
          )}
        </ScrollView>
      </KeyboardPage>
    </Modal>
  );
}
