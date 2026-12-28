import { useState } from "react";
import { Text, View, ScrollView, TextInput, Alert, Share } from "react-native";
import { useQuery } from "@tanstack/react-query";
import store from "expo-sqlite/kv-store";
import { randomUUID } from "expo-crypto";
import { api, type Session } from "../../api/core/client";
import type { Bill, Payment } from "../../types/api";
import { scope, matches, validTender } from "../../utils/service";
import { s } from "../../theme/styles";
import { Action } from "../ui/Action";
export function Checkout({
  session,
  history,
}: {
  session: Session;
  history: boolean;
}) {
  const key = scope(session, "payment");
  const [pending, save] = useState<Payment | null>(() =>
    JSON.parse(store.getItemSync(key) || "null"),
  );
  const [busy, wait] = useState(false),
    [message, show] = useState("");
  const q = useQuery({
    queryKey: [history ? "receipts" : "bills"],
    queryFn: () => api<Bill[]>("bills?paid=" + history, session.token),
    refetchInterval: 20000,
  });
  async function collect(p: Payment, retry = false) {
    if (busy) return;
    wait(true);
    show("");
    try {
      let recorded = false;
      if (retry) {
        try {
          const found = await api<{
            id: string;
            amount: string;
            method: string;
            reference: string;
          }>("payments/" + p.requestId, session.token);
          if (!matches(p, found)) {
            show("Payment details don’t match.");
            return;
          }
          recorded = true;
        } catch (e) {
          if (!(e instanceof Error) || e.message !== "404") throw e;
        }
      }
      if (!recorded) {
        store.setItemSync(key, JSON.stringify(p));
        save(p);
        await api("payments", session.token, p);
      }
      store.removeItemSync(key);
      save(null);
      show("Payment recorded");
      await q.refetch();
    } catch (e) {
      if (e instanceof Error && ["400", "409"].includes(e.message)) {
        store.removeItemSync(key);
        save(null);
        show("Can’t record payment. Check the balance.");
        await q.refetch();
      } else show("Payment unconfirmed. Check before retrying.");
    } finally {
      wait(false);
    }
  }
  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      {!!message && <Text style={s.text}>{message}</Text>}
      {pending && !history ? (
        <Action
          disabled={busy}
          title={"Check and retry NPR " + pending.amount}
          onPress={() => collect(pending, true)}
        />
      ) : q.isError ? (
        <Text style={s.error} onPress={() => q.refetch()}>
          Can’t load payments. Retry.
        </Text>
      ) : q.data?.length === 0 ? (
        <Text style={s.muted}>
          {history ? "No receipts yet" : "No outstanding bills"}
        </Text>
      ) : (
        q.data?.map((b) => (
          <Invoice
            key={b.id + b.balance}
            bill={b}
            history={history}
            disabled={busy}
            collect={collect}
          />
        ))
      )}
    </ScrollView>
  );
}
function Invoice({
  bill: b,
  history,
  disabled,
  collect,
}: {
  bill: Bill;
  history: boolean;
  disabled: boolean;
  collect: (p: Payment) => void;
}) {
  const [amount, set] = useState(b.balance),
    [method, choose] = useState<Payment["method"]>("cash"),
    [reference, ref] = useState("");
  const [open, toggle] = useState(false);
  const r = b.receipt;
  const date = b.paid_at ? new Date(b.paid_at).toLocaleString() : "";
  const items = r.lines.map((i) => [
    i.quantity +
      " × " +
      i.name +
      (i.options.length
        ? " (" + i.options.map((o) => o.name).join(", ") + ")"
        : ""),
    i.total,
  ]);
  const totals = [
    ["Subtotal", b.subtotal],
    ["Discount", b.discount],
    ["Tax", b.tax],
  ];
  const payments = (r.payments ?? []).map((p) => [
    p.method === "online" ? "QR" : p.method,
    p.amount,
  ]);
  function row([name, value]: string[], index: number) {
    return (
      <View style={[s.row, { alignItems: "flex-start" }]} key={index}>
        <Text style={[s.text, { flex: 1 }]}>{name}</Text>
        <Text style={[s.text, { fontVariant: ["tabular-nums"] }]}>{value}</Text>
      </View>
    );
  }
  async function share() {
    const summary = [
      r.restaurant,
      r.branch,
      r.address,
      r.pan && "PAN " + r.pan,
      "Receipt " + b.number,
      date,
      b.destination,
      "────────────",
      ...[...items, ...totals].map(([name, value]) => name + "   " + value),
      "Total NPR " + b.total,
      ...payments.map(([method, value]) => "Paid by " + method + "   " + value),
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await Share.share({ message: summary });
    } catch {
      Alert.alert("Can’t share receipt.");
    }
  }
  if (history)
    return (
      <View style={s.card}>
        <View style={s.row}>
          <Text style={[s.title, { flex: 1 }]}>{b.destination}</Text>
          <Text style={s.wordmark}>NPR {b.total}</Text>
        </View>
        <Text style={s.muted}>
          {b.number} · {date}
        </Text>
        {open && (
          <>
            <View
              style={{
                borderTopWidth: 1,
                borderColor: "#d3e1db",
                paddingTop: 14,
                alignItems: "center",
                gap: 3,
              }}
            >
              <Text style={s.title}>{r.restaurant}</Text>
              {[r.branch, r.address, r.pan && "PAN " + r.pan]
                .filter(Boolean)
                .map((line, i) => (
                  <Text key={i} style={s.muted}>
                    {line}
                  </Text>
                ))}
            </View>
            {items.map(row)}
            <View
              style={{
                borderTopWidth: 1,
                borderColor: "#d3e1db",
                paddingTop: 8,
                gap: 4,
              }}
            >
              {totals.map(row)}
            </View>
            <View style={s.row}>
              <Text style={s.title}>Total</Text>
              <Text style={s.title}>NPR {b.total}</Text>
            </View>
            {payments.map(row)}
          </>
        )}
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Action
              secondary
              title={open ? "Close receipt" : "View receipt"}
              onPress={() => toggle(!open)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Action title="Share text" onPress={share} />
          </View>
        </View>
      </View>
    );
  return (
    <View style={s.card}>
      <Text style={s.title}>
        {b.destination} · {b.number} · NPR {b.balance}
      </Text>
      {items.map(row)}
      <TextInput
        style={s.input}
        keyboardType="decimal-pad"
        value={amount}
        onChangeText={set}
      />
      <View style={s.row}>
        {(["cash", "card", "online"] as const).map((m) => (
          <Text key={m} style={s.link} onPress={() => choose(m)}>
            {m === method ? "✓ " : ""}
            {m === "online" ? "QR" : m}
          </Text>
        ))}
      </View>
      <TextInput
        value={reference}
        onChangeText={ref}
        style={s.input}
        placeholder={
          method === "online"
            ? "Required transaction reference"
            : "Reference (optional)"
        }
      />
      <Action
        disabled={
          disabled ||
          !validTender(amount, b.balance) ||
          (method === "online" && !reference.trim())
        }
        title="Confirm payment"
        onPress={() =>
          Alert.alert(
            "Received NPR " + amount + "?",
            method === "online"
              ? "Verify the bank credit before confirming."
              : "Record " + method + " payment.",
            [
              { text: "Cancel" },
              {
                text: "Received",
                onPress: () =>
                  collect({
                    bill: b.id,
                    expectedBalance: b.balance,
                    requestId: randomUUID(),
                    amount,
                    method,
                    reference: reference.trim(),
                    confirmed: true,
                  }),
              },
            ],
            { cancelable: true },
          )
        }
      />
    </View>
  );
}
