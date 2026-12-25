import { useState } from "react";
import { View, Text, TextInput, ScrollView, Alert } from "react-native";
import { useQuery } from "@tanstack/react-query";
import store from "expo-sqlite/kv-store";
import { s } from "../../theme/styles";
import { Action } from "../ui/Action";
import { api, type Session } from "../../api/core/client";
import type { Dish } from "../../types/api";
import { scope, payload, type Basket } from "../../utils/service";
export function Composer({
  session,
  draft,
  save,
  back,
  done,
}: {
  session: Session;
  draft: Basket;
  save: (d: Basket | null) => void;
  back: () => void;
  done: () => void;
}) {
  const [search, setSearch] = useState(""),
    [error, show] = useState(""),
    [busy, wait] = useState(false);
  const [dish, pick] = useState<Dish>(),
    [options, select] = useState<string[]>([]),
    [notes, note] = useState("");
  const key = scope(session, "menu");
  const q = useQuery<Dish[]>({
    queryKey: ["menu", search],
    queryFn: async () => {
      const rows = await api<Dish[]>(
        "menu?search=" + encodeURIComponent(search),
        session.token,
      );
      if (!search) store.setItemSync(key, JSON.stringify(rows));
      return rows;
    },
    initialData: () =>
      search
        ? undefined
        : (JSON.parse(store.getItemSync(key) || "null") ?? undefined),
  });
  function add(d: Dish) {
    save({
      ...draft,
      names: [...draft.names, d.name],
      items: [
        ...draft.items,
        { dish: d.id, price: d.price, quantity: 1, options, notes },
      ],
    });
    pick(undefined);
    select([]);
    note("");
  }
  function adjust(i: number, delta: number) {
    const items = draft.items.map((v, n) =>
      n === i ? { ...v, quantity: v.quantity + delta } : v,
    );
    save({
      ...draft,
      items: items.filter((v) => v.quantity > 0),
      names: draft.names.filter((_, n) => items[n].quantity > 0),
    });
  }
  async function send() {
    wait(true);
    save({ ...draft, sent: true });
    show("");
    try {
      await api("orders", session.token, payload(draft));
      done();
    } catch (e) {
      if (e instanceof Error && ["400", "409"].includes(e.message)) {
        save({ ...draft, sent: false });
        show("Check availability, price and table status.");
      } else
        show("Submission uncertain. Retry this exact round when connected.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <View style={s.row}>
        <Text style={s.link} onPress={back}>
          Back
        </Text>
        <Text style={s.title}>{draft.destination}</Text>
        {!draft.sent && (
          <Text
            style={s.link}
            onPress={() =>
              Alert.alert("Discard this draft?", undefined, [
                { text: "Keep" },
                {
                  text: "Discard",
                  style: "destructive",
                  onPress: () => {
                    save(null);
                    back();
                  },
                },
              ])
            }
          >
            Discard
          </Text>
        )}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Text style={s.title}>
          {draft.sent ? "Awaiting confirmation" : "Current round"}
        </Text>
        {draft.items.map((v, i) => (
          <View key={i} style={s.row}>
            <Text style={[s.text, { flex: 1 }]}>
              {draft.names[i]} · {v.price} {v.notes}
            </Text>
            {!draft.sent && (
              <Text style={s.link} onPress={() => adjust(i, -1)}>
                {" "}
                −{" "}
              </Text>
            )}
            <Text style={s.text}>{v.quantity}</Text>
            {!draft.sent && (
              <Text
                style={s.link}
                disabled={v.quantity >= 99}
                onPress={() => adjust(i, 1)}
              >
                {" "}
                +{" "}
              </Text>
            )}
          </View>
        ))}
        {!draft.sent &&
          (dish ? (
            <View style={s.card}>
              <Text style={s.title}>{dish.name}</Text>
              {dish.groups.map((g, i) => (
                <View key={i}>
                  <Text style={s.muted}>
                    {g.name} · {g.min}–{g.max}
                  </Text>
                  {g.options.map((o) => (
                    <Text
                      key={o.id}
                      style={s.link}
                      onPress={() =>
                        select(
                          options.includes(o.id)
                            ? options.filter((id) => id !== o.id)
                            : [...options, o.id],
                        )
                      }
                    >
                      {options.includes(o.id) ? "✓ " : "+ "}
                      {o.name} · {o.price}
                    </Text>
                  ))}
                </View>
              ))}
              <TextInput
                style={s.input}
                placeholder="Kitchen notes"
                onChangeText={note}
              />
              <Action title="Add to round" onPress={() => add(dish)} />
              <Text
                style={s.link}
                onPress={() => {
                  pick(undefined);
                  select([]);
                  note("");
                }}
              >
                Cancel
              </Text>
            </View>
          ) : (
            <>
              <TextInput
                style={s.input}
                placeholder="Search dishes or categories"
                onChangeText={setSearch}
                value={search}
              />
              {q.isError && (
                <Text style={s.error}>
                  Offline. Cached dishes may have changed.
                </Text>
              )}
              {q.data?.map((d) => (
                <View style={s.row} key={d.id}>
                  <Text style={[s.link, { flex: 1 }]} onPress={() => pick(d)}>
                    {d.name} · {d.price}
                  </Text>
                  <Text
                    style={s.link}
                    onPress={() => (d.groups.length ? pick(d) : add(d))}
                  >
                    + Add
                  </Text>
                </View>
              ))}
              {q.data?.length === 0 && (
                <Text style={s.muted}>No dishes available</Text>
              )}
            </>
          ))}
      </ScrollView>
      {error && <Text style={s.error}>{error}</Text>}
      <Action
        disabled={busy || !!dish || !draft.items.length}
        title={draft.sent ? "Retry this round" : "Send to kitchen"}
        onPress={send}
      />
    </>
  );
}
