// Global setup for live tests: build, migrate a throwaway local D1, start `wrangler pages dev`,
// and capture its log so tests can check what the server writes.
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, appendFileSync } from "node:fs";

export const PORT = 8799;
export const LOG = ".wrangler/live-test/server.log";
const STATE = ".wrangler/live-test/state";
let server: ChildProcess | undefined;

export async function setup() {
  rmSync(".wrangler/live-test", { recursive: true, force: true });
  mkdirSync(".wrangler/live-test", { recursive: true });
  writeFileSync(LOG, "");
  execSync("npm run build", { stdio: "ignore" });
  execSync(`npx wrangler d1 migrations apply DB --local --persist-to ${STATE}`, {
    stdio: "ignore",
  });
  server = spawn(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      "pages",
      "dev",
      "dist",
      "--port",
      String(PORT),
      "--ip",
      "127.0.0.1",
      "--persist-to",
      STATE,
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  const capture = (d: Buffer) => appendFileSync(LOG, d);
  server.stdout?.on("data", capture);
  server.stderr?.on("data", capture);
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/`)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("wrangler pages dev did not start");
}

export async function teardown() {
  if (!server?.pid) return;
  if (process.platform === "win32")
    execSync(`taskkill /PID ${server.pid} /T /F`, { stdio: "ignore" });
  else server.kill();
}
