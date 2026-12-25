export const origin =
  process.env.EXPO_PUBLIC_API_ORIGIN || (__DEV__ ? "http://10.0.2.2:3309" : "");
export type { Session, Line } from "../../types/api";
export async function api<T>(
  path: string,
  token?: string,
  body?: object,
  method = body ? "POST" : "GET",
): Promise<T> {
  if (!__DEV__ && !origin.startsWith("https://"))
    throw Error("Invalid server configuration");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(origin + "/api/v2/" + path, {
      method,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw Error(String(response.status));
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}
