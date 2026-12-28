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
type Box = Pick<Table, "x" | "y" | "w" | "h">;
function overlaps(t: Box, rows: Box[]) {
  return rows.some(
    (r) =>
      t.x < r.x + r.w && r.x < t.x + t.w && t.y < r.y + r.h && r.y < t.y + t.h,
  );
}
function freeSpot(rows: Box[]) {
  for (const [w, h] of [
    [24, 18],
    [18, 14],
    [12, 10],
    [6, 6],
  ])
    for (let y = 0; y + h <= 100; y++)
      for (let x = 0; x + w <= 100; x++)
        if (!overlaps({ x, y, w, h }, rows)) return { x, y, w, h };
  return { x: 0, y: 0, w: 24, h: 18 };
}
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
      onPanResponderTerminationRequest: () => false,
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
      style={{
        width: "100%",
        maxWidth: 480,
        alignSelf: "center",
        aspectRatio: 1,
        backgroundColor: "#edf3ef",
        borderRadius: 12,
      }}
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
              backgroundColor: "#d3e1db",
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: "white",
              borderRadius: 6,
              overflow: "hidden",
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
          alignItems: "center",
          justifyContent: "center",
          borderRadius: ["circle", "round"].includes(t.shape) ? 100 : 6,
        }}
      >
        <Text style={s.label}>{t.number}</Text>
      </View>
      <View
        {...size.panHandlers}
        accessibilityLabel="Resize table"
        style={{
          position: "absolute",
          left: `${t.x + t.w}%`,
          top: `${t.y + t.h}%`,
          marginLeft: t.w < 12 ? -8 : -19,
          marginTop: t.h < 12 ? -8 : -19,
          width: 38,
          height: 38,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text
          style={{
            backgroundColor: "white",
            color: green,
            borderColor: green,
            borderWidth: 2,
            borderRadius: 14,
            width: 28,
            height: 28,
            textAlign: "center",
            lineHeight: 23,
            fontSize: 18,
          }}
        >
          ↘
        </Text>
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
  const [more, expand] = useState(false);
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
  const collision =
    draft?.action === "table" &&
    overlaps(
      draft,
      tables.filter((r) => r.floor === draft.floor && r.id !== draft.id),
    );
  const floor = floors.find((f) => f.id === selected) ?? floors[0],
    rows = tables.filter((t) => t.floor === floor?.id);
  async function save(b: LayoutChange) {
    if (busy) return;
    wait(true);
    show("");
    try {
      const r = await api<{ id: string }>("layout", session.token, b);
      if (b.action === "floor") pick(r.id);
      if (b.action === "table") pick(b.floor);
      await q.refetch();
      void cache.invalidateQueries({ queryKey: ["tables"] });
      expand(false);
      edit(undefined);
    } catch (e) {
      show(
        e instanceof Error && e.message === "409"
          ? "Can’t save this layout. Check the details."
          : "Can’t save this layout.",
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
                expand(false);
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
                placeholder="Table name (optional)"
                value={t.label}
                onChangeText={(label) => edit({ ...t, label })}
              />
              <View style={s.row}>
                {(["number", "capacity"] as const).map((k) => (
                  <View style={{ flex: 1 }} key={k}>
                    <Text style={s.muted}>
                      {k === "number" ? "Number" : "Seats"}
                    </Text>
                    <TextInput
                      style={s.input}
                      keyboardType="number-pad"
                      value={String(t[k] || "")}
                      onChangeText={(v) => edit({ ...t, [k]: +v })}
                    />
                  </View>
                ))}
              </View>
              <Text style={s.muted}>
                Drag the table to move it. Drag ↘ to resize.
              </Text>
              <Plan t={t} rows={tables} edit={edit} />
              {collision && (
                <Text style={s.error}>Move to an empty space.</Text>
              )}
              <Pressable
                style={s.tool}
                accessibilityState={{ expanded: more }}
                onPress={() => expand(!more)}
              >
                <Text style={s.wordmark}>
                  Table settings {more ? "▴" : "▾"}
                </Text>
              </Pressable>
              {more && (
                <>
                  {" "}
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
                      {(["free", "reserved", "cleaning"] as const).map(
                        (status) => (
                          <Text
                            key={status}
                            style={s.link}
                            onPress={() => edit({ ...t, status })}
                          >
                            {status === t.status ? "✓ " : ""}
                            {status}
                          </Text>
                        ),
                      )}
                    </View>
                  )}
                  <View style={s.row}>
                    {(["rectangle", "square", "circle"] as const).map(
                      (shape) => (
                        <Text
                          key={shape}
                          style={s.link}
                          onPress={() => edit({ ...t, shape })}
                        >
                          {shape === t.shape ? "✓ " : ""}
                          {shape}
                        </Text>
                      ),
                    )}
                  </View>
                </>
              )}
            </>
          )}
          {!!error && <Text style={s.error}>{error}</Text>}
          <Action
            title={"Save " + t.action}
            disabled={busy || !!collision}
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
                      ...freeSpot(rows),
                    })
                  }
                />
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {rows.map((t) => (
                  <Pressable
                    key={t.id}
                    style={[s.card, s.compactCard, { width: "48%" }]}
                    onPress={() => edit({ action: "table", ...t })}
                  >
                    <Text numberOfLines={1} style={s.wordmark}>
                      {t.label || "Table " + t.number}
                    </Text>
                    <Text style={s.muted}>
                      {t.capacity} seats · {t.status}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}
