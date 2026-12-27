import BranchTools from "./BranchTools";
import { TableActions } from "./TableActions";
import { Manage } from "./Manage";
import { Team } from "./Team";
import { useState, useEffect } from "react";
import {
  Text,
  Pressable,
  FlatList,
  TextInput,
  ScrollView,
  View,
  BackHandler,
  useWindowDimensions,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import store from "expo-sqlite/kv-store";
import { randomUUID } from "expo-crypto";
import type { Session, Table, Round } from "../../types/api";
import { scope, type Basket } from "../../utils/service";
import { api } from "../../api/core/client";
import { s } from "../../theme/styles";
import { Action } from "../ui/Action";
import { WorkspaceHeader } from "../ui/WorkspaceHeader";
import { Checkout } from "./Checkout";
import { Composer } from "./Composer";
export default function Service({
  session,
  exit,
  refresh,
}: {
  session: Session;
  exit: () => void;
  refresh: () => Promise<void>;
}) {
  const client = useQueryClient();
  const key = scope(session, "draft");
  const [basket, setBasket] = useState<Basket | null>(null);
  const [drafts, setDrafts] = useState<Basket[]>(() => {
    const old = JSON.parse(store.getItemSync(key) || "[]");
    return (Array.isArray(old) ? old : [old]).filter((b) => b?.items.length);
  });
  const [filter, search] = useState("");
  const [area, chooseArea] = useState("");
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
            ...(session.owner ? ["Team", "Manage"] : ["Manage"]),
          ];
  const { width, fontScale } = useWindowDimensions();
  const wrapTabs = width < tabs.length * 86 * fontScale + 32;
  const [tab, go] = useState(tabs[0]);
  const [busy, wait] = useState(false),
    [message, show] = useState("");
  const [selected, choose] = useState("");

  const editing = !!basket;
  function save(b: Basket | null) {
    const id = b?.requestId ?? basket?.requestId;
    const next = drafts.filter((item) => item.requestId !== id);
    if (b?.items.length) next.unshift(b);
    store.setItemSync(key, JSON.stringify(next));
    setDrafts(next);
    setBasket(b);
  }
  function start(destination: string, table?: Table) {
    const existing = table && drafts.find((item) => item.table === table.id);
    if (existing) return setBasket(existing);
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
  }
  const tables = useQuery({
    queryKey: ["tables"],
    queryFn: () => api<Table[]>("tables", session.token),
    enabled: tab === "Tables" && !editing,
    refetchInterval: 30000,
  });
  const table = tables.data?.find((t) => t.id === selected);
  const areas = Array.from(new Set(tables.data?.map((t) => t.floor)));
  const orders = useQuery({
    queryKey: ["orders"],
    queryFn: () => api<Round[]>("orders", session.token),
    enabled: tab === "Orders" && !editing,
    refetchInterval: 15000,
  });
  useEffect(() => {
    if (editing) return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (tab === "Tables" && filter) {
        search("");
        return true;
      }
      if (tab === "Tables" && area) {
        chooseArea("");
        return true;
      }
      if (tab !== tabs[0]) {
        go(tabs[0]);
        return true;
      }
      return false;
    });
    return () => listener.remove();
  }, [tab, editing, filter, area]);
  async function act(path: string, body: object, target?: Table) {
    wait(true);
    show("");
    try {
      await api(path, session.token, body);
      if (target && table) {
        const next = drafts.map((d) =>
          d.table === table.id
            ? {
                ...d,
                table: target.id,
                session: table.session,
                destination: target.label + " · " + target.floor,
              }
            : d,
        );
        store.setItemSync(key, JSON.stringify(next));
        setDrafts(next);
      }
      choose("");
      await client.invalidateQueries({ queryKey: ["tables"] });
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
        back={() => setBasket(null)}
        done={() => {
          save(null);
          go("Orders");
          void client.invalidateQueries({ queryKey: ["orders"] });
        }}
      />
    );
  return (
    <>
      {table && (
        <TableActions
          t={table}
          tables={tables.data ?? []}
          drafts={drafts}
          busy={busy}
          error={message}
          close={() => {
            if (!busy) choose("");
          }}
          submit={(body, target) =>
            act("tables", { ...body, table: table.id }, target)
          }
        />
      )}
      <WorkspaceHeader session={session} exit={exit} />
      <Text
        accessibilityRole="header"
        style={[s.heading, { marginBottom: 12 }]}
      >
        {tab}
      </Text>
      {tab === "Tables" && drafts.length > 0 && (
        <View>
          <ScrollView
            horizontal
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: 8, paddingBottom: 10 }}
          >
            {drafts.map((item) => (
              <Pressable
                key={item.requestId}
                style={[s.card, { maxWidth: 230, marginBottom: 0 }]}
                onPress={() => setBasket(item)}
              >
                <Text style={s.title}>{item.destination}</Text>
                <Text numberOfLines={1} style={s.muted}>
                  {item.sent ? "Check submission" : "Resume"} ·{" "}
                  {item.names.join(", ")}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
      {!!message && (
        <Text style={s.error} onPress={() => show("")}>
          {message}
        </Text>
      )}
      {tab === "Manage" && !session.owner ? (
        <BranchTools session={session} refresh={refresh} />
      ) : tab === "Manage" && session.owner ? (
        <Manage session={session} refresh={refresh} />
      ) : tab === "Team" && session.owner ? (
        <Team session={session} exit={exit} />
      ) : tab === "Tables" ? (
        <>
          <View style={[s.row, { marginBottom: 12 }]}>
            {["Takeaway", "Delivery"].map((name) => (
              <View key={name} style={{ flex: 1 }}>
                <Action secondary title={name} onPress={() => start(name)} />
              </View>
            ))}
          </View>
          <FlatList
            ListHeaderComponent={
              <>
                <TextInput
                  style={[s.input, { marginBottom: 12 }]}
                  placeholder="Find a table, floor or room"
                  value={filter}
                  onChangeText={search}
                />
                {(areas.length > 1 || !!area) && (
                  <ScrollView
                    horizontal
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ gap: 6, paddingBottom: 12 }}
                  >
                    {["", ...areas].map((a) => (
                      <Pressable
                        key={a}
                        accessibilityRole="button"
                        accessibilityState={{ selected: a === area }}
                        onPress={() => chooseArea(a)}
                        style={[
                          s.navButton,
                          { paddingHorizontal: 12 },
                          area === a && {
                            backgroundColor: session.color + "18",
                          },
                        ]}
                      >
                        <Text
                          style={[
                            s.navLabel,
                            area === a && { color: session.color },
                          ]}
                        >
                          {a || "All areas"}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}
              </>
            }
            data={tables.data?.filter(
              (t) =>
                (!area || area === t.floor) &&
                (t.label + " " + t.floor)
                  .toLowerCase()
                  .includes(filter.trim().toLowerCase()),
            )}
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
                    : filter
                      ? "No matching tables."
                      : "No tables configured."}
              </Text>
            }
            renderItem={({ item: t }) => (
              <View
                style={[
                  s.card,
                  { flex: 1, padding: 10 },
                  t.session && {
                    backgroundColor: t.checkout ? "#edf2fd" : "#fff7e9",
                  },
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  disabled={
                    busy ||
                    t.checkout ||
                    (!t.session && t.bookings.some((b) => b.active)) ||
                    !["free", "occupied"].includes(t.status)
                  }
                  onPress={() => start(t.label + " · " + t.floor, t)}
                >
                  <Text style={s.title}>{t.label}</Text>
                  <Text style={s.muted}>
                    {t.floor} · {t.capacity} seats
                  </Text>
                  <Text style={s.link}>
                    {t.checkout
                      ? "At checkout"
                      : drafts.some((d) => d.table === t.id)
                        ? "Resume draft"
                        : t.session
                          ? "Add round"
                          : t.bookings.some((b) => b.active)
                            ? "Reserved"
                            : "Start order"}
                  </Text>
                </Pressable>
                {t.billable && !drafts.some((d) => d.table === t.id) && (
                  <Action
                    title="Request checkout"
                    disabled={busy}
                    onPress={() => act("checkout", { order: t.billable })}
                  />
                )}
                {t.bookings.length > 0 && (
                  <Text style={s.muted}>
                    {t.bookings[0].customer} ·{" "}
                    {new Date(t.bookings[0].starts).toLocaleString()}
                  </Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => {
                    show("");
                    choose(t.id);
                  }}
                >
                  <Text style={[s.link, { color: "#384e70" }]}>
                    {t.session ? "Table options" : "Reserve or seat"}
                  </Text>
                </Pressable>
              </View>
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
              {o.priority && <Text style={s.error}>● Priority</Text>}
              {!!o.notes && <Text style={s.text}>{o.notes}</Text>}
              {o.items.map((line) => (
                <View key={line.id}>
                  <Text style={s.text}>
                    {line.quantity} × {line.name} {line.notes}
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
      <View style={s.nav}>
        <View style={s.navItems}>
          {tabs.map((t) => (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: t === tab }}
              onPress={() => go(t)}
              style={({ pressed }) => [
                s.navButton,
                { flexBasis: 0 },
                wrapTabs && { flexBasis: tabs.length === 6 ? "30%" : "45%" },
                (pressed || t === tab) && {
                  backgroundColor: session.color + "18",
                },
              ]}
            >
              <Text style={[s.navLabel, t === tab && { color: session.color }]}>
                {t}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </>
  );
}
