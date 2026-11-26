import { beforeEach, describe, expect, it } from "vitest";
import { addExpense } from "../../functions/_lib/expenses";
import { getLog } from "../../functions/_lib/log";
import { createRoom, getRoom } from "../../functions/_lib/rooms";
import { addSettlement } from "../../functions/_lib/settlements";
import { call, key } from "./helpers";

let token = "";
let ids: number[] = [];

beforeEach(async () => {
  const { body } = await call(createRoom, {
    body: { name: "Room", members: ["A", "B", "C", "D"] },
  });
  token = body.token;
  ids = body.members.map((m: { id: number }) => m.id);
});

const pay = (over: Record<string, unknown> = {}, member = ids[1]) =>
  call(addSettlement, {
    body: {
      from_id: ids[1],
      to_id: ids[0],
      amount: 100,
      method: "bkash",
      idem_key: key(),
      ...over,
    },
    member,
    params: { token },
  });

describe("POST settlements", () => {
  it("moves both balances", async () => {
    await call(addExpense, {
      body: {
        payer_id: ids[0],
        amount: 400,
        spent_on: "2026-11-26",
        share_ids: ids,
        idem_key: key(),
      },
      member: ids[0],
      params: { token },
    });
    expect((await pay()).status).toBe(201);
    const room = await call(getRoom, { params: { token } });
    expect(room.body.balances[ids[0]!]).toBe(200);
    expect(room.body.balances[ids[1]!]).toBe(0);
    expect(room.body.transfers).toHaveLength(2);
  });

  it("accepts bkash and cash only", async () => {
    expect((await pay({ method: "cash" })).status).toBe(201);
    expect((await pay({ method: "card" })).status).toBe(422);
  });

  it("rejects paying yourself and members of other rooms", async () => {
    expect((await pay({ to_id: ids[1] })).status).toBe(422);
    expect((await pay({ to_id: 999999 })).status).toBe(422);
  });

  it("same idem_key saves once", async () => {
    const first = await pay({ idem_key: "pay-once-1234" });
    const second = await pay({ idem_key: "pay-once-1234" });
    expect([first.status, second.status]).toEqual([201, 200]);
    expect(second.body.id).toBe(first.body.id);
  });
});

describe("GET log", () => {
  it("lists newest first, 50 per page, with page 2 starting after page 1", async () => {
    for (let i = 0; i < 55; i++) await pay({ amount: 1 + i });
    const page1 = await call(getLog, { params: { token } });
    expect(page1.status).toBe(200);
    expect(page1.body.entries).toHaveLength(50);
    expect(page1.body.entries[0].id).toBeGreaterThan(page1.body.entries[49].id);
    const page2 = await call(getLog, { params: { token }, query: `?before=${page1.body.next}` });
    expect(page2.body.entries).toHaveLength(5);
    expect(page2.body.entries[0].id).toBeLessThan(page1.body.entries[49].id);
    expect(page2.body.next).toBeNull();
  });

  it("records who did what", async () => {
    await pay({}, ids[2]);
    const { body } = await call(getLog, { params: { token } });
    expect(body.entries[0]).toMatchObject({ actor_name: "C", action: "settlement.add" });
  });
});
