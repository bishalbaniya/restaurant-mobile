import { useAudioPlayer } from "expo-audio";
import { Vibration } from "react-native";
import store from "expo-sqlite/kv-store";
import { useState, useEffect, useRef } from "react";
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
  const modes = ["Vibrate", "Sound", "Mute"];
  const [mode, setMode] = useState(
    () => store.getItemSync("alert-mode") || "Vibrate",
  );
  const player = useAudioPlayer(require("../../../assets/alert.wav"));
  const seen = useRef<Set<string> | null>(null);
  function signal(value: string) {
    if (value === "Vibrate") Vibration.vibrate([0, 220, 100, 220]);
    if (value === "Sound")
      void player
        .seekTo(0)
        .then(() => player.play())
        .catch(() => Vibration.vibrate(200));
  }
  useEffect(() => {
    if (!feed.data) return;
    const ids = feed.data.map((n) => n.id);
    if (seen.current && ids.some((id) => !seen.current!.has(id))) signal(mode);
    seen.current = new Set(ids);
  }, [feed.data, mode]);
  const control = (
    <Pressable
      accessibilityRole="button"
      style={{
        alignSelf: "flex-end",
        paddingHorizontal: 12,
        minHeight: 44,
        justifyContent: "center",
      }}
      onPress={() => {
        const next = modes[(modes.indexOf(mode) + 1) % 3];
        setMode(next);
        store.setItemSync("alert-mode", next);
        signal(next);
      }}
    >
      <Text style={s.navLabel}>Alerts · {mode}</Text>
    </Pressable>
  );
  if (!first) return control;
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
    <>
      {control}
      <View
        key={first.id}
        {...gesture.panHandlers}
        style={{
          backgroundColor: "#fff2d9",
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
    </>
  );
}
