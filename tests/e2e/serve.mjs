// Playwright's webServer: build, migrate a throwaway local D1, then run `wrangler pages dev` on 8798.
// The real dev DB (.wrangler/state) is never touched.
import { execSync, spawn } from "node:child_process";
import { rmSync } from "node:fs";

const STATE = ".wrangler/e2e-state";
rmSync(STATE, { recursive: true, force: true });
execSync("npm run build", { stdio: "inherit" });
execSync(`npx wrangler d1 migrations apply DB --local --persist-to ${STATE}`, { stdio: "inherit" });
const server = spawn(
  process.execPath,
  [
    "node_modules/wrangler/bin/wrangler.js",
    "pages",
    "dev",
    "dist",
    "--port",
    "8798",
    "--ip",
    "127.0.0.1",
    "--persist-to",
    STATE,
  ],
  { stdio: "inherit" },
);
server.on("exit", (code) => process.exit(code ?? 0));
