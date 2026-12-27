import type { Session, Payment, Draft } from "../types/api";
export const scope = (
  user: Pick<Session, "restaurantId" | "branchId" | "employee">,
  kind: string,
) => JSON.stringify([user.restaurantId, user.branchId, user.employee, kind]);
export function validTender(amount: string, balance: string) {
  const money = /^(0|[1-9]\d{0,7})\.\d{2}$/;
  if (!money.test(amount) || !money.test(balance) || amount === "0.00")
    return false;
  return BigInt(amount.replace(".", "")) <= BigInt(balance.replace(".", ""));
}
export function matches(
  p: Payment,
  found: { id: string; amount: string; method: string; reference: string },
) {
  return (
    p.bill === found.id &&
    found.amount === p.amount &&
    found.method === p.method &&
    (p.reference ?? "") === found.reference
  );
}
export type Basket = Draft & {
  destination: string;
  names: string[];
  sent?: boolean;
};
export function payload({ destination, names, sent, ...draft }: Basket) {
  return draft;
}
export function affected(topic: string) {
  switch (topic) {
    case "menu":
      return ["menu", "catalog"];
    case "layout":
      return ["layout", "tables"];
    case "orders":
      return ["kitchen", "orders", "tables", "layout"];
    case "kitchen":
      return ["kitchen", "orders"];
    case "service":
      return ["orders", "tables"];
    case "payments":
      return ["bills", "receipts", "tables", "orders", "layout"];
    case "checkout":
      return ["bills", "orders", "tables", "layout"];
    case "connected":
      return ["kitchen", "orders", "tables", "bills", "receipts", "layout"];
    default:
      return [];
  }
}
