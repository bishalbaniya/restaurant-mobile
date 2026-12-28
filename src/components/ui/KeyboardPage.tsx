import { KeyboardAvoidingView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ReactNode } from "react";
import { s } from "../../theme/styles";

// Measure the remaining overlap after Android resizes each window (including modals).
export function KeyboardPage({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <SafeAreaView style={s.page}>{children}</SafeAreaView>
    </KeyboardAvoidingView>
  );
}
