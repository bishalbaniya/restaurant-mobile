import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import httpProxy from "http-proxy";
import { homedir } from "node:os";
import { mkdirSync, existsSync } from "node:fs";
const cache = resolve(
  homedir(),
  ".cache",
  "restaurant-metro",
  process.versions.node,
);
mkdirSync(cache, { recursive: true });
process.env.TMPDIR = cache;
process.env.TEMP = cache;
process.env.TMP = cache;
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

// Use a single LAN address for Metro assets, staff requests and live updates.
const hosts = Object.entries(networkInterfaces())
  .filter(([name]) => !name.match(/^(docker|br-|veth|tun|tailscale)/))
  .flatMap(([, list]) => list)
  .filter(
    (i) =>
      i.family === "IPv4" &&
      !i.internal &&
      /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
  );
const host = process.env.PHONE_HOST || hosts[0]?.address;
if (!hosts.some((i) => i.address === host))
  throw Error(
    "Connect to a private Wi-Fi network or set PHONE_HOST to its IPv4 address.",
  );
const port = Number(process.env.PHONE_PORT || 3000);
const args = process.argv.slice(2);
const portIndex = args.indexOf("--port");
const metroPort = Number(
  portIndex >= 0
    ? args.splice(portIndex, 2)[1]
    : process.env.PHONE_METRO_PORT || 8085,
);
if (!Number.isInteger(metroPort) || metroPort === port)
  throw Error("Choose a separate Metro port, for example --port 8085.");
const origin = "http://" + host + ":" + port;
const api = "http://127.0.0.1:" + Number(process.env.PHONE_API_PORT || 3309);
const metro = "http://localhost:" + metroPort;
const proxy = httpProxy.createProxyServer({ changeOrigin: true });
proxy.on("error", (_, req, res) => {
  if (typeof res.writeHead !== "function" || res.headersSent)
    return res.destroy();
  res.writeHead(502);
  res.end("Local service unavailable");
});
function target(req) {
  const path = req.url.split("?")[0];
  if (!path.startsWith("/") || path.startsWith("//")) return;
  if (!path.startsWith("/api/")) return metro;
  if (
    !path.startsWith("/api/v2/") ||
    path.includes("%") ||
    path.includes("\\") ||
    path.includes("..") ||
    /^\/api\/v2\/(platform|browser)/.test(path)
  )
    return;
  delete req.headers.cookie;
  return api;
}
const server = createServer((req, res) => {
  const dest = target(req);
  if (!dest) {
    res.writeHead(404);
    res.end();
    return;
  }
  proxy.web(req, res, { target: dest });
});
server.on("upgrade", (req, socket, head) => {
  const dest = target(req);
  if (!dest) return socket.destroy();
  proxy.ws(req, socket, head, { target: dest });
});
server.listen(port, host, () => {
  console.log(
    "Expo Go: exp://" +
      host +
      ":" +
      port +
      "\nAPI check: " +
      origin +
      "/api/v2/health",
  );
  const child = spawn(
    process.execPath,
    [
      resolve("node_modules/expo/bin/cli"),
      "start",
      "--go",
      "--localhost",
      "--port",
      String(metroPort),
      ...args,
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        EXPO_PACKAGER_PROXY_URL: origin,
        EXPO_PUBLIC_API_ORIGIN: origin,
      },
    },
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => child.kill(signal));
  child.on("exit", (code) => process.exit(code ?? 0));
});
