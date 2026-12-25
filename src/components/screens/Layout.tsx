import { useState, useRef } from "react";
import {
  Alert,
  View,
  Text,
  ScrollView,
  TextInput,
  PanResponder,
  Pressable,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session, LayoutData, LayoutChange } from "../../types/api";
import { api } from "../../api/core/client";
import { s, green } from "../../theme/styles";
import { Action } from "../ui/Action";
type Table = Extract<LayoutChange, { action: "table" }>;
type Floor = Extract<LayoutChange, { action: "floor" }>;
const clamp = (n: number, max: number, min = 0) =>
  Math.min(max, Math.max(min, Math.round(n)));
function Plan({
  t,
  rows,
  edit,
}: {
  t: Table;
  rows: LayoutData["tables"];
  edit: (v: Table) => void;
}) {
  const width = useRef(1),
    current = useRef(t),
    base = useRef(t);
  current.current = t;
  function responder(resize: boolean) {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        base.current = current.current;
      },
      onPanResponderMove: (_, g) => {
        const r = base.current,
          dx = (100 * g.dx) / width.current,
          dy = (100 * g.dy) / width.current;
        edit(
          resize
            ? {
                ...r,
                w: clamp(r.w + dx, 100 - r.x, 5),
                h: clamp(r.h + dy, 100 - r.y, 5),
              }
            : {
                ...r,
                x: clamp(r.x + dx, 100 - r.w),
                y: clamp(r.y + dy, 100 - r.h),
              },
        );
      },
    });
  }
  const move = useRef(responder(false)).current,
    size = useRef(responder(true)).current;
  return (
    <View
      onLayout={(e) => (width.current = e.nativeEvent.layout.width)}
      style={{ aspectRatio: 1, backgroundColor: "white", borderRadius: 12 }}
    >
      {rows
        .filter((r) => r.floor === t.floor && r.id !== t.id)
        .map((r) => (
          <View
            key={r.id}
            style={{
              position: "absolute",
              left: `${r.x}%`,
              top: `${r.y}%`,
              width: `${r.w}%`,
              height: `${r.h}%`,
              backgroundColor: "#dde7e2",
            }}
          >
            <Text>{r.number}</Text>
          </View>
        ))}
      <View
        {...move.panHandlers}
        style={{
          position: "absolute",
          left: `${t.x}%`,
          top: `${t.y}%`,
          width: `${t.w}%`,
          height: `${t.h}%`,
          backgroundColor: green,
          borderRadius: ["circle", "round"].includes(t.shape) ? 100 : 6,
        }}
      >
        <Text style={s.label}>{t.number}</Text>
        <View
          {...size.panHandlers}
          style={{
            position: "absolute",
            bottom: 0,
            right: 0,
            width: 28,
            height: 28,
          }}
        >
          <Text style={s.label}>↘</Text>
        </View>
      </View>
    </View>
  );
}
export default function Layout({ session }: { session: Session }) {
  const cache = useQueryClient();
  const q = useQuery({
    queryKey: ["layout", session.branchId],
    queryFn: () => api<LayoutData>("layout", session.token),
  });
  const [selected, pick] = useState(""),
    [draft, edit] = useState<Table | Floor>(),
    [busy, wait] = useState(false),
    [error, show] = useState("");
  if (!q.data)
    return (
      <Text style={s.link} onPress={() => q.refetch()}>
        {q.isError ? "Retry" : "Loading…"}
      </Text>
    );
  const { floors, tables, waiters } = q.data;
  const floor = floors.find((f) => f.id === selected) ?? floors[0],
    rows = tables.filter((t) => t.floor === floor?.id);
  async function save(b: LayoutChange) {
    if (busy) return;
    wait(true);
    show("");
    try {
      const r = await api<{ id: string }>("layout", session.token, b);
      if (b.action === "floor") pick(r.id);
      await q.refetch();
      void cache.invalidateQueries({ queryKey: ["tables"] });
      edit(undefined);
    } catch (e) {
      show(
        e instanceof Error && e.message === "409"
          ? "Check the table number, active service, bookings and layout boundaries. Refresh to see changes."
          : "Check required fields or retry.",
      );
      void q.refetch();
    } finally {
      wait(false);
    }
  }
  const t = draft;
  return (
    <ScrollView
      key={t?.action ?? "list"}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
    >
      {t ? (
        <>
          <View style={s.row}>
            <Text style={s.title}>
              {t.action === "floor" ? "Floor" : "Table"}
            </Text>
            <Text
              style={s.link}
              onPress={() => {
                edit(undefined);
                show("");
              }}
            >
              Cancel
            </Text>
          </View>
          {t.action === "floor" ? (
            <>
              <TextInput
                style={s.input}
                placeholder="Floor name"
                value={t.name}
                onChangeText={(name) => edit({ ...t, name })}
              />
              <Text style={s.muted}>Display order</Text>
              <TextInput
                style={s.input}
                keyboardType="number-pad"
                value={String(t.position)}
                onChangeText={(v) => edit({ ...t, position: +v })}
              />
            </>
          ) : (
            <>
              <TextInput
                style={s.input}
                placeholder="Label"
                value={t.label}
                onChangeText={(label) => edit({ ...t, label })}
              />
              <View style={s.row}>
                {(["number", "capacity"] as const).map((k) => (
                  <View style={{ flex: 1 }} key={k}>
                    <Text style={s.muted}>{k}</Text>
                    <TextInput
                      style={s.input}
                      keyboardType="number-pad"
                      value={String(t[k] || "")}
                      onChangeText={(v) => edit({ ...t, [k]: +v })}
                    />
                  </View>
                ))}
              </View>
              <Text style={s.muted}>Floor</Text>
              {floors.map((f) => (
                <Text
                  style={s.link}
                  key={f.id}
                  onPress={() => edit({ ...t, floor: f.id })}
                >
                  {t.floor === f.id ? "✓ " : ""}
                  {f.name}
                </Text>
              ))}
              <Text style={s.muted}>Waiter</Text>
              {[{ id: null, name: "Unassigned" }, ...waiters].map((w) => (
                <Text
                  style={s.link}
                  key={w.id ?? "none"}
                  onPress={() => edit({ ...t, waiter: w.id })}
                >
                  {t.waiter === w.id ? "✓ " : ""}
                  {w.name}
                </Text>
              ))}
              {t.status !== "occupied" && (
                <View style={s.row}>
                  {(["free", "reserved", "cleaning"] as const).map((status) => (
                    <Text
                      key={status}
                      style={s.link}
                      onPress={() => edit({ ...t, status })}
                    >
                      {status === t.status ? "✓ " : ""}
                      {status}
                    </Text>
                  ))}
                </View>
              )}
              <View style={s.row}>
                {(["rectangle", "square", "circle"] as const).map((shape) => (
                  <Text
                    key={shape}
                    style={s.link}
                    onPress={() => edit({ ...t, shape })}
                  >
                    {shape === t.shape ? "✓ " : ""}
                    {shape}
                  </Text>
                ))}
              </View>
              <Text style={s.muted}>
                Drag to move. Drag the corner to resize.
              </Text>
              <Plan t={t} rows={tables} edit={edit} />
              <View style={s.row}>
                {(["x", "y", "w", "h"] as const).map((k) => (
                  <View style={{ flex: 1 }} key={k}>
                    <Text style={s.muted}>{k} %</Text>
                    <TextInput
                      style={s.input}
                      keyboardType="number-pad"
                      value={String(t[k])}
                      onChangeText={(v) => edit({ ...t, [k]: +v })}
                    />
                  </View>
                ))}
              </View>
            </>
          )}
          {!!error && <Text style={s.error}>{error}</Text>}
          <Action
            title={"Save " + t.action}
            disabled={busy}
            onPress={() => save(t)}
          />
          {t.id && t.revision && (
            <Text
              style={s.link}
              onPress={() =>
                Alert.alert("Archive " + t.action + "?", undefined, [
                  { text: "Cancel" },
                  {
                    text: "Archive",
                    style: "destructive",
                    onPress: () =>
                      save({
                        action:
                          t.action === "floor"
                            ? "archiveFloor"
                            : "archiveTable",
                        id: t.id!,
                        revision: t.revision!,
                      }),
                  },
                ])
              }
            >
              Archive {t.action}
            </Text>
          )}
        </>
      ) : (
        <>
          <Action
            title="Add floor"
            onPress={() =>
              edit({ action: "floor", name: "", position: floors.length })
            }
          />
          {floors.map((f) => (
            <Text key={f.id} style={s.link} onPress={() => pick(f.id)}>
              {floor.id === f.id ? "✓ " : ""}
              {f.name}
            </Text>
          ))}
          {floor && (
            <>
              <Text style={s.text}>
                {rows.filter((t) => t.status === "occupied").length} of{" "}
                {rows.length} tables occupied ·{" "}
                {rows.reduce((sum, t) => sum + t.capacity, 0)} seats
              </Text>
              <View style={s.row}>
                <Text
                  style={s.link}
                  onPress={() => edit({ action: "floor", ...floor })}
                >
                  Edit floor
                </Text>
                <Action
                  title="Add table"
                  onPress={() =>
                    edit({
                      action: "table",
                      floor: floor.id,
                      number: Math.max(0, ...rows.map((t) => t.number)) + 1,
                      label: "",
                      capacity: 4,
                      shape: "rectangle",
                      status: "free",
                      waiter: null,
                      x: 10,
                      y: 10,
                      w: 24,
                      h: 18,
                    })
                  }
                />
              </View>
              {rows.map((t) => (
                <Pressable
                  key={t.id}
                  style={s.card}
                  onPress={() => edit({ action: "table", ...t })}
                >
                  <Text style={s.text}>
                    {t.label || "Table " + t.number} · {t.capacity} seats ·{" "}
                    {t.status}
                  </Text>
                </Pressable>
              ))}
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}
