import { test, expect } from "bun:test";
import {
  scope,
  validTender,
  matches,
  affected,
  payload,
} from "../src/utils/service";
test("offline keys isolate restaurant, employee and branch", () => {
  const a = { restaurantId: "2", employee: "14", branchId: "4" };
  const keys = [
    a,
    { ...a, employee: "12" },
    { ...a, restaurantId: "1" },
    { ...a, branchId: "2" },
  ].map((u) => scope(u, "draft"));
  expect(new Set(keys).size).toBe(4);
});
test("no rounding or automatic verification", () => {
  for (const value of ["0.00", "1e2", "-1.00", "2.001", "2.01", "NaN"])
    expect(validTender(value, "2.00")).toBe(false);
  expect(validTender("1.99", "2.00")).toBe(true);
  const request = {
    amount: "1.00",
    expectedBalance: "2.00",
    bill: "6",
    requestId: "id",
    method: "cash" as const,
  };
  expect(
    matches(request, {
      id: "9",
      amount: "1.00",
      method: "cash",
      reference: "",
    }),
  ).toBe(false);
});
test("draft metadata stays local and operational events skip menu reloads", () => {
  expect(
    payload({
      destination: "Bar",
      kind: "takeaway",
      names: [],
      requestId: "test",
      items: [],
      sent: true,
    }),
  ).toEqual({ kind: "takeaway", items: [], requestId: "test" });
  expect(affected("orders")).not.toContain("menu");
});
