import BranchTools from "./BranchTools";
import { useEffect, useState } from "react";
import {
  Alert,
  BackHandler,
  ScrollView,
  Text,
  TextInput,
  View,
  Pressable,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Session } from "../../api/core/client";
import {
  organize,
  detail,
  type Tab,
  initial,
  formFields,
  editValue,
  command,
  type Entry,
  type Inventory,
  type Section,
} from "../../utils/dining";
import { s } from "../../theme/styles";
import { Action } from "../ui/Action";
export function Manage({
  session,
  refresh,
}: {
  session: Session;
  refresh: () => Promise<void>;
}) {
  const [tab, switchTab] = useState<Tab>("Menu");
  const [search, find] = useState("");
  const [branchId, selectBranch] = useState(session.branchId);
  const [kind, choose] = useState<Section>("menu");
  const [row, edit] = useState<Entry>();
  const [error, show] = useState("");
  const [busy, wait] = useState(false);
  const client = useQueryClient();
  const q = useQuery({
    queryKey: ["dining", session.restaurantId],
    queryFn: () => api<Inventory>("dining", session.token),
  });
  const [tools, setTools] = useState(false);
  const data = q.data;
  useEffect(() => {
    if (!row) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!busy) edit(undefined);
      return true;
    });
    return () => sub.remove();
  }, [row, busy]);
  async function save(body: object) {
    wait(true);
    show("");
    try {
      await api("dining", session.token, body);
      await client.invalidateQueries();
      edit(undefined);
      if (kind === "profile") await refresh();
    } catch (e) {
      show(
        e instanceof Error && e.message === "409"
          ? "Name in use or record still in use. Check its contents and active orders."
          : "Could not save. Check the fields and connection.",
      );
    } finally {
      wait(false);
    }
  }
  if (tools)
    return (
      <>
        <Text
          style={s.link}
          onPress={() => {
            setTools(false);
            void q.refetch();
          }}
        >
          Back to Manage
        </Text>
        <BranchTools session={session} refresh={refresh} />
      </>
    );
  if (!data)
    return (
      <Text style={s.link} onPress={() => q.refetch()}>
        {q.isError ? "Tap to retry" : "Loading…"}
      </Text>
    );
  const branch = data.branch.find((b) => b.id === branchId) ?? data.branch[0];
  const { blocks, rootKind, groupKind, itemKind } = organize(
    data,
    tab,
    branch?.id ?? "",
    search,
  );
  function open(section: Section, entry: Entry) {
    choose(section);
    edit(entry);
    show("");
  }
  return (
    <ScrollView
      key={row ? "editor" : "list"}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 12, paddingBottom: 24 }}
    >
      {row ? (
        <>
          <Text style={s.title}>
            {kind === "profile"
              ? "Restaurant details"
              : (row.id ? "Edit " : "Add ") + kind}
          </Text>
          {formFields(data, kind, row).map(({ key, label, options }) => (
            <View key={key} style={{ gap: 6 }}>
              <Text style={[s.muted, { textTransform: "capitalize" }]}>
                {label}
              </Text>
              {options ? (
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}
                >
                  {!options.length && (
                    <Text style={s.error}>Create a {label} first.</Text>
                  )}
                  {options.map(([value, text]) => (
                    <Pressable
                      key={value}
                      style={[
                        s.navButton,
                        String(row[key] ?? "") === value && s.selected,
                      ]}
                      onPress={() => edit(editValue(row, key, value))}
                    >
                      <Text style={s.navLabel}>{text}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <TextInput
                  style={s.input}
                  autoCapitalize="none"
                  value={String(row[key] ?? "")}
                  onChangeText={(v) => edit(editValue(row, key, v))}
                />
              )}
            </View>
          ))}
          {!!error && <Text style={s.error}>{error}</Text>}
          <Action
            title="Save changes"
            disabled={busy}
            onPress={() => save(command(kind, row))}
          />
          <Action
            title="Cancel"
            secondary
            disabled={busy}
            onPress={() => edit(undefined)}
          />
          {row.id && kind !== "profile" && (
            <Text
              style={s.error}
              onPress={() =>
                !busy &&
                Alert.alert(
                  "Remove " + row.name + "?",
                  undefined,
                  [
                    { text: "Cancel" },
                    {
                      text: "Remove",
                      style: "destructive",
                      onPress: () =>
                        save({ kind: "remove", target: kind, id: row.id }),
                    },
                  ],
                  { cancelable: true },
                )
              }
            >
              Remove {kind}
            </Text>
          )}
        </>
      ) : (
        <>
          <View style={s.row}>
            {(["Menu", "Restaurant"] as const).map((t) => (
              <Pressable
                key={t}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t }}
                style={[
                  s.navButton,
                  tab === t && { backgroundColor: session.color },
                ]}
                onPress={() => {
                  switchTab(t);
                  find("");
                }}
              >
                <Text style={[s.navLabel, tab === t && { color: "white" }]}>
                  {t}
                </Text>
              </Pressable>
            ))}
          </View>
          {tab === "Restaurant" && (
            <>
              <Pressable
                style={s.card}
                onPress={() => open("profile", data.profile[0])}
              >
                <Text style={s.title}>{data.profile[0].name}</Text>
                <Text style={s.muted}>Edit details, logo, PAN and QR</Text>
              </Pressable>
              {data.branch.length > 1 && (
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}
                >
                  {data.branch.map((b) => (
                    <Pressable
                      key={b.id}
                      style={[s.navButton, branch?.id === b.id && s.selected]}
                      onPress={() => {
                        selectBranch(b.id!);
                        find("");
                      }}
                    >
                      <Text style={s.navLabel}>{b.name}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </>
          )}
          <TextInput
            style={s.input}
            placeholder={
              tab === "Menu"
                ? "Find a dish or category"
                : "Find a floor, room or table"
            }
            value={search}
            onChangeText={find}
          />
          {blocks.map(({ root, groups }) => (
            <View style={s.card} key={rootKind + root.id}>
              <View style={s.row}>
                <Text style={[s.title, { flex: 1 }]}>{root.name}</Text>
                <Text
                  style={[s.link, { color: session.color }]}
                  onPress={() => open(rootKind, root)}
                >
                  Edit
                </Text>
              </View>
              {groups.map(({ entry, name, items, create }) => (
                <View
                  key={entry?.id ?? "open"}
                  style={{
                    gap: 6,
                    borderTopWidth: 1,
                    borderColor: "#dce4df",
                    paddingTop: 8,
                  }}
                >
                  <View style={s.row}>
                    <Text style={[s.text, { flex: 1 }]}>{name}</Text>
                    {entry && (
                      <Text
                        style={[s.link, { color: session.color }]}
                        onPress={() => open(groupKind, entry)}
                      >
                        Edit
                      </Text>
                    )}
                  </View>
                  {items.map((item) => (
                    <Pressable
                      key={item.id}
                      style={[s.row, { minHeight: 44 }]}
                      onPress={() => open(itemKind, item)}
                    >
                      <Text style={[s.text, { flex: 1 }]}>{item.name}</Text>
                      <Text style={s.muted}>{detail(item)}</Text>
                    </Pressable>
                  ))}
                  <Action
                    title={"Add " + itemKind}
                    onPress={() => open(itemKind, create)}
                  />
                </View>
              ))}
              <Action
                secondary
                title={"Add " + groupKind}
                onPress={() => open(groupKind, initial(groupKind, root.id))}
              />
            </View>
          ))}
          {!blocks.length && (
            <Text style={s.muted}>
              {search
                ? "No matches"
                : tab === "Menu"
                  ? "Add your first menu to get started."
                  : "Add a floor to start arranging tables."}
            </Text>
          )}
          <Action
            secondary
            title={"Add " + rootKind}
            onPress={() =>
              open(
                rootKind,
                initial(
                  rootKind,
                  tab === "Restaurant" ? branch?.id : undefined,
                ),
              )
            }
          />
          {tab === "Restaurant" && (
            <Action
              secondary
              title="Branch tools"
              onPress={() => setTools(true)}
            />
          )}
        </>
      )}
    </ScrollView>
  );
}
