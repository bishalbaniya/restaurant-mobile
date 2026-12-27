import { useState } from "react";
import { Image, Modal, Pressable, Text, View } from "react-native";
import type { Session } from "../../types/api";
import { s } from "../../theme/styles";

export function WorkspaceHeader({
  session,
  exit,
}: {
  session: Session;
  exit: () => void;
}) {
  const [open, show] = useState(false);
  return (
    <View style={[s.header, { borderColor: session.color }]}>
      {!!session.logo && (
        <Image
          source={{ uri: session.logo }}
          style={{ width: 40, height: 40, borderRadius: 9 }}
        />
      )}
      <View style={s.headerIdentity}>
        <Text numberOfLines={1} style={s.title}>
          {session.restaurant}
        </Text>
        {!!session.branch && (
          <Text numberOfLines={1} style={s.muted}>
            {[session.branch, session.pan && "PAN " + session.pan]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        )}
      </View>
      {!!session.qr && (
        <>
          <Text
            style={[s.link, { color: session.color }]}
            onPress={() => show(true)}
          >
            QR
          </Text>
          <Modal visible={open} transparent onRequestClose={() => show(false)}>
            <Pressable
              accessibilityLabel="Close QR"
              onPress={() => show(false)}
              style={{
                flex: 1,
                backgroundColor: "#182e2790",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Image
                resizeMode="contain"
                style={{
                  width: "90%",
                  aspectRatio: 1,
                  backgroundColor: "white",
                }}
                source={{ uri: session.qr }}
              />
            </Pressable>
          </Modal>
        </>
      )}
      <Pressable accessibilityRole="button" onPress={exit}>
        <Text style={s.signOut}>Sign out</Text>
      </Pressable>
    </View>
  );
}
