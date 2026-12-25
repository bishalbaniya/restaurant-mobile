import { useState } from "react";
import { Text, TextInput, ScrollView, View, Switch, Alert } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Session } from "../../api/core/client";
import type { CatalogData, CatalogCommand } from "../../types/api";
import { Action } from "../ui/Action";
import { s } from "../../theme/styles";
type Edit = Exclude<CatalogCommand, { action: "archive" | "removeGroup" }>;
function Field({
  name,
  value,
  set,
  numeric = false,
}: {
  name: string;
  value: string;
  set: (v: string) => void;
  numeric?: boolean;
}) {
  return (
    <View>
      <Text style={s.muted}>{name}</Text>
      <TextInput
        accessibilityLabel={name}
        style={s.input}
        value={value}
        onChangeText={set}
        keyboardType={numeric ? "decimal-pad" : "default"}
      />
    </View>
  );
}
export default function Catalog({ session }: { session: Session }) {
  const cache = useQueryClient();
  const [q, search] = useState(""),
    [offset, page] = useState(0),
    [category, select] = useState(""),
    [d, edit] = useState<Edit>(),
    [busy, wait] = useState(false),
    [error, show] = useState("");
  const query = useQuery({
    queryKey: ["catalog", session.branchId, q, offset, category],
    queryFn: () =>
      api<CatalogData>(
        "catalog?q=" +
          encodeURIComponent(q) +
          "&offset=" +
          offset +
          (category ? "&category=" + category : ""),
        session.token,
      ),
    placeholderData: (prev) => prev,
  });
  const categories = query.data?.categories ?? [];
  async function save(body: CatalogCommand) {
    if (busy) return;
    wait(true);
    show("");
    try {
      await api("catalog", session.token, body);
      edit(undefined);
      await Promise.all(
        ["menu", "catalog"].map((key) =>
          cache.invalidateQueries({ queryKey: [key] }),
        ),
      );
    } catch (e) {
      show(
        e instanceof Error && e.message === "409"
          ? "Dish changed or invalid choices. Reopen to check."
          : "Check the name, station, amount and your connection.",
      );
      void query.refetch();
    } finally {
      wait(false);
    }
  }
  function archive(command: CatalogCommand) {
    Alert.alert("Archive across all branches?", undefined, [
      { text: "Cancel" },
      { text: "Archive", style: "destructive", onPress: () => save(command) },
    ]);
  }
  return (
    <ScrollView
      key={d?.action ?? "list"}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 12, paddingBottom: 22 }}
    >
      {d ? (
        <>
          <View style={s.row}>
            <Text style={s.title}>
              {d.action === "local"
                ? session.branch
                : d.action === "group"
                  ? "Variants and extras"
                  : d.action === "category"
                    ? "Category"
                    : "Dish · all branches"}
            </Text>
            <Text
              style={s.link}
              onPress={() => {
                edit(undefined);
                show("");
              }}
            >
              Cancel
            </Text>
          </View>
          {d.action !== "local" && (
            <Field
              name="Name"
              value={d.name}
              set={(name) => edit({ ...d, name })}
            />
          )}
          {d.action === "category" ? (
            <Field
              name="Display order"
              numeric
              value={String(d.position)}
              set={(v) => edit({ ...d, position: +v })}
            />
          ) : d.action === "group" ? (
            <>
              <View style={s.row}>
                <Text style={s.text}>Require a choice</Text>
                <Switch
                  value={d.required}
                  onValueChange={(required) => edit({ ...d, required })}
                />
              </View>
              <Field
                name="Maximum selections"
                numeric
                value={String(d.max)}
                set={(v) => edit({ ...d, max: +v })}
              />
              {d.options.map((o, n) => (
                <View key={n} style={s.card}>
                  {(["name", "price"] as const).map((k) => (
                    <Field
                      key={k}
                      name={k === "name" ? "Option" : "Extra price"}
                      numeric={k === "price"}
                      value={o[k]}
                      set={(v) =>
                        edit({
                          ...d,
                          options: d.options.map((item, index) =>
                            index === n ? { ...item, [k]: v } : item,
                          ),
                        })
                      }
                    />
                  ))}
                  {n > 0 && (
                    <Text
                      style={s.link}
                      onPress={() =>
                        edit({
                          ...d,
                          options: d.options.filter((_, index) => index !== n),
                        })
                      }
                    >
                      Remove
                    </Text>
                  )}
                </View>
              ))}
              <Text
                style={s.link}
                onPress={() =>
                  edit({
                    ...d,
                    options: [...d.options, { name: "", price: "0.00" }],
                  })
                }
              >
                Add option
              </Text>
            </>
          ) : (
            <>
              {d.action === "dish" ? (
                <>
                  <Text style={s.muted}>Category</Text>
                  {categories.map((c) => (
                    <Text
                      key={c.id}
                      style={s.link}
                      onPress={() => edit({ ...d, category: c.id })}
                    >
                      {c.id === d.category ? "✓ " : ""}
                      {c.name}
                    </Text>
                  ))}
                  <Field
                    name="Description"
                    value={d.description}
                    set={(description) => edit({ ...d, description })}
                  />
                </>
              ) : (
                <Text style={s.muted}>
                  Blank price or station inherits the shared value.
                </Text>
              )}
              <Field
                name="Price"
                numeric
                value={d.price ?? ""}
                set={(v) =>
                  edit(
                    d.action === "local"
                      ? { ...d, price: v || null }
                      : { ...d, price: v },
                  )
                }
              />
              <Field
                name="Station"
                value={d.station}
                set={(station) => edit({ ...d, station })}
              />
              <View style={s.row}>
                <Text style={s.text}>Available</Text>
                <Switch
                  value={d.available}
                  onValueChange={(available) => edit({ ...d, available })}
                />
              </View>
            </>
          )}
          {!!error && <Text style={s.error}>{error}</Text>}
          <Action
            title="Save changes"
            disabled={busy}
            onPress={() => save(d)}
          />
        </>
      ) : (
        <>
          {session.owner && (
            <View style={s.row}>
              <Text
                style={s.link}
                onPress={() =>
                  edit({
                    action: "category",
                    name: "",
                    position: categories.length,
                  })
                }
              >
                New category
              </Text>
              {!!categories.length && (
                <Action
                  title="New dish"
                  onPress={() =>
                    edit({
                      action: "dish",
                      name: "",
                      category: category || categories[0].id,
                      price: "",
                      station: "kitchen",
                      description: "",
                      available: true,
                    })
                  }
                />
              )}
            </View>
          )}
          <TextInput
            style={s.input}
            placeholder="Search dishes"
            maxLength={100}
            value={q}
            onChangeText={(v) => {
              search(v);
              page(0);
            }}
          />
          <ScrollView horizontal contentContainerStyle={{ gap: 16 }}>
            {[{ id: "", name: "All" }, ...categories].map((c) => (
              <Text
                style={s.link}
                key={c.id}
                onPress={() => {
                  select(c.id);
                  page(0);
                }}
              >
                {c.id === category ? "✓ " : ""}
                {c.name}
              </Text>
            ))}
          </ScrollView>
          {session.owner &&
            categories
              .filter((c) => c.id === category)
              .map((c) => (
                <Text
                  key={c.id}
                  style={s.link}
                  onPress={() => edit({ action: "category", ...c })}
                >
                  Edit category
                </Text>
              ))}
          {!!error && <Text style={s.error}>{error}</Text>}
          {query.isError ? (
            <Text style={s.link} onPress={() => query.refetch()}>
              Retry
            </Text>
          ) : query.isPending ? (
            <Text style={s.muted}>Loading…</Text>
          ) : !query.data?.items.length ? (
            <Text style={s.muted}>No dishes found</Text>
          ) : null}
          {query.data?.items.map((i) => {
            const { local, groups, ...dish } = i;
            const override = {
              action: "local" as const,
              id: i.id,
              revision: i.revision,
              ...local,
            };
            return (
              <View key={i.id} style={s.card}>
                <Text style={s.title}>
                  {i.name} · {local.price ?? i.price}
                </Text>
                <Text style={s.muted}>
                  {local.station || i.station} ·{" "}
                  {!i.available
                    ? "Unavailable across branches"
                    : local.available
                      ? "Available"
                      : "Sold out"}
                </Text>
                <View style={s.row}>
                  <Text style={s.link} onPress={() => edit(override)}>
                    Branch settings
                  </Text>
                  <Text
                    style={s.link}
                    disabled={!i.available || busy}
                    onPress={() =>
                      save({ ...override, available: !local.available })
                    }
                  >
                    {local.available ? "Mark sold out" : "Restore"}
                  </Text>
                </View>
                {session.owner && (
                  <>
                    <View style={s.row}>
                      <Text
                        style={s.link}
                        onPress={() => edit({ action: "dish", ...dish })}
                      >
                        Edit dish
                      </Text>
                      <Text
                        style={s.link}
                        onPress={() =>
                          archive({
                            action: "archive",
                            id: i.id,
                            revision: i.revision,
                          })
                        }
                      >
                        Archive
                      </Text>
                    </View>
                    {groups.map((g) => (
                      <View key={g.id}>
                        <Text style={s.text}>
                          {g.name} · {g.options.map((o) => o.name).join(", ")}
                        </Text>
                        <Text
                          style={s.link}
                          onPress={() =>
                            archive({
                              action: "removeGroup",
                              id: i.id,
                              revision: i.revision,
                              group: g.id,
                            })
                          }
                        >
                          Archive group
                        </Text>
                      </View>
                    ))}
                    <Text
                      style={s.link}
                      onPress={() =>
                        edit({
                          action: "group",
                          id: i.id,
                          revision: i.revision,
                          name: "",
                          required: false,
                          max: 1,
                          options: [{ name: "", price: "0.00" }],
                        })
                      }
                    >
                      Add variants or extras
                    </Text>
                  </>
                )}
              </View>
            );
          })}
          <View style={s.row}>
            {offset > 0 && (
              <Text style={s.link} onPress={() => page(offset - 30)}>
                Previous
              </Text>
            )}
            {query.data?.more && (
              <Text style={s.link} onPress={() => page(offset + 30)}>
                Next
              </Text>
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
}
