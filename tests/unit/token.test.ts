import { describe, expect, it } from "vitest";
import { hashToken, newToken } from "../../src/lib/token";

describe("newToken", () => {
  it("is 22 URL-safe characters (16 random bytes, base64url, no padding)", () => {
    const t = newToken();
    expect(t).toHaveLength(22);
    expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it("does not repeat across 1,000 tokens", () => {
    const seen = new Set(Array.from({ length: 1000 }, () => newToken()));
    expect(seen.size).toBe(1000);
  });
});

describe("hashToken", () => {
  it("gives the same SHA-256 hex for the same token", async () => {
    const t = newToken();
    const h = await hashToken(t);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashToken(t)).toBe(h);
  });

  it("matches a known SHA-256 value", async () => {
    expect(await hashToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("gives different hashes for different tokens", async () => {
    expect(await hashToken(newToken())).not.toBe(await hashToken(newToken()));
  });
});
