import { useState } from "react";
import { PanResponder, View, Text, Pressable } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, type Session } from "../../api/core/client";
import type { Notices as Feed } from "../../types/api";
import { s } from "../../theme/styles";
export function Notices({ session }: { session: Session }) {
  const [collapsed, fold] = useState(false);
  const feed = useQuery({
    queryKey: [
      "notices",
      session.restaurantId,
      session.branchId,
      session.employee,
    ],
    queryFn: () => api<Feed>("notices", session.token),
    refetchInterval: 60000,
  });
  const dismiss = useMutation({
    mutationFn: (id: string) =>
      api("notices/" + id + "/dismiss", session.token, {}),
    onSuccess: () => feed.refetch(),
  });
  const first = feed.data?.[0];
  if (!first) return null;
  const remove = () => {
    if (!dismiss.isPending) dismiss.mutate(first.id);
  };
  const gesture = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) > 60) remove();
    },
  });
  return (
    <View
      key={first.id}
      {...gesture.panHandlers}
      style={{
        backgroundColor: "#e0f1e8",
        paddingHorizontal: 10,
        borderRadius: 12,
      }}
    >
      <View style={s.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: !collapsed }}
          style={{ flex: 1 }}
          onPress={() => fold(!collapsed)}
        >
          <Text style={s.link} accessibilityLiveRegion="polite">
            {collapsed
              ? feed.data?.length + " alerts · Show"
              : first.message + " · Hide"}
          </Text>
        </Pressable>
        {!collapsed && (
          <Pressable
            accessibilityRole="button"
            disabled={dismiss.isPending}
            onPress={remove}
          >
            <Text style={s.link}>Dismiss</Text>
          </Pressable>
        )}
      </View>
      {dismiss.isError && (
        <Text style={s.error}>Couldn’t dismiss. Retry when connected.</Text>
      )}
    </View>
  );
}
