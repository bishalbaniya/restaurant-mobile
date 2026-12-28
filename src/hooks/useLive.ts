import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { api, origin, type Session } from "../api/core/client";
import { affected } from "../utils/service";
export function useLive(
  session: Session | null,
  replace: (s: Session) => void,
  logout: () => void,
) {
  const client = useQueryClient();
  const [retrying, setRetrying] = useState(false);
  const trigger = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    if (!session) return;
    let disposed = false,
      refreshing = false;
    let ws: WebSocket | undefined,
      retry: ReturnType<typeof setTimeout> | undefined,
      timer: ReturnType<typeof setTimeout> | undefined;
    const seen = new Set<string>();
    let delay = 1000;
    async function refresh() {
      if (disposed || refreshing) return;
      clearTimeout(timer);
      if (AppState.currentState === "background") return;
      refreshing = true;
      try {
        const next = await api<Session>("session/refresh", undefined, {
          refresh: session!.refresh,
        });
        if (!disposed) {
          setRetrying(false);
          replace(next);
        } else
          void api("session", next.token, undefined, "DELETE").catch(() => {});
      } catch (e) {
        if (disposed) return;
        if (e instanceof Error && e.message === "401") logout();
        else {
          setRetrying(true);
          timer = setTimeout(refresh, 10000);
        }
      } finally {
        refreshing = false;
      }
    }
    function connect() {
      if (
        disposed ||
        !session ||
        session.temporary ||
        session.status !== "ACTIVE" ||
        !session.setup ||
        !session.branchId
      )
        return;
      if (session.expires <= Date.now()) {
        void refresh();
        return;
      }
      const socket = new WebSocket(
        origin.replace(/^http/, "ws") + "/api/v2/events",
      );
      ws = socket;
      socket.onopen = () =>
        socket.send(JSON.stringify({ token: session.token }));
      socket.onmessage = (e) => {
        if (disposed) return;
        const { topic, id } = JSON.parse(String(e.data));
        if (seen.has(id)) return;
        seen.add(id);
        if (seen.size > 256) seen.delete(seen.values().next().value!);
        delay = 1000;
        if (session?.role !== "admin" && affected(topic).length)
          void client.invalidateQueries({ queryKey: ["notices"] });
        for (const key of affected(topic))
          void client.invalidateQueries({ queryKey: [key] });
      };
      socket.onclose = (e) => {
        if (disposed) return;
        if (e.code === 4401) {
          void refresh();
          return;
        }
        retry = setTimeout(connect, delay);
        delay = Math.min(30000, delay * 2);
      };
    }
    trigger.current = refresh;
    timer = setTimeout(
      refresh,
      Math.max(0, session.expires - Date.now() - 60000),
    );
    connect();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        if (session.expires <= Date.now() + 60000) void refresh();
        else void client.invalidateQueries({ type: "active" });
      }
    });
    return () => {
      disposed = true;
      trigger.current = async () => {};
      clearTimeout(timer);
      clearTimeout(retry);
      ws?.close();
      listener.remove();
    };
  }, [session, client]);
  const refresh = useCallback(() => trigger.current(), []);
  return { refresh, retrying };
}
