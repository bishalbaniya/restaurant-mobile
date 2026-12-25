import { useEffect, useState } from "react";
import {
  FlatList,
  Text,
  View,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api, Line, Session } from "../../api/core/client";
import { s, green } from "../../theme/styles";
export default function Kitchen({
  session,
  exit,
}: {
  session: Session;
  exit: (change?: boolean) => Promise<void>;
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
  return (
    <>
      <View style={s.row}>
        <Text style={[s.muted, { flex: 1 }]}>
          {session.restaurant} · {session.branch}
        </Text>
        <Text onPress={() => exit()} style={s.link}>
          Sign out
        </Text>
      </View>
      <Text style={s.heading}>Kitchen queue</Text>
      <View style={s.row}>
        {Array.from(
          new Set(["All", station, ...(q.data ?? []).map((i) => i.station)]),
        ).map((name) => (
          <Pressable
            key={name}
            onPress={() => filter(name)}
            style={{ flex: 1, paddingVertical: 16 }}
          >
            <Text
              style={[
                s.text,
                {
                  textTransform: "capitalize",
                  textAlign: "center",
                  color: station === name ? green : "#5f716a",
                  borderBottomWidth: station === name ? 3 : 0,
                  borderColor: green,
                  paddingBottom: 8,
                },
              ]}
            >
              {name}
            </Text>
          </Pressable>
        ))}
      </View>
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
          data={lines}
          keyExtractor={(i) => i.id}
          refreshing={q.isRefetching}
          onRefresh={() => q.refetch()}
          ListEmptyComponent={
            <Text style={s.muted}>No tickets waiting at this station.</Text>
          }
          renderItem={({ item: i }) => (
            <View style={s.card}>
              <View style={s.row}>
                <Text style={s.text}>
                  {i.destination} · #{i.ticket}
                </Text>
                <Text style={s.muted}>{i.minutes} min</Text>
              </View>
              {i.priority && <Text style={s.error}>Priority</Text>}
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
                style={s.button}
                onPress={() => action.mutate(i)}
              >
                <Text style={s.label}>
                  {i.status === "pending" ? "Start preparing" : "Mark ready"}
                </Text>
              </Pressable>
            </View>
          )}
        />
      )}
      <Text style={s.link} onPress={() => exit(true)}>
        Switch restaurant
      </Text>
    </>
  );
}
