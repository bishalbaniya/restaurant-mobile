import Feather from "@expo/vector-icons/Feather";
import { StatusBar } from "expo-status-bar";
import { Slot } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Geist_400Regular } from "@expo-google-fonts/geist/400Regular";
import { Geist_600SemiBold } from "@expo-google-fonts/geist/600SemiBold";
import { enableScreens } from "react-native-screens";

// This single-route app manages the service screens and Back actions itself.
enableScreens(false);
const client = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});
export default function Layout() {
  const [loaded, error] = useFonts({
    ...Feather.font,
    Geist: Geist_400Regular,
    GeistSemibold: Geist_600SemiBold,
  });
  if (!loaded && !error) return null;
  return (
    <QueryClientProvider client={client}>
      <StatusBar style="dark" />
      <Slot />
    </QueryClientProvider>
  );
}
