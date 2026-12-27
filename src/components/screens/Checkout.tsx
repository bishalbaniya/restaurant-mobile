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
            show("Payment details differ. Contact a manager.");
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
        show("Payment rejected. Review balance and reference.");
        await q.refetch();
      } else show("Payment uncertain. Check before collecting again.");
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
          Unavailable. Tap to retry.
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
  const lines = b.receipt.lines.map(
    (i) => i.quantity + " × " + i.name + "   " + i.total,
  );
  const summary = [
    b.receipt.restaurant,
    b.receipt.branch,
    "PAN " + b.receipt.pan,
    b.number,
    ...lines,
    "Tax " + b.tax,
    "Discount " + b.discount,
    "Total NPR " + b.total,
    ...(b.receipt.payments || []).map((p) => p.method + " " + p.amount),
  ].join("\n");
  return (
    <View style={s.card}>
      <Text style={s.title}>
        {b.number} · NPR {history ? b.total : b.balance}
      </Text>
      <Text style={s.muted}>{lines.join("\n")}</Text>
      {history ? (
        <Action
          title="Share receipt"
          onPress={() => void Share.share({ message: summary })}
        />
      ) : (
        <>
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
        </>
      )}
    </View>
  );
}
