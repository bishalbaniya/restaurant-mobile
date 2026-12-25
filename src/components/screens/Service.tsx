import Manage from "./Manage";
import { useState, useEffect } from "react";
import { Text, Pressable, FlatList, View, BackHandler } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import store from "expo-sqlite/kv-store";
import { randomUUID } from "expo-crypto";
import type { Session, Table, Round } from "../../types/api";
import { scope, type Basket } from "../../utils/service";
import { api } from "../../api/core/client";
import { s } from "../../theme/styles";
import { Action } from "../ui/Action";
import { Checkout } from "./Checkout";
import { Composer } from "./Composer";
export default function Service({
  refresh,
  session,
  exit,
}: {
  session: Session;
  refresh: () => Promise<void>;
  exit: (change?: boolean) => void;
}) {
  const client = useQueryClient();
  const key = scope(session, "draft");
  const [basket, setBasket] = useState<Basket | null>(() =>
    JSON.parse(store.getItemSync(key) || "null"),
  );
  const tabs =
    session.role === "cashier"
      ? ["Checkout", "Receipts", "Orders"]
      : session.role === "waiter"
        ? ["Tables", "Orders"]
        : [
            "Tables",
            "Orders",
            "Checkout",
            "Receipts",
            ...(["admin", "manager"].includes(session.role) ? ["Manage"] : []),
          ];
  const [tab, go] = useState(tabs[0]);
  const [busy, wait] = useState(false),
    [message, show] = useState("");
  const [editing, edit] = useState(!!basket);
  function save(b: Basket | null) {
    if (b) store.setItemSync(key, JSON.stringify(b));
    else store.removeItemSync(key);
    setBasket(b);
  }
  function start(destination: string, table?: Table) {
    if (basket) {
      edit(true);
      return;
    }
    save({
      requestId: randomUUID(),
      destination,
      kind: table
        ? "dine_in"
        : destination === "Delivery"
          ? "delivery"
          : "takeaway",
      table: table?.id,
      session: table?.session,
      items: [],
      names: [],
    });
    edit(true);
  }
  const tables = useQuery({
    queryKey: ["tables"],
    queryFn: () => api<Table[]>("tables", session.token),
    enabled: tab === "Tables" && !editing,
    refetchInterval: 30000,
  });
  const orders = useQuery({
    queryKey: ["orders"],
    queryFn: () => api<Round[]>("orders", session.token),
    enabled: tab === "Orders" && !editing,
    refetchInterval: 15000,
  });
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (editing) {
        edit(false);
        return true;
      }
      if (tab !== tabs[0]) {
        go(tabs[0]);
        return true;
      }
      return false;
    });
    return () => listener.remove();
  }, [tab, editing]);
  async function act(path: string, body: object) {
    wait(true);
    show("");
    try {
      await api(path, session.token, body);
      await client.invalidateQueries({ queryKey: ["orders"] });
    } catch {
      show("Couldn’t update. Refresh before retrying.");
    } finally {
      wait(false);
    }
  }
  if (editing && basket)
    return (
      <Composer
        session={session}
        draft={basket}
        save={save}
        back={() => edit(false)}
        done={() => {
          save(null);
          edit(false);
          go("Orders");
          void client.invalidateQueries({ queryKey: ["orders"] });
        }}
      />
    );
  return (
    <>
      <View style={s.row}>
        <Text numberOfLines={1} style={[s.muted, { flex: 1 }]}>
          {session.branch} · {session.restaurant}
        </Text>
        <Text style={s.link} onPress={() => exit(true)}>
          Switch restaurant
        </Text>
      </View>
      <View style={[s.row, { marginBottom: 12 }]}>
        <Text style={s.heading}>{tab}</Text>
        <Text style={s.link} onPress={() => exit()}>
          Sign out
        </Text>
      </View>
      {basket && (
        <Text style={s.link} onPress={() => edit(true)}>
          Resume {basket.destination} · {basket.items.length} draft lines
        </Text>
      )}
      {message && (
        <Text style={s.error} onPress={() => show("")}>
          {message}
        </Text>
      )}
      {tab === "Manage" && ["manager", "admin"].includes(session.role) ? (
        <Manage session={session} refresh={refresh} />
      ) : tab === "Tables" ? (
        <>
          {!basket && (
            <View style={[s.row, { marginBottom: 12 }]}>
              {["Takeaway", "Delivery"].map((name) => (
                <View key={name} style={{ flex: 1 }}>
                  <Action title={name} onPress={() => start(name)} />
                </View>
              ))}
            </View>
          )}
          <FlatList
            data={tables.data}
            numColumns={2}
            columnWrapperStyle={{ gap: 10 }}
            keyExtractor={(i) => i.id}
            refreshing={tables.isFetching}
            onRefresh={() => tables.refetch()}
            ListEmptyComponent={
              <Text style={s.muted}>
                {tables.isError
                  ? "Tables unavailable. Pull to refresh."
                  : tables.isPending
                    ? "Loading tables…"
                    : "No tables configured."}
              </Text>
            }
            renderItem={({ item: t }) => (
              <Pressable
                disabled={
                  !!basket ||
                  t.checkout ||
                  !["free", "occupied"].includes(t.status)
                }
                onPress={() => start(t.label, t)}
                style={[s.card, { flex: 1 }]}
              >
                <Text style={s.muted}>
                  {t.floor} · {t.capacity} seats
                </Text>
                <Text style={s.title}>{t.label}</Text>
                <Text style={s.text}>{t.checkout ? "Checkout" : t.status}</Text>
              </Pressable>
            )}
          />
        </>
      ) : tab === "Orders" ? (
        <FlatList
          data={orders.data}
          refreshing={orders.isFetching}
          onRefresh={() => orders.refetch()}
          keyExtractor={(o) => o.id}
          ListEmptyComponent={
            <Text style={s.muted}>
              {orders.isError
                ? "Orders unavailable"
                : orders.isPending
                  ? "Loading…"
                  : "No active orders"}
            </Text>
          }
          renderItem={({ item: o }) => (
            <View style={s.card}>
              <Text style={s.title}>
                {o.destination} · #{o.id}
              </Text>
              {o.items.map((line) => (
                <View key={line.id}>
                  <Text style={s.text}>
                    {line.quantity} × {line.name}
                  </Text>
                  {line.status === "ready" ? (
                    <Action
                      disabled={busy}
                      title="Mark served"
                      onPress={() => act("items/" + line.id + "/serve", {})}
                    />
                  ) : (
                    <Text style={s.muted}>{line.status}</Text>
                  )}
                </View>
              ))}
              {o.status === "served" && (
                <Action
                  disabled={busy}
                  title="Request checkout"
                  onPress={() => act("checkout", { order: o.id })}
                />
              )}
              {o.status === "bill_requested" && (
                <Text style={s.muted}>At checkout</Text>
              )}
            </View>
          )}
        />
      ) : (
        <Checkout key={tab} session={session} history={tab === "Receipts"} />
      )}
      <View style={s.row}>
        {tabs.map((t) => (
          <Text
            key={t}
            onPress={() => go(t)}
            style={[s.link, { fontSize: 14, opacity: t === tab ? 1 : 0.65 }]}
          >
            {t}
          </Text>
        ))}
      </View>
    </>
  );
}
