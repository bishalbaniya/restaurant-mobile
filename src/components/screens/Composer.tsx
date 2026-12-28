import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  Alert,
  BackHandler,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import store from "expo-sqlite/kv-store";
import { s } from "../../theme/styles";
import { Action } from "../ui/Action";
import { api, type Session } from "../../api/core/client";
import type { Dish } from "../../types/api";
import { scope, payload, type Basket } from "../../utils/service";
function Note({
  value = "",
  label,
  change,
  limit = 300,
}: {
  value?: string;
  label: string;
  change: (v: string) => void;
  limit?: number;
}) {
  const [open, toggle] = useState(false);
  return (
    <View style={{ flexShrink: 1, minWidth: 0 }}>
      <Text
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={[s.link, { paddingVertical: 11, fontSize: 14 }]}
        onPress={() => toggle(!open)}
      >
        {open ? "Done" : value ? "✎ " + value : "✎ " + label}
      </Text>
      {open && (
        <TextInput
          autoFocus
          multiline
          maxLength={limit}
          style={s.input}
          placeholder={label}
          value={value}
          onChangeText={change}
        />
      )}
    </View>
  );
}
function Quantity({ n, set }: { n: number; set: (n: number) => void }) {
  return (
    <View style={[s.row, { gap: 0 }]}>
      {[-1, 1].map((delta) => (
        <View key={delta} style={[s.row, { gap: 0 }]}>
          {delta === 1 && <Text style={s.text}>{n}</Text>}
          <Text
            style={[
              s.link,
              {
                width: 40,
                paddingVertical: 10,
                textAlign: "center",
                fontSize: 19,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              delta === 1 ? "Increase quantity" : "Decrease quantity"
            }
            disabled={n + delta < 1 || n + delta > 99}
            onPress={() => set(n + delta)}
          >
            {delta === 1 ? "+" : "−"}
          </Text>
        </View>
      ))}
    </View>
  );
}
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
    [quantities, quantify] = useState<Record<string, number>>({}),
    [comments, comment] = useState<Record<string, string>>({});
  const quantity = (d: Dish) => (
    <Quantity
      n={quantities[d.id] ?? 1}
      set={(n) => quantify({ ...quantities, [d.id]: n })}
    />
  );
  const dishNote = (d: Dish) => (
    <Note
      label="Dish note"
      value={comments[d.id]}
      change={(text) => comment({ ...comments, [d.id]: text })}
    />
  );
  const [offset, page] = useState(0);
  function closeDish() {
    pick(undefined);
    select([]);
  }
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (busy) return true;
      if (dish) {
        closeDish();
        return true;
      }
      if (search || offset) {
        setSearch("");
        page(0);
        return true;
      }
      back();
      return true;
    });
    return () => sub.remove();
  }, [busy, dish, search, offset, back]);
  const key = scope(session, "menu");
  const q = useQuery<Dish[]>({
    queryKey: ["menu", search, offset],
    queryFn: async () => {
      const rows = await api<Dish[]>(
        "menu?search=" + encodeURIComponent(search) + "&offset=" + offset,
        session.token,
      );
      if (!search && !offset) store.setItemSync(key, JSON.stringify(rows));
      return rows;
    },
    initialData: () =>
      search || offset
        ? undefined
        : (JSON.parse(store.getItemSync(key) || "null") ?? undefined),
  });
  function add(d: Dish) {
    save({
      ...draft,
      names: [
        ...draft.names,
        [
          d.name,
          ...d.groups.flatMap((g) =>
            g.options.filter((o) => options.includes(o.id)).map((o) => o.name),
          ),
        ].join(" · "),
      ],
      items: [
        ...draft.items,
        {
          dish: d.id,
          price: d.price,
          quantity: quantities[d.id] ?? 1,
          options,
          notes: comments[d.id] ?? "",
        },
      ],
    });
    quantify({ ...quantities, [d.id]: 1 });
    comment({ ...comments, [d.id]: "" });
    closeDish();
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
    if (busy) return;
    wait(true);
    save({ ...draft, sent: true });
    show("");
    try {
      await api("orders", session.token, payload(draft));
      done();
    } catch (e) {
      if (e instanceof Error && ["400", "409"].includes(e.message)) {
        save({ ...draft, sent: false });
        show("Can’t send this round. Check the details.");
      } else show("Order unconfirmed. Retry this round.");
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <View style={s.row}>
        <Text style={s.link} disabled={busy} onPress={dish ? closeDish : back}>
          Back
        </Text>
        <Text numberOfLines={2} style={[s.title, { flex: 1 }]}>
          {draft.destination}
        </Text>
        {!draft.sent && (
          <Text
            style={s.link}
            onPress={() =>
              Alert.alert(
                "Discard this draft?",
                undefined,
                [
                  { text: "Keep" },
                  {
                    text: "Discard",
                    style: "destructive",
                    onPress: () => {
                      save(null);
                      back();
                    },
                  },
                ],
                { cancelable: true },
              )
            }
          >
            Discard
          </Text>
        )}
      </View>
      <ScrollView keyboardShouldPersistTaps="handled">
        {(draft.sent || draft.items.length > 0) && (
          <Text style={s.title}>
            {draft.sent ? "Awaiting confirmation" : "Current round"}
          </Text>
        )}
        {draft.kind !== "dine_in" && !draft.sent && (
          <View style={{ gap: 6, marginVertical: 10 }}>
            <Text style={s.muted}>Customer name</Text>
            <TextInput
              style={s.input}
              maxLength={80}
              placeholder="Name for this order"
              value={draft.customer ?? ""}
              onChangeText={(customer) => save({ ...draft, customer })}
            />
          </View>
        )}
        {draft.items.map((v, i) => (
          <View key={i}>
            <View style={s.row}>
              <Text style={[s.text, { flex: 1 }]}>
                {draft.names[i]} · {v.price} {draft.sent ? v.notes : ""}
              </Text>
              {!draft.sent && (
                <Text
                  accessibilityRole="button"
                  accessibilityLabel={"Decrease " + draft.names[i]}
                  style={[
                    s.link,
                    { width: 44, textAlign: "center", color: session.color },
                  ]}
                  onPress={() => adjust(i, -1)}
                >
                  {" "}
                  −{" "}
                </Text>
              )}
              <Text style={s.text}>{v.quantity}</Text>
              {!draft.sent && (
                <Text
                  accessibilityRole="button"
                  accessibilityLabel={"Increase " + draft.names[i]}
                  style={[
                    s.link,
                    { width: 44, textAlign: "center", color: session.color },
                  ]}
                  disabled={v.quantity >= 99}
                  onPress={() => adjust(i, 1)}
                >
                  {" "}
                  +{" "}
                </Text>
              )}
            </View>
            {!draft.sent && (
              <Note
                label="Dish note"
                value={v.notes}
                change={(notes) =>
                  save({
                    ...draft,
                    items: draft.items.map((x, j) =>
                      j === i ? { ...x, notes } : x,
                    ),
                  })
                }
              />
            )}
          </View>
        ))}
        {!draft.sent && (
          <>
            <View style={s.row}>
              <Note
                label="Order note"
                limit={400}
                value={draft.notes}
                change={(notes) => save({ ...draft, notes })}
              />
              <Text
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !!draft.priority }}
                style={[
                  s.link,
                  { color: draft.priority ? "#b22538" : "#586174" },
                ]}
                onPress={() => save({ ...draft, priority: !draft.priority })}
              >
                {draft.priority ? "● Priority" : "○ Priority"}
              </Text>
            </View>
          </>
        )}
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
              {dishNote(dish)}
              {quantity(dish)}
              <Action title="Add to round" onPress={() => add(dish)} />
              <Text style={s.link} onPress={closeDish}>
                Cancel
              </Text>
            </View>
          ) : (
            <>
              <TextInput
                style={[s.input, { paddingVertical: 9, marginBottom: 4 }]}
                placeholder="Search dishes or categories"
                onChangeText={(v) => {
                  page(0);
                  setSearch(v);
                }}
                value={search}
              />
              {q.isError && (
                <Text style={s.error}>
                  Offline. Cached dishes may have changed.
                </Text>
              )}
              {q.data?.map((d) => (
                <View
                  style={{
                    paddingVertical: 5,
                    borderBottomWidth: 1,
                    borderColor: "#dde1e8",
                  }}
                  key={d.id}
                >
                  <View style={s.row}>
                    <Text style={[s.title, { flex: 1, fontSize: 16 }]}>
                      {d.name}
                    </Text>
                    <Text style={s.muted}>{d.price}</Text>
                  </View>
                  <View style={[s.row, { flexWrap: "wrap", gap: 4 }]}>
                    {dishNote(d)}
                    {quantity(d)}
                    <Action
                      title={d.groups.length ? "Options" : "Add"}
                      onPress={() => (d.groups.length ? pick(d) : add(d))}
                    />
                  </View>
                </View>
              ))}
              <View style={s.row}>
                {offset > 0 && (
                  <Text style={s.link} onPress={() => page(offset - 40)}>
                    Previous
                  </Text>
                )}
                {q.data?.length === 40 && (
                  <Text style={s.link} onPress={() => page(offset + 40)}>
                    Next
                  </Text>
                )}
              </View>
              {q.data?.length === 0 && (
                <Text style={s.muted}>No dishes available</Text>
              )}
            </>
          ))}
      </ScrollView>
      {!!error && <Text style={s.error}>{error}</Text>}
      <Action
        disabled={
          busy ||
          !!dish ||
          !draft.items.length ||
          (!draft.sent && draft.kind !== "dine_in" && !draft.customer?.trim())
        }
        title={draft.sent ? "Retry this round" : "Send to kitchen"}
        onPress={send}
      />
    </>
  );
}
