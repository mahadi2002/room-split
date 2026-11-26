import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";

describe("workers runtime", () => {
  it("has a local D1 binding", async () => {
    const row = await env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    expect(row?.ok).toBe(1);
  });
});
