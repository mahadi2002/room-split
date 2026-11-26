import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";

const db = () => env.DB;
let room = 0;
let a = 0;
let b = 0;

async function seedRoom(name = "Room 1"): Promise<number> {
  const r = await db()
    .prepare("INSERT INTO rooms (token_hash, name) VALUES (?, ?) RETURNING id")
    .bind(crypto.randomUUID(), name)
    .first<{ id: number }>();
  return r!.id;
}
async function addMember(roomId: number, name: string): Promise<number> {
  const r = await db()
    .prepare("INSERT INTO members (room_id, name) VALUES (?, ?) RETURNING id")
    .bind(roomId, name)
    .first<{ id: number }>();
  return r!.id;
}
function addExpense(amount: unknown, idem = crypto.randomUUID(), note = "") {
  return db()
    .prepare(
      "INSERT INTO expenses (room_id, payer_id, amount, note, spent_on, idem_key) VALUES (?, ?, ?, ?, '2026-11-26', ?)",
    )
    .bind(room, a, amount, note, idem)
    .run();
}

beforeEach(async () => {
  room = await seedRoom();
  a = await addMember(room, "A");
  b = await addMember(room, "B");
});

describe("migration 0001", () => {
  it("creates every table", async () => {
    const { results } = await db()
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all<{ name: string }>();
    const names = results.map((r) => r.name);
    for (const t of ["expense_shares", "expenses", "log", "members", "rooms", "settlements"]) {
      expect(names).toContain(t);
    }
  });
});

describe("members", () => {
  it("rejects a duplicate name in the same room", async () => {
    await expect(addMember(room, "A")).rejects.toThrow(/UNIQUE/);
  });

  it("allows the same name in another room", async () => {
    const other = await seedRoom("Room 2");
    await expect(addMember(other, "A")).resolves.toBeGreaterThan(0);
  });
});

describe("expenses", () => {
  it("saves one row per idem_key", async () => {
    await addExpense(100, "same-key");
    await expect(addExpense(100, "same-key")).rejects.toThrow(/UNIQUE/);
  });

  it.each([0, -5, 100001, 12.5, "12a"])("rejects amount %s", async (amount) => {
    await expect(addExpense(amount)).rejects.toThrow(/CHECK/);
  });

  it("accepts a 200-character Bangla note and rejects 201", async () => {
    const note = "বাজার".repeat(40); // 5 characters × 40 = 200
    await addExpense(50, crypto.randomUUID(), note);
    const row = await db()
      .prepare("SELECT note FROM expenses WHERE room_id = ? AND note = ?")
      .bind(room, note)
      .first<{ note: string }>();
    expect(row?.note).toBe(note);
    await expect(addExpense(50, crypto.randomUUID(), note + "!")).rejects.toThrow(/CHECK/);
  });

  it("rejects an expense for a room that does not exist", async () => {
    await expect(
      db()
        .prepare(
          "INSERT INTO expenses (room_id, payer_id, amount, spent_on, idem_key) VALUES (99999, ?, 10, '2026-11-26', 'k')",
        )
        .bind(a)
        .run(),
    ).rejects.toThrow(/FOREIGN KEY/);
  });
});

describe("settlements", () => {
  function settle(method: string, from = b, to = a, idem = crypto.randomUUID()) {
    return db()
      .prepare(
        "INSERT INTO settlements (room_id, from_id, to_id, amount, method, idem_key) VALUES (?, ?, ?, 100, ?, ?)",
      )
      .bind(room, from, to, method, idem)
      .run();
  }

  it("accepts bkash and cash only", async () => {
    await settle("bkash");
    await settle("cash");
    await expect(settle("card")).rejects.toThrow(/CHECK/);
  });

  it("rejects paying yourself", async () => {
    await expect(settle("cash", a, a)).rejects.toThrow(/CHECK/);
  });

  it("saves one row per idem_key", async () => {
    await settle("cash", b, a, "pay-1");
    await expect(settle("cash", b, a, "pay-1")).rejects.toThrow(/UNIQUE/);
  });
});
