import colors from "./colors.json";
import { StyleSheet } from "react-native";
export const green = colors.green;
const text = { color: colors.ink, fontFamily: "Geist", fontSize: 16 };
export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.paper, paddingHorizontal: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  heading: { ...text, fontSize: 28, letterSpacing: -1 },
  title: { ...text, fontSize: 20 },
  text,
  muted: { ...text, fontSize: 14, color: colors.muted },
  link: { ...text, color: green, paddingVertical: 15 },
  card: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 16,
    gap: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  button: {
    backgroundColor: green,
    borderRadius: 12,
    padding: 15,
    alignItems: "center",
  },
  label: { ...text, color: "white" },
  input: {
    ...text,
    borderColor: "#bccbc4",
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
    backgroundColor: "white",
  },
  error: { ...text, color: "#9f3919", paddingVertical: 8 },
});
