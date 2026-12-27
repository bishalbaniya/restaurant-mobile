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
}: {
  session: Session;
  exit: () => Promise<void>;
}) {
  const [station, filter] = useState("All");
  const q = useQuery({
    queryKey: ["kitchen", session.restaurant, session.branch],
    queryFn: () => api<Line[]>("kitchen", session.token),
    refetchInterval: 30000,
  });
  const action = useMutation({
    mutationFn: (line: Line) =>
      api("kitchen/" + line.id, session.token, {
        status: line.status === "pending" ? "preparing" : "ready",
      }),
    onSettled: async () => {
      await q.refetch();
    },
  });
  useEffect(() => {
    if (q.error?.message === "401") void exit();
  }, [q.error]);
  const lines = q.data?.filter(
    (i) => station === "All" || station === i.station,
  );
  const tickets = new Map<string, Line[]>();
  for (const line of lines ?? []) {
    if (!tickets.has(line.ticket)) tickets.set(line.ticket, []);
    tickets.get(line.ticket)!.push(line);
  }
  const stations = Array.from(
    new Set(["All", station, ...(q.data ?? []).map((i) => i.station)]),
  );
  return (
    <>
      <WorkspaceHeader session={session} exit={exit} />
      <Text
        accessibilityRole="header"
        style={[s.heading, { marginBottom: 12 }]}
      >
        Kitchen
      </Text>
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
          Update uncertain. Check the queue. Dismiss
        </Text>
      )}
      {q.isError ? (
        <Text style={s.error} onPress={() => q.refetch()}>
          Queue unavailable. Tap to reconnect.
        </Text>
      ) : q.isPending ? (
        <ActivityIndicator color={green} />
      ) : (
        <FlatList
          data={Array.from(tickets.values())}
          keyExtractor={([i]) => i.ticket}
          refreshing={q.isRefetching}
          onRefresh={() => q.refetch()}
          ListEmptyComponent={
            <Text style={s.muted}>No tickets waiting at this station.</Text>
          }
          renderItem={({ item: [i, ...rest] }) => (
            <View style={s.card}>
              <View style={s.row}>
                <Text style={s.text}>
                  {i.destination} · #{i.ticket}
                </Text>
                <Text style={s.muted}>{i.minutes} min</Text>
              </View>
              {i.priority && <Text style={s.error}>● Priority</Text>}
              {!!i.orderNote && <Text style={s.text}>{i.orderNote}</Text>}
              {[i, ...rest].map((i) => (
                <View
                  key={i.id}
                  style={{
                    gap: 8,
                    borderTopWidth: 1,
                    borderColor: "#dde1e8",
                    paddingTop: 10,
                  }}
                >
                  <Text style={s.title}>
                    {i.quantity} × {i.dish}
                  </Text>
                  <Text style={s.muted}>
                    {[i.station, ...i.modifiers, i.notes]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={action.isPending}
                    style={[s.button, { backgroundColor: session.color }]}
                    onPress={() => action.mutate(i)}
                  >
                    <Text style={s.label}>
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
