import Layout from "./Layout";
import {
  floorPlans,
  groups,
  tableState,
  time,
} from "../../utils/serviceGroups";
import { navigation } from "../../utils/navigation";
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
  Keyboard,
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
import Feather from "@expo/vector-icons/Feather";
import Kitchen from "./Kitchen";

const icons: Record<string, keyof typeof Feather.glyphMap> = {
  Tables: "grid",
  Orders: "clipboard",
  Kitchen: "coffee",
  Checkout: "credit-card",
  Receipts: "file-text",
  Manage: "settings",
  Team: "users",
};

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
  const { width } = useWindowDimensions();
  const [dockWidth, measureDock] = useState(width - 8);
  const [editingLayout, editLayout] = useState(false);
  const [filters, showFilters] = useState(false);
  const [expanded, expand] = useState<string[]>([]);
  const [filter, search] = useState("");
  const [state, setState] = useState("");
  const [area, chooseArea] = useState("");
  const { tabs, tools } = navigation(session);
  const [typing, setTyping] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const open = Keyboard.addListener("keyboardDidShow", () => setTyping(true));
    const close = Keyboard.addListener("keyboardDidHide", () =>
      setTyping(false),
    );
    return () => {
      open.remove();
      close.remove();
    };
  }, []);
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
  function start(destination: string, table?: Pick<Table, "id" | "session">) {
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
      if (editingLayout) {
        editLayout(false);
        return true;
      }
      if (tab === "Tables" && filter) {
        search("");
        return true;
      }
      if (tab === "Tables" && area) {
        chooseArea("");
        return true;
      }
      if (tab === "Tables" && state) {
        setState("");
        return true;
      }
      if (tab !== tabs[0]) {
        go(tabs[0]);
        return true;
      }
      return false;
    });
    return () => listener.remove();
  }, [tab, editing, filter, area, state, editingLayout]);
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
      await Promise.all(
        ["tables", "orders", "kitchen", "bills"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
    } catch {
      show(
        path === "checkout/undo"
          ? "Can’t undo checkout."
          : "Can’t update. Refresh and try again.",
      );
    } finally {
      wait(false);
    }
  }
  const matches = (t: Table) =>
    (!state || state === tableState(t)) &&
    (!area || area === t.floor) &&
    (t.label + " " + t.floor)
      .toLowerCase()
      .includes(filter.trim().toLowerCase());
  const plans =
    tab === "Tables" && !editing ? floorPlans(tables.data ?? []) : [];
  function seat(t: Table, placed = false) {
    const status = tableState(t);
    const [backgroundColor, color, borderColor] = {
      Available: ["white", "#166044", "#cbded4"],
      Reserved: ["#f4effd", "#633d94", "#d6c7ed"],
      Seated: ["#fff5df", "#83420c", "#eed3a1"],
      Checkout: ["#edf3ff", "#214891", "#b9cdf1"],
      Unavailable: ["#eee", "#555", "#ddd"],
    }[status];
    return (
      <Pressable
        key={t.id}
        accessibilityRole="button"
        accessibilityLabel={t.label + " · " + status + " · " + t.floor}
        disabled={busy}
        onPress={() => {
          show("");
          choose(t.id);
        }}
        style={({ pressed }) => [
          {
            backgroundColor,
            borderColor,
            borderWidth: 1,
            borderRadius:
              placed && ["circle", "round"].includes(t.shape) ? 100 : 10,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 4,
            opacity: pressed ? 0.65 : 1,
          },
          placed
            ? { flex: 1 }
            : { height: 64, width: (width - 32 - 7 * (columns - 1)) / columns },
        ]}
      >
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[s.title, { color, fontSize: 16 }]}
        >
          {t.label}
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[s.muted, { color, fontSize: 12 }]}
        >
          {drafts.some((d) => d.table === t.id) ? "Draft" : status}
        </Text>
      </Pressable>
    );
  }
  const columns = Math.max(2, Math.floor((width - 25) / 95));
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
          token={session.token}
          add={() => {
            choose("");
            start(table.label + " · " + table.floor, table);
          }}
          checkout={() =>
            table.bill
              ? act("checkout/undo", { bill: table.bill })
              : act("checkout", { order: table.billable })
          }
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
      {!typing && (
        <>
          <WorkspaceHeader session={session} exit={exit} />
          <View style={[s.row, { marginBottom: 12, flexWrap: "wrap" }]}>
            <Text accessibilityRole="header" style={s.heading}>
              {tab}
            </Text>
            <View style={s.row}>
              {tools.map((t) => (
                <Pressable
                  key={t}
                  accessibilityRole="button"
                  accessibilityState={{ selected: t === tab }}
                  disabled={busy}
                  onPress={() => {
                    show("");
                    editLayout(false);
                    go(t);
                  }}
                  style={({ pressed }) => [
                    s.tool,
                    (pressed || t === tab) && s.selected,
                  ]}
                >
                  <Feather name={icons[t]} size={17} color={session.color} />
                  <Text style={s.navLabel}>{t}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </>
      )}
      {!typing && tab === "Tables" && drafts.length > 0 && (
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
                <Text style={s.title}>{item.customer || item.destination}</Text>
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
      {tab === "Kitchen" ? (
        <Kitchen embedded session={session} exit={exit} refresh={refresh} />
      ) : tab === "Manage" && !session.owner ? (
        <BranchTools session={session} refresh={refresh} />
      ) : tab === "Manage" && session.owner ? (
        <Manage session={session} refresh={refresh} />
      ) : tab === "Team" && session.owner ? (
        <Team session={session} exit={exit} />
      ) : tab === "Tables" ? (
        editingLayout ? (
          <>
            <Action
              secondary
              title="Back to tables"
              onPress={() => editLayout(false)}
            />
            <Layout session={session} />
          </>
        ) : (
          <FlatList
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <>
                <View style={{ flexDirection: "row", gap: 4, marginBottom: 8 }}>
                  <Pressable
                    style={[s.tool, { flex: 1, paddingHorizontal: 3 }]}
                    onPress={() => showFilters(!filters)}
                  >
                    <Text style={s.navLabel} numberOfLines={1}>
                      {state || area || filter || "Filter"}
                    </Text>
                  </Pressable>
                  {["Takeaway", "Delivery"].map((name) => (
                    <Pressable
                      key={name}
                      style={[s.tool, { flex: 1, paddingHorizontal: 3 }]}
                      onPress={() => start(name)}
                    >
                      <Text
                        style={s.navLabel}
                        adjustsFontSizeToFit
                        numberOfLines={1}
                      >
                        {name}
                      </Text>
                    </Pressable>
                  ))}
                  {tools.includes("Manage") && (
                    <Pressable
                      accessibilityLabel="Edit layout"
                      accessibilityRole="button"
                      style={s.tool}
                      onPress={() => editLayout(true)}
                    >
                      <Feather name="edit-3" size={18} color={session.color} />
                    </Pressable>
                  )}
                </View>
                {filters && (
                  <>
                    <TextInput
                      style={[s.input, { marginBottom: 12 }]}
                      placeholder="Find a table, floor or room"
                      value={filter}
                      onChangeText={search}
                    />
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                      contentContainerStyle={{ gap: 6, paddingBottom: 8 }}
                    >
                      {["", "Available", "Seated", "Reserved", "Checkout"].map(
                        (x) => (
                          <Pressable
                            key={x}
                            accessibilityRole="button"
                            accessibilityState={{ selected: state === x }}
                            onPress={() => setState(x)}
                            style={[
                              s.tool,
                              state === x && { backgroundColor: s.title.color },
                            ]}
                          >
                            <Text
                              style={[
                                s.navLabel,
                                state === x && { color: "white" },
                              ]}
                            >
                              {x || "All"} ·{" "}
                              {tables.data?.filter(
                                (t) => !x || tableState(t) === x,
                              ).length ?? 0}
                            </Text>
                          </Pressable>
                        ),
                      )}
                    </ScrollView>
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
                    {state || area || filter ? (
                      <Text
                        style={s.link}
                        onPress={() => {
                          search("");
                          chooseArea("");
                          setState("");
                          showFilters(false);
                        }}
                      >
                        Clear filters
                      </Text>
                    ) : null}
                  </>
                )}
              </>
            }
            data={plans.filter(
              (f) => f.placed.some(matches) || f.loose.some(matches),
            )}
            keyExtractor={(f) => f.id}
            refreshing={tables.isRefetching}
            onRefresh={() => tables.refetch()}
            ListEmptyComponent={
              <Text style={s.muted}>
                {tables.isError
                  ? "Can’t load tables."
                  : tables.isPending
                    ? "Loading…"
                    : "No matching tables"}
              </Text>
            }
            renderItem={({ item: f }) => {
              const size = Math.max(f.width, Math.min(width - 32, 680));
              const placed = f.placed.filter(matches);
              return (
                <View style={{ marginBottom: 14, gap: 7 }}>
                  <Text style={s.navLabel}>{f.name}</Text>
                  {placed.length > 0 && (
                    <ScrollView horizontal keyboardShouldPersistTaps="handled">
                      <View
                        style={{ width: size, height: (size * f.span) / 100 }}
                      >
                        {placed.map((t) => (
                          <View
                            key={t.id}
                            style={{
                              position: "absolute",
                              left: (size * t.x) / 100,
                              top: (size * (t.y - f.top)) / 100,
                              width: (size * t.w) / 100,
                              height: (size * t.h) / 100,
                              padding: 2,
                            }}
                          >
                            {seat(t, true)}
                          </View>
                        ))}
                      </View>
                    </ScrollView>
                  )}
                  <View
                    style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}
                  >
                    {f.loose.filter(matches).map((t) => seat(t))}
                  </View>
                </View>
              );
            }}
          />
        )
      ) : tab === "Orders" ? (
        <FlatList
          data={groups(orders.data ?? [], (o) => o.id)}
          refreshing={orders.isFetching}
          onRefresh={() => orders.refetch()}
          keyExtractor={([o]) => o.session ?? "pickup" + o.id}
          ListEmptyComponent={
            <Text style={s.muted}>
              {orders.isError
                ? "Can’t load orders."
                : orders.isPending
                  ? "Loading…"
                  : "No active orders"}
            </Text>
          }
          renderItem={({ item: rounds }) => {
            const first = rounds[0],
              key = first.session ?? "pickup" + first.id;
            const details = expanded.includes(key);
            const items = rounds.flatMap((o) => o.items);
            const ready = items
              .filter((i) => i.status === "ready")
              .map((i) => i.id);
            const serveLabel = items.every(
              (i) => i.status === "ready" || i.status === "served",
            )
              ? "Mark all served"
              : "Mark ready items served";
            const served = items.reduce(
              (n, i) => n + (i.status === "served" ? i.quantity : 0),
              0,
            );
            const checkout =
              rounds.every((o) => o.status === "served") &&
              !drafts.some((d) => first.session && d.session === first.session);
            return (
              <View style={[s.card, { gap: 4, padding: 12 }]}>
                <View style={s.row}>
                  <Text style={[s.title, { flex: 1 }]}>
                    {first.destination}
                  </Text>
                  {first.tableId && first.status !== "bill_requested" && (
                    <Pressable
                      style={s.tool}
                      disabled={busy}
                      onPress={() =>
                        start(first.destination, {
                          id: first.tableId!,
                          session: first.session,
                        })
                      }
                    >
                      <Text style={s.navLabel}>+ Add round</Text>
                    </Pressable>
                  )}
                </View>
                {rounds
                  .filter(
                    (o) =>
                      details || o.items.some((i) => i.status !== "served"),
                  )
                  .map((o) => (
                    <View key={o.id} style={{ gap: 3 }}>
                      <Text style={s.muted}>
                        {time(o.placed)}
                        {o.priority && <Text style={s.error}> · Priority</Text>}
                        {o.notes ? " · " + o.notes : ""}
                      </Text>
                      {o.items
                        .filter((i) => details || i.status !== "served")
                        .map((i) => (
                          <View key={i.id} style={s.row}>
                            <Text style={[s.text, { flex: 1 }]}>
                              {i.quantity} × {i.name} {i.notes}
                            </Text>
                            <Text style={s.muted}>{i.status}</Text>
                          </View>
                        ))}
                    </View>
                  ))}
                {ready.length > 0 && (
                  <Action
                    title={serveLabel}
                    disabled={busy}
                    onPress={() => act("items/serve", { ids: ready })}
                  />
                )}
                {(served > 0 || first.bill || checkout) && (
                  <View style={s.row}>
                    {served > 0 && (
                      <Pressable
                        style={{
                          flex: 1,
                          justifyContent: "center",
                          minHeight: 44,
                        }}
                        accessibilityState={{ expanded: details }}
                        onPress={() =>
                          expand(
                            details
                              ? expanded.filter((k) => k !== key)
                              : [...expanded, key],
                          )
                        }
                      >
                        <Text style={s.navLabel}>
                          {served} served {details ? "▴" : "▾"}
                        </Text>
                      </Pressable>
                    )}
                    {first.bill ? (
                      <Action
                        secondary
                        disabled={busy}
                        title="Undo checkout"
                        onPress={() =>
                          act("checkout/undo", { bill: first.bill })
                        }
                      />
                    ) : checkout ? (
                      <Action
                        disabled={busy}
                        title="Checkout"
                        onPress={() => act("checkout", { order: first.id })}
                      />
                    ) : first.status === "bill_requested" ? (
                      <Text style={s.muted}>Payment started</Text>
                    ) : null}
                  </View>
                )}
              </View>
            );
          }}
        />
      ) : (
        <Checkout key={tab} session={session} history={tab === "Receipts"} />
      )}
      {!typing && (
        <View style={s.nav}>
          <View
            style={s.navItems}
            onLayout={(event) => measureDock(event.nativeEvent.layout.width)}
          >
            {tabs.map((t) => (
              <Pressable
                key={t}
                accessibilityRole="tab"
                accessibilityState={{ selected: t === tab }}
                disabled={busy}
                onPress={() => {
                  show("");
                  editLayout(false);
                  go(t);
                }}
                style={({ pressed }) => [
                  s.navButton,
                  s.dockItem,
                  (pressed || t === tab) && {
                    backgroundColor: session.color + "18",
                  },
                ]}
              >
                <Feather
                  name={icons[t]}
                  size={22}
                  color={t === tab ? session.color : s.navLabel.color}
                />
                <Text
                  adjustsFontSizeToFit
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.15}
                  style={[
                    s.dockLabel,
                    {
                      fontSize: Math.min(
                        14,
                        Math.max(
                          10,
                          Math.floor((dockWidth / tabs.length - 4) / 4.8),
                        ),
                      ),
                    },
                    t === tab && { color: session.color },
                  ]}
                >
                  {t}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </>
  );
}
