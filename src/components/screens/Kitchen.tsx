import { groups } from "../../utils/serviceGroups";
import { Action } from "../ui/Action";
import { useEffect, useState } from "react";
import {
  FlatList,
  Text,
  View,
  Pressable,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api, Line, Session } from "../../api/core/client";
import { s, green } from "../../theme/styles";
import { WorkspaceHeader } from "../ui/WorkspaceHeader";
export default function Kitchen({
  session,
  exit,
  refresh,
  embedded = false,
}: {
  session: Session;
  exit: () => void;
  refresh: () => Promise<void>;
  embedded?: boolean;
}) {
  const [station, filter] = useState("All");
  const q = useQuery({
    queryKey: ["kitchen", session.restaurant, session.branch],
    queryFn: () => api<Line[]>("kitchen", session.token),
    refetchInterval: 30000,
  });
  const action = useMutation({
    mutationFn: (rows: Line[]) =>
      api("kitchen", session.token, {
        ids: rows.map((i) => i.id),
        status: rows[0].status === "pending" ? "preparing" : "ready",
      }),
    onSettled: async () => {
      await q.refetch();
    },
  });
  useEffect(() => {
    if (q.error?.message === "401") void refresh();
  }, [q.error, refresh]);
  const lines = q.data?.filter(
    (i) => station === "All" || station === i.station,
  );
  const tickets = groups(lines ?? [], (i) => i.ticket);
  const stations = Array.from(
    new Set(["All", station, ...(q.data ?? []).map((i) => i.station)]),
  );
  return (
    <>
      {!embedded && (
        <>
          <WorkspaceHeader session={session} exit={exit} />
          <Text
            accessibilityRole="header"
            style={[s.heading, { marginBottom: 12 }]}
          >
            Kitchen
          </Text>
        </>
      )}
      {stations.length > 1 && (
        <ScrollView
          horizontal
          contentContainerStyle={{ gap: 4 }}
          style={{ flexGrow: 0, marginBottom: 12 }}
        >
          {stations.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityState={{ selected: station === name }}
              onPress={() => filter(name)}
              style={({ pressed }) => [
                s.navButton,
                (pressed || station === name) && s.selected,
              ]}
            >
              <Text
                style={[
                  s.navLabel,
                  { textTransform: "capitalize" },
                  station === name && s.selectedLabel,
                ]}
              >
                {name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {action.isError && (
        <Text style={s.error} onPress={() => action.reset()}>
          Can’t confirm the update. Check the queue.
        </Text>
      )}
      {q.isError ? (
        <Text style={s.error} onPress={() => q.refetch()}>
          Can’t load the queue. Retry.
        </Text>
      ) : q.isPending ? (
        <ActivityIndicator color={green} />
      ) : (
        <FlatList
          data={tickets}
          keyExtractor={([i]) => i.session ?? "pickup" + i.ticket}
          refreshing={q.isRefetching}
          onRefresh={() => q.refetch()}
          ListEmptyComponent={
            <Text style={s.muted}>No tickets waiting at this station.</Text>
          }
          renderItem={({ item: [i, ...rest] }) => (
            <View style={[s.card, s.compactCard]}>
              <View style={s.row}>
                <Text style={[s.title, { flex: 1 }]}>{i.destination}</Text>
                {i.priority && (
                  <Text style={[s.error, { paddingVertical: 0 }]}>
                    ● Priority
                  </Text>
                )}
                <Text style={s.muted}>{i.minutes} min</Text>
              </View>
              {rest.length > 0 && (
                <View style={s.row}>
                  {(["pending", "preparing"] as const).map((status) => {
                    const rows = [i, ...rest].filter(
                      (line) => line.status === status,
                    );
                    return (
                      rows.length > 0 && (
                        <View key={status} style={{ flex: 1 }}>
                          <Action
                            secondary
                            disabled={action.isPending}
                            title={
                              (status === "pending"
                                ? "Start all"
                                : "Mark all ready") +
                              " (" +
                              rows.length +
                              ")"
                            }
                            onPress={() => action.mutate(rows)}
                          />
                        </View>
                      )
                    );
                  })}
                </View>
              )}
              {[i, ...rest].map((i) => (
                <View
                  key={i.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    borderTopWidth: 1,
                    borderColor: "#dde1e8",
                    paddingTop: 6,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[s.title, { fontSize: 16 }]}>
                      {i.quantity} × {i.dish}
                    </Text>
                    <Text style={s.muted}>
                      {[
                        i.station,
                        i.status,
                        rest.length ? i.minutes + " min" : "",
                        ...i.modifiers,
                        i.notes,
                        i.orderNote,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={action.isPending}
                    style={[
                      s.button,
                      {
                        backgroundColor: session.color,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        maxWidth: "43%",
                        opacity: action.isPending ? 0.5 : 1,
                      },
                    ]}
                    onPress={() => action.mutate([i])}
                  >
                    <Text style={[s.label, { fontSize: 14 }]}>
                      {i.status === "pending"
                        ? "Start preparing"
                        : "Mark ready"}
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}
        />
      )}
    </>
  );
}
