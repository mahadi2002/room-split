import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addExpense,
  deleteExpense,
  editExpense,
  restoreExpense,
} from "../../functions/_lib/expenses";
import { getLog } from "../../functions/_lib/log";
import { createRoom, getRoom } from "../../functions/_lib/rooms";
import { call, key } from "./helpers";

let token = "";
let ids: number[] = [];
let otherToken = "";
let otherIds: number[] = [];

async function makeRoom(names: string[]) {
  const { body } = await call(createRoom, { body: { name: "Room", members: names } });
  return {
    token: body.token as string,
    ids: body.members.map((m: { id: number }) => m.id) as number[],
  };
}
const expense = (over: Record<string, unknown> = {}) => ({
  payer_id: ids[0],
  amount: 400,
  note: "bazar",
  spent_on: "2026-11-26",
  share_ids: ids,
  idem_key: key(),
  ...over,
});
const add = (body: unknown, member = ids[0]) =>
  call(addExpense, { body, member, params: { token } });

beforeEach(async () => {
  ({ token, ids } = await makeRoom(["A", "B", "C", "D"]));
  ({ token: otherToken, ids: otherIds } = await makeRoom(["X", "Y"]));
});

describe("POST expenses", () => {
  it("saves the expense and updates balances", async () => {
    const res = await add(expense());
    expect(res.status).toBe(201);
    const room = await call(getRoom, { params: { token } });
    expect(room.body.balances).toEqual({
      [ids[0]!]: 300,
      [ids[1]!]: -100,
      [ids[2]!]: -100,
      [ids[3]!]: -100,
    });
  });

  it.each([0, -5, 100001, "12a", 12.5])("rejects amount %s", async (amount) => {
    expect((await add(expense({ amount }))).status).toBe(422);
  });

  it("requires at least one sharer", async () => {
    const res = await add(expense({ share_ids: [] }));
    expect(res.status).toBe(422);
    expect(res.body.detail).toMatch(/at least one/);
  });

  it("rejects a note over 200 characters and keeps a Bangla note unchanged", async () => {
    expect((await add(expense({ note: "x".repeat(201) }))).status).toBe(422);
    const note = "বাজার".repeat(40);
    expect((await add(expense({ note }))).status).toBe(201);
    const room = await call(getRoom, { params: { token } });
    expect(room.body.expenses[0].note).toBe(note);
  });

  it("rejects payer or sharers from another room", async () => {
    expect((await add(expense({ payer_id: otherIds[0] }))).status).toBe(422);
    expect((await add(expense({ share_ids: [ids[0], otherIds[0]] }))).status).toBe(422);
  });

  it("requires the phone to say which member it is", async () => {
    expect((await call(addExpense, { body: expense(), params: { token } })).status).toBe(403);
    expect((await add(expense(), otherIds[0])).status).toBe(403);
  });

  it("same idem_key saves once and returns the first expense", async () => {
    const body = expense({ idem_key: "double-tap-123" });
    const first = await add(body);
    const second = await add(body);
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
    const n = await env.DB.prepare("SELECT count(*) AS n FROM expenses WHERE idem_key = ?")
      .bind("double-tap-123")
      .first<{ n: number }>();
    expect(n?.n).toBe(1);
  });

  it("returns 404 for an unknown room", async () => {
    const res = await call(addExpense, {
      body: expense(),
      member: ids[0],
      params: { token: "B".repeat(22) },
    });
    expect(res.status).toBe(404);
  });
});

describe("PATCH, DELETE and restore", () => {
  it("edits with the current version and refuses a stale one", async () => {
    const { body: e } = await add(expense());
    const ok = await call(editExpense, {
      method: "PATCH",
      body: { amount: 800, version: 1 },
      member: ids[1],
      params: { token, id: String(e.id) },
    });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ amount: 800, version: 2 });
    const stale = await call(editExpense, {
      method: "PATCH",
      body: { amount: 900, version: 1 },
      member: ids[1],
      params: { token, id: String(e.id) },
    });
    expect(stale.status).toBe(409);
  });

  it("an edit that sends only the amount keeps the note and everything else", async () => {
    const { body: e } = await add(expense({ note: "চাল ও ডিম" }));
    const res = await call(editExpense, {
      method: "PATCH",
      body: { amount: 650, version: 1 },
      member: ids[1],
      params: { token, id: String(e.id) },
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      amount: 650,
      note: "চাল ও ডিম",
      payer_id: e.payer_id,
      spent_on: e.spent_on,
      share_ids: e.share_ids,
    });
  });

  it("two edits at the same instant: exactly one wins and the data matches it", async () => {
    const { body: e } = await add(expense());
    const patch = (amount: number, share_ids: number[]) =>
      call(editExpense, {
        method: "PATCH",
        body: { amount, share_ids, version: 1 },
        member: ids[1],
        params: { token, id: String(e.id) },
      });
    for (let round = 0; round < 5; round++) {
      const version = round + 1;
      const [a, b] = await Promise.all([
        call(editExpense, {
          method: "PATCH",
          body: { amount: 700 + round, share_ids: [ids[0]], version },
          member: ids[1],
          params: { token, id: String(e.id) },
        }),
        call(editExpense, {
          method: "PATCH",
          body: { amount: 900 + round, share_ids: [ids[1], ids[2]], version },
          member: ids[2],
          params: { token, id: String(e.id) },
        }),
      ]);
      expect([a.status, b.status].sort()).toEqual([200, 409]);
      const winner = a.status === 200 ? a.body : b.body;
      const { body: room } = await call(getRoom, { params: { token } });
      const saved = room.expenses.find((x: { id: number }) => x.id === e.id);
      // Amount and sharers both come from the same winning edit, never a mix.
      expect(saved).toMatchObject({
        amount: winner.amount,
        share_ids: winner.share_ids,
        version: version + 1,
      });
      expect(
        Object.values(room.balances as Record<string, number>).reduce((s, n) => s + n, 0),
      ).toBe(0);
    }
    expect((await patch(1, [ids[0] as number])).status).toBe(409);
    // A refused edit must not appear in the change log.
    const { body: log } = await call(getLog, { params: { token } });
    const edits = log.entries.filter((x: { action: string }) => x.action === "expense.edit");
    expect(edits).toHaveLength(5);
  });

  it("can't touch another room's expense", async () => {
    const { body: e } = await add(expense());
    const res = await call(editExpense, {
      method: "PATCH",
      body: { amount: 1, version: 1 },
      member: otherIds[0],
      params: { token: otherToken, id: String(e.id) },
    });
    expect(res.status).toBe(404);
    expect(
      (
        await call(deleteExpense, {
          method: "DELETE",
          member: otherIds[0],
          params: { token: otherToken, id: String(e.id) },
        })
      ).status,
    ).toBe(404);
  });

  it("deletes softly, logs who did it, and restores within 30 days", async () => {
    const { body: e } = await add(expense());
    const del = await call(deleteExpense, {
      method: "DELETE",
      member: ids[2],
      params: { token, id: String(e.id) },
    });
    expect(del.status).toBe(200);
    expect((await call(getRoom, { params: { token } })).body.expenses).toHaveLength(0);
    const log = await env.DB.prepare(
      "SELECT actor_name, action FROM log WHERE action = 'expense.delete'",
    ).first<{ actor_name: string }>();
    expect(log?.actor_name).toBe("C");
    const back = await call(restoreExpense, {
      method: "POST",
      member: ids[2],
      params: { token, id: String(e.id) },
    });
    expect(back.status).toBe(200);
    expect((await call(getRoom, { params: { token } })).body.expenses).toHaveLength(1);
  });

  it("refuses to restore after 30 days", async () => {
    const { body: e } = await add(expense());
    await env.DB.prepare(
      "UPDATE expenses SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-31 days') WHERE id = ?",
    )
      .bind(e.id)
      .run();
    const res = await call(restoreExpense, {
      method: "POST",
      member: ids[0],
      params: { token, id: String(e.id) },
    });
    expect(res.status).toBe(410);
  });
});
