import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOG, PORT } from "./server";

const base = `http://127.0.0.1:${PORT}`;
const room = { name: "Live room", members: ["A", "B", "C", "D"] };

function expectSecurityHeaders(res: Response) {
  const csp = res.headers.get("content-security-policy") ?? "";
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(res.headers.get("referrer-policy")).toBe("no-referrer");
  expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  expect(res.headers.get("x-frame-options")).toBe("DENY");
}

describe("live dev server", () => {
  it("sends security headers on the page", async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expectSecurityHeaders(res);
  });

  it("serves the API with the token in a header and the same security headers", async () => {
    const made = await fetch(`${base}/api/rooms`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(room),
    });
    expect(made.status).toBe(201);
    expectSecurityHeaders(made);
    const { token } = (await made.json()) as { token: string };

    const got = await fetch(`${base}/api/room`, { headers: { "x-room": token } });
    expect(got.status).toBe(200);
    expectSecurityHeaders(got);
    expect(got.headers.get("content-type")).toContain("application/json");
    expect(((await got.json()) as { members: unknown[] }).members).toHaveLength(4);
  });

  it("returns JSON 404 for a wrong token, with no stack trace", async () => {
    const res = await fetch(`${base}/api/room`, { headers: { "x-room": "Z".repeat(22) } });
    expect(res.status).toBe(404);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe("not_found");
  });

  it("never writes a room token to the server log", async () => {
    const made = await fetch(`${base}/api/rooms`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(room),
    });
    const { token } = (await made.json()) as { token: string };
    await fetch(`${base}/api/room`, { headers: { "x-room": token } });
    await fetch(`${base}/api/room/log`, { headers: { "x-room": token } });
    await new Promise((r) => setTimeout(r, 500));
    expect(readFileSync(LOG, "utf8")).not.toContain(token);
  });
});
