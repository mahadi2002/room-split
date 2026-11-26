import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations("./migrations");
  return {
    test: {
      projects: [
        {
          test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node" },
        },
        {
          plugins: [
            cloudflareTest({
              wrangler: { configPath: "./wrangler.toml" },
              miniflare: { bindings: { TEST_MIGRATIONS: migrations } },
            }),
          ],
          test: {
            name: "api",
            include: ["tests/api/**/*.test.ts"],
            setupFiles: ["./tests/api/apply-migrations.ts"],
          },
        },
        {
          plugins: [react()],
          test: { name: "ui", include: ["tests/ui/**/*.test.tsx"], environment: "jsdom" },
        },
        {
          // Real `wrangler pages dev` on port 8799 with a throwaway D1 (see tests/live/server.ts).
          test: {
            name: "live",
            include: ["tests/live/**/*.test.ts"],
            environment: "node",
            globalSetup: ["./tests/live/server.ts"],
            testTimeout: 20_000,
            hookTimeout: 120_000,
          },
        },
      ],
    },
  };
});
