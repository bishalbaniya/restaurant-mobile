import { StatusBar } from "expo-status-bar";
import { Slot } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Geist_600SemiBold } from "@expo-google-fonts/geist/600SemiBold";
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
export default function Layout() {
  const [loaded, error] = useFonts({ Geist: Geist_600SemiBold });
  if (!loaded && !error) return null;
  return (
    <QueryClientProvider client={client}>
      <StatusBar style="dark" />
      <Slot />
    </QueryClientProvider>
  );
}
