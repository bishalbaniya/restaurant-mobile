import { createContext } from "react";
export const Accent = createContext("#17634e");
import colors from "./colors.json";
import { StyleSheet } from "react-native";
export const green = colors.green;
const text = { color: colors.ink, fontFamily: "Geist", fontSize: 16 };
const semibold = { ...text, fontFamily: "GeistSemibold" };
export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper, paddingHorizontal: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  heading: { ...semibold, fontSize: 28, letterSpacing: -1 },
  title: { ...semibold, fontSize: 18, letterSpacing: -0.35 },
  text,
  muted: { ...text, fontSize: 14, color: colors.muted },
  link: { ...semibold, color: green, paddingVertical: 15 },
  wordmark: { ...semibold, color: green, letterSpacing: -0.5 },
  auth: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 20,
    gap: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 1,
    borderColor: colors.line,
    paddingVertical: 8,
    marginBottom: 16,
  },
  headerIdentity: { flex: 1, gap: 2 },
  signOut: {
    ...semibold,
    color: colors.muted,
    fontSize: 14,
    paddingVertical: 14,
  },
  nav: { borderTopWidth: 1, borderColor: colors.line, paddingVertical: 6 },
  navItems: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  navButton: {
    flexGrow: 1,
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
    borderRadius: 8,
  },
  selected: { backgroundColor: "#edf1f9" },
  navLabel: { ...semibold, color: colors.muted, fontSize: 14 },
  selectedLabel: { color: green },
  card: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    gap: 8,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.line,
  },
  button: {
    backgroundColor: green,
    borderRadius: 8,
    padding: 12,
    minHeight: 46,
    justifyContent: "center",
    alignItems: "center",
  },
  secondaryButton: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: colors.line,
  },
  label: { ...semibold, color: "white", textAlign: "center" },
  input: {
    ...text,
    borderColor: "#c6ccd6",
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    backgroundColor: "white",
  },
  error: { ...text, color: "#b22538", paddingVertical: 8 },
});
