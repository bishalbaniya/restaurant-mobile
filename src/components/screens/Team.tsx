import { useState } from "react";
import {
  Alert,
  Modal,
  ScrollView,
  Text,
  TextInput,
  View,
  Pressable,
  Switch,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session, TeamCommand, TeamData } from "../../types/api";
import { api } from "../../api/core/client";
import { s } from "../../theme/styles";
import { Action } from "../ui/Action";
type Update =
  TeamCommand | { kind: "remove"; target: "branch" | "staff"; id: string };
type Member = TeamData["staff"][number];
type Branch = TeamData["branches"][number];
type Editor =
  { kind: "staff"; member?: Member } | { kind: "branch"; branch?: Branch };
export function Team({
  session,
  exit,
}: {
  session: Session;
  exit: () => void;
}) {
  const [self, own] = useState(false);
  const client = useQueryClient();
  const [offset, page] = useState(0),
    [q, search] = useState(""),
    [branches, sites] = useState(false),
    [editor, edit] = useState<Editor | null>(null);
  const query = useQuery({
    queryKey: ["team", session.restaurantId, q, offset],
    queryFn: () =>
      api<TeamData>(
        "team?q=" + encodeURIComponent(q) + "&offset=" + offset,
        session.token,
      ),
    placeholderData: (prev) => prev,
  });
  const data = query.data;
  if (!data)
    return (
      <Text style={s.link} onPress={() => query.refetch()}>
        {query.isError ? "Couldn’t load team. Retry" : "Loading team…"}
      </Text>
    );
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1 }}>
      <View style={s.row}>
        <Text style={s.link} onPress={() => sites(!branches)}>
          {branches ? "View employees" : "View branches"}
        </Text>
        <Action
          title={branches ? "Add branch" : "Add employee"}
          onPress={() =>
            edit(branches ? { kind: "branch" } : { kind: "staff" })
          }
        />
      </View>
      {query.isError && (
        <Text style={s.error} onPress={() => query.refetch()}>
          Refresh failed. Retry
        </Text>
      )}
      {branches ? (
        data.branches.map((branch) => (
          <Pressable
            key={branch.id}
            style={s.card}
            onPress={() => edit({ kind: "branch", branch })}
          >
            <Text style={s.title}>{branch.name}</Text>
            <Text style={s.muted}>
              {[branch.address, branch.phone].filter(Boolean).join(" · ") ||
                "Edit contact details"}
            </Text>
          </Pressable>
        ))
      ) : (
        <>
          <TextInput
            style={[s.input, { marginVertical: 12 }]}
            placeholder="Search usernames"
            value={q}
            autoCapitalize="none"
            maxLength={80}
            onChangeText={(v) => {
              search(v);
              page(0);
            }}
          />
          {!data.staff.length && (
            <Text style={s.muted}>No matching employees</Text>
          )}
          {data.staff.map((member) => (
            <Pressable
              key={member.id}
              style={s.card}

              onPress={() =>
                member.id === session.employee
                  ? own(true)
                  : edit({ kind: "staff", member })
              }
            >
              <Text style={s.title}>
                {member.username}
                {member.id === session.employee ? " · You" : ""}
              </Text>
              <Text style={s.muted}>
                {member.role} ·{" "}
                {member.branch
                  ? (data.branches.find((b) => b.id === member.branch)?.name ??
                    "Inactive branch")
                  : "All branches"}
                {!member.active
                  ? " · Disabled"
                  : member.temporary
                    ? " · Password change due"
                    : ""}
              </Text>
            </Pressable>
          ))}
          <View style={s.row}>
            {offset > 0 && (
              <Text style={s.link} onPress={() => page(offset - 25)}>
                Previous
              </Text>
            )}
            {data.more && (
              <Text style={s.link} onPress={() => page(offset + 25)}>
                Next
              </Text>
            )}
          </View>
        </>
      )}
      {self && (
        <MyAccount session={session} close={() => own(false)} exit={exit} />
      )}
      {editor && (
        <Edit
          editor={editor}
          branches={data.branches}
          close={() => edit(null)}
          save={async (command) => {
            if ("target" in command)
              await api("dining", session.token, command);
            else
              await api(
                "team",
                session.token,
                command.action === "create" || command.action === "reset"
                  ? { ...command, direct: true }
                  : command,
              );
            edit(null);
            page(0);
            search("");
            await client.invalidateQueries({ queryKey: ["team"] });
          }}
        />
      )}
    </ScrollView>
  );
}
function Edit({
  editor,
  branches,
  save,
  close,
}: {
  editor: Editor;
  branches: Branch[];
  save: (c: Update) => Promise<void>;
  close: () => void;
}) {
  const member = editor.kind === "staff" ? editor.member : undefined,
    site = editor.kind === "branch" ? editor.branch : undefined;
  const [name, rename] = useState(member?.username ?? site?.name ?? ""),
    [phone, contact] = useState(site?.phone ?? ""),
    [address, locate] = useState(site?.address ?? "");
  const [role, assign] = useState<Member["role"]>(member?.role ?? "waiter"),
    [branch, choose] = useState(member?.branch ?? branches[0]?.id),
    [wide, allowAll] = useState(
      member?.role === "admin" && member.branch === null,
    ),
    [active, enable] = useState(member?.active ?? true);
  const [password, pass] = useState(""),
    [busy, wait] = useState(false),
    [error, show] = useState("");
  async function send(command: Update) {
    if (busy) return;
    if (
      "password" in command &&
      command.password &&
      command.password.trim().length < 8
    )
      return show("Use at least 8 characters.");
    wait(true);
    show("");
    try {
      await save(command);
    } catch (e) {
      show(
        e instanceof Error && e.message === "409"
          ? "Name in use or record changed. Reopen the latest details."
          : "Couldn’t confirm the change. Refresh the team before retrying.",
      );
      wait(false);
    }
  }
  function confirm(command: Update) {
    Alert.alert(
      "Confirm employee change",
      "This will sign the employee out on all devices.",
      [
        { text: "Cancel" },
        {
          text: "Continue",
          style: "destructive",
          onPress: () => void send(command),
        },
      ],
      { cancelable: true },
    );
  }
  function submit() {
    if (!name.trim()) return show("Enter a name.");
    if (editor.kind === "branch")
      return send({
        action: "branch",
        id: site?.id,
        revision: site?.revision,
        name,
        address,
        phone,
      });
    const fields = {
      username: name,
      role,
      branch: role === "admin" && wide ? null : branch,
    };
    if (member)
      return confirm({
        ...fields,
        action: "edit",
        active,
        id: member.id,
        version: member.version,
      });
    return send({ ...fields, action: "create", password });
  }
  return (
    <Modal visible onRequestClose={() => !busy && close()}>
      <SafeAreaView style={s.page}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 14, paddingBottom: 28 }}
        >
          <View style={s.row}>
            <Text style={s.title}>
              {member || site ? "Edit" : "New"}{" "}
              {editor.kind === "branch" ? "branch" : "employee"}
            </Text>
            <Text style={s.link} disabled={busy} onPress={close}>
              Cancel
            </Text>
          </View>
          <TextInput
            style={s.input}
            value={name}
            onChangeText={rename}
            autoCapitalize="none"
            placeholder={editor.kind === "branch" ? "Branch name" : "Username"}
          />
          {editor.kind === "branch" ? (
            <>
              <TextInput
                style={s.input}
                value={address}
                onChangeText={locate}
                placeholder="Address"
              />
              <TextInput
                style={s.input}
                value={phone}
                onChangeText={contact}
                keyboardType="phone-pad"
                placeholder="Phone"
                maxLength={30}
              />
            </>
          ) : (
            <>
              <Text style={s.title}>Role</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {(
                  ["waiter", "kitchen", "cashier", "manager", "admin"] as const
                ).map((r) => (
                  <Text
                    key={r}
                    style={role === r ? s.button : s.input}
                    onPress={() => assign(r)}
                  >
                    <Text style={role === r ? s.label : s.text}>{r}</Text>
                  </Text>
                ))}
              </View>
              {role === "admin" && (
                <View style={s.row}>
                  <Text style={[s.text, { flex: 1 }]}>
                    Manage all branches and employees
                  </Text>
                  <Switch value={wide} onValueChange={allowAll} />
                </View>
              )}
              {role === "admin" && wide ? (
                <Text style={s.error}>
                  Full administrator access to all branches and employee
                  accounts.
                </Text>
              ) : (
                <>
                  <Text style={s.title}>Branch</Text>
                  {branches.map((b) => (
                    <Text
                      key={b.id}
                      style={s.link}
                      onPress={() => choose(b.id)}
                    >
                      {branch === b.id ? "✓ " : ""}
                      {b.name}
                    </Text>
                  ))}
                </>
              )}
              {member ? (
                <View style={s.row}>
                  <Text style={s.text}>Active account</Text>
                  <Switch value={active} onValueChange={enable} />
                </View>
              ) : (
                <TextInput
                  style={s.input}
                  placeholder="Password · 8+ characters"
                  secureTextEntry
                  value={password}
                  onChangeText={pass}
                />
              )}
            </>
          )}
          <Action title="Save changes" disabled={busy} onPress={submit} />
          {member && (
            <>
              <Text style={s.title}>Account security</Text>
              <Action
                title="Revoke all sessions"
                disabled={busy}
                onPress={() =>
                  confirm({
                    action: "revoke",
                    id: member.id,
                    version: member.version,
                  })
                }
              />
              <TextInput
                style={s.input}
                placeholder="Password · 8+ characters"
                secureTextEntry
                value={password}
                onChangeText={pass}
              />
              <Action
                title="Reset password"
                disabled={busy}
                onPress={() =>
                  confirm({
                    action: "reset",
                    id: member.id,
                    version: member.version,
                    password,
                  })
                }
              />
            </>
          )}
          {(member || site) && (
            <Action
              title={member ? "Remove employee" : "Remove branch"}
              secondary
              disabled={busy}
              onPress={() =>
                Alert.alert(
                  "Remove " + name + "?",
                  "Finish open orders and move staff before removing a branch.",
                  [
                    { text: "Cancel" },
                    {
                      text: "Remove",
                      style: "destructive",
                      onPress: () =>
                        send({
                          kind: "remove",
                          target: member ? "staff" : "branch",
                          id: (member || site)!.id,
                        }),
                    },
                  ],
                  { cancelable: true },
                )
              }
            />
          )}
          {!!error && <Text style={s.error}>{error}</Text>}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function MyAccount({
  session,
  exit,
  close,
}: {
  session: Session;
  exit: () => void;
  close: () => void;
}) {
  const [username, rename] = useState(session.username),
    [current, verify] = useState(""),
    [password, change] = useState("");
  const [busy, wait] = useState(false),
    [error, show] = useState("");
  async function save() {
    wait(true);
    try {
      await api("team", session.token, {
        action: "self",
        username,
        current,
        password: password || undefined,
      });
      exit();
    } catch {
      show("Check your username, current password and connection.");
      wait(false);
    }
  }
  return (
    <Modal visible onRequestClose={() => !busy && close()}>
      <SafeAreaView style={s.page}>
        <ScrollView
          contentContainerStyle={{ gap: 12, paddingVertical: 20 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={s.heading}>My account</Text>
          <Text style={s.muted}>Username</Text>
          <TextInput
            style={s.input}
            value={username}
            onChangeText={rename}
            autoCapitalize="none"
          />
          <Text style={s.muted}>Current password</Text>
          <TextInput
            style={s.input}
            secureTextEntry
            value={current}
            onChangeText={verify}
          />
          <Text style={s.muted}>New password (optional, 8+ characters)</Text>
          <TextInput
            style={s.input}
            secureTextEntry
            value={password}
            onChangeText={change}
          />
          {!!error && <Text style={s.error}>{error}</Text>}
          <Action
            title="Save and sign out"
            disabled={
              busy ||
              !username.trim() ||
              !current ||
              (!!password && password.trim().length < 8)
            }
            onPress={save}
          />
          <Action title="Cancel" secondary disabled={busy} onPress={close} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
