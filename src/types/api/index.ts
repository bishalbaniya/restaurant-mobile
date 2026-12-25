import type { paths } from "./schema";
type Result<T> = T extends {
  responses: { 200: { content: { "application/json": infer R } } };
}
  ? R
  : never;
type Input<T> = T extends {
  requestBody: { content: { "application/json": infer R } };
}
  ? R
  : never;
export type Session = Result<paths["/api/v2/session"]["post"]>;
export type Line = Result<paths["/api/v2/kitchen"]["get"]>[number];
export type Table = Result<paths["/api/v2/tables"]["get"]>[number];
export type Dish = Result<paths["/api/v2/menu"]["get"]>[number];
export type Round = Result<paths["/api/v2/orders"]["get"]>[number];
export type Bill = Result<paths["/api/v2/bills"]["get"]>[number];
export type Draft = Input<paths["/api/v2/orders"]["post"]>;
export type Payment = Input<paths["/api/v2/payments"]["post"]>;
export type TeamData = Result<paths["/api/v2/team"]["get"]>;
export type TeamCommand = Input<paths["/api/v2/team"]["post"]>;
export type Notices = Result<paths["/api/v2/notices"]["get"]>;
export type Settings = Result<paths["/api/v2/settings"]["get"]>;
export type LayoutData = Result<paths["/api/v2/layout"]["get"]>;
export type LayoutChange = Input<paths["/api/v2/layout"]["post"]>;
export type CatalogData = Result<paths["/api/v2/catalog"]["get"]>;
export type CatalogCommand = Input<paths["/api/v2/catalog"]["post"]>;
