import { describe, expect, it } from "vitest";
import { createRoom, getRoom } from "../../functions/_lib/rooms";
import { call } from "./helpers";

const four = { name: "Room 214", members: ["Rahim", "Karim", "Sadia", "Nabil"] };

describe("POST /api/rooms", () => {
  it("creates a room and returns its token once", async () => {
    const res = await call(createRoom, { body: four });
    expect(res.status).toBe(201);
    expect(res.body.token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(res.body.members.map((m: { name: string }) => m.name)).toEqual(four.members);
  });

  it.each([
    ["1 name", { name: "R", members: ["A"] }],
    ["9 names", { name: "R", members: ["A", "B", "C", "D", "E", "F", "G", "H", "I"] }],
    ["duplicate names", { name: "R", members: ["A", "a"] }],
    ["empty room name", { name: " ", members: ["A", "B"] }],
    ["not JSON", undefined],
  ])("rejects %s with 422", async (_label, body) => {
    const res = await call(createRoom, { body: body ?? "nope", method: "POST" });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ code: "invalid" });
  });
});

describe("GET /api/r/{token}", () => {
  it("returns members, zero balances and no transfers for a new room", async () => {
    const { body: made } = await call(createRoom, { body: four });
    const res = await call(getRoom, { params: { token: made.token } });
    expect(res.status).toBe(200);
    expect(res.body.room.name).toBe("Room 214");
    expect(res.body.members).toHaveLength(4);
    expect(Object.values(res.body.balances)).toEqual([0, 0, 0, 0]);
    expect(res.body.transfers).toEqual([]);
  });

  it("returns 404 for an unknown or malformed token", async () => {
    expect((await call(getRoom, { params: { token: "A".repeat(22) } })).status).toBe(404);
    expect((await call(getRoom, { params: { token: "short" } })).status).toBe(404);
  });

  it("never includes the token or its hash in the room response", async () => {
    const { body: made } = await call(createRoom, { body: four });
    const res = await call(getRoom, { params: { token: made.token } });
    expect(res.raw).not.toContain(made.token);
    expect(res.raw).not.toMatch(/token_hash|[0-9a-f]{64}/);
  });
});
