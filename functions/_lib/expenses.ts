import { expensePatchSchema, expenseSchema } from "../../src/lib/schema";
import {
  error,
  invalid,
  json,
  readJson,
  tooLarge,
  type Env,
  type Handler,
  type Params,
} from "./http";
import { context, ctxError, logStatement, outsiders, type Room } from "./room";

type ExpenseRow = {
  id: number;
  payer_id: number;
  amount: number;
  note: string;
  spent_on: string;
  version: number;
  deleted_at: string | null;
  share_ids: number[];
};

async function loadExpense(env: Env, roomId: number, id: number): Promise<ExpenseRow | null> {
  const row = await env.DB.prepare(
    `SELECT e.id, e.payer_id, e.amount, e.note, e.spent_on, e.version, e.deleted_at,
            group_concat(s.member_id) AS share_ids
       FROM expenses e LEFT JOIN expense_shares s ON s.expense_id = e.id
      WHERE e.id = ? AND e.room_id = ? GROUP BY e.id`,
  )
    .bind(id, roomId)
    .first<Omit<ExpenseRow, "share_ids"> & { share_ids: string | null }>();
  if (!row) return null;
  return { ...row, share_ids: row.share_ids ? row.share_ids.split(",").map(Number) : [] };
}

export const addExpense: Handler = async (request, env, params) => {
  const c = await context(request, env, params);
  if (ctxError(c)) return c;
  const body = await readJson(request);
  const big = tooLarge(body);
  if (big) return big;
  const parsed = expenseSchema.safeParse(body);
  if (!parsed.success) return invalid(parsed.error);
  const e = parsed.data;
  if (outsiders(c.roster, [e.payer_id, ...e.share_ids])) {
    return error(422, "invalid", "Payer and sharers must be members of this room.");
  }

  const existing = await env.DB.prepare(
    "SELECT id FROM expenses WHERE room_id = ? AND idem_key = ?",
  )
    .bind(c.room.id, e.idem_key)
    .first<{ id: number }>();
  if (existing) return json(await loadExpense(env, c.room.id, existing.id), 200);

  const byKey = "(SELECT id FROM expenses WHERE room_id = ? AND idem_key = ?)";
  try {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO expenses (room_id, payer_id, amount, note, spent_on, idem_key) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(c.room.id, e.payer_id, e.amount, e.note, e.spent_on, e.idem_key),
      ...[...new Set(e.share_ids)].map((m) =>
        env.DB.prepare(
          `INSERT INTO expense_shares (expense_id, member_id) VALUES (${byKey}, ?)`,
        ).bind(c.room.id, e.idem_key, m),
      ),
      logStatement(env, c.room.id, c.who.name, "expense.add", null, e),
    ]);
  } catch (err) {
    // Two taps raced past the check above: the unique key kept one row, return it.
    if (!String(err).includes("UNIQUE")) throw err;
  }
  const saved = await env.DB.prepare("SELECT id FROM expenses WHERE room_id = ? AND idem_key = ?")
    .bind(c.room.id, e.idem_key)
    .first<{ id: number }>();
  return json(await loadExpense(env, c.room.id, saved!.id), 201);
};

async function activeExpense(env: Env, room: Room, params: Params) {
  const id = Number(params.id);
  const row = Number.isInteger(id) ? await loadExpense(env, room.id, id) : null;
  return row && row.deleted_at === null ? row : null;
}

export const editExpense: Handler = async (request, env, params) => {
  const c = await context(request, env, params);
  if (ctxError(c)) return c;
  const before = await activeExpense(env, c.room, params);
  if (!before) return error(404, "not_found", "That expense doesn't exist.");
  const body = await readJson(request);
  const big = tooLarge(body);
  if (big) return big;
  const parsed = expensePatchSchema.safeParse(body);
  if (!parsed.success) return invalid(parsed.error);
  const p = parsed.data;
  if (outsiders(c.roster, [p.payer_id ?? before.payer_id, ...(p.share_ids ?? [])])) {
    return error(422, "invalid", "Payer and sharers must be members of this room.");
  }
  if (p.version !== before.version) return error(409, "conflict", "This changed, reload.");

  const next = {
    payer_id: p.payer_id ?? before.payer_id,
    amount: p.amount ?? before.amount,
    note: p.note ?? before.note,
    spent_on: p.spent_on ?? before.spent_on,
  };
  const guard = "EXISTS (SELECT 1 FROM expenses WHERE id = ? AND version = ?)";
  const steps: D1PreparedStatement[] = [];
  if (p.share_ids) {
    steps.push(
      env.DB.prepare(`DELETE FROM expense_shares WHERE expense_id = ? AND ${guard}`).bind(
        before.id,
        before.id,
        p.version,
      ),
      ...[...new Set(p.share_ids)].map((m) =>
        env.DB.prepare(
          `INSERT INTO expense_shares (expense_id, member_id) SELECT ?, ? WHERE ${guard}`,
        ).bind(before.id, m, before.id, p.version),
      ),
    );
  }
  steps.push(
    env.DB.prepare(
      "UPDATE expenses SET payer_id = ?, amount = ?, note = ?, spent_on = ?, version = version + 1 WHERE id = ? AND version = ?",
    ).bind(next.payer_id, next.amount, next.note, next.spent_on, before.id, p.version),
    logStatement(
      env,
      c.room.id,
      c.who.name,
      "expense.edit",
      before,
      { ...next, share_ids: p.share_ids },
      true,
    ),
  );
  const results = await env.DB.batch(steps);
  if ((results[results.length - 2]?.meta.changes ?? 0) === 0) {
    return error(409, "conflict", "This changed, reload.");
  }
  return json(await loadExpense(env, c.room.id, before.id));
};

export const deleteExpense: Handler = async (request, env, params) => {
  const c = await context(request, env, params);
  if (ctxError(c)) return c;
  const before = await activeExpense(env, c.room, params);
  if (!before) return error(404, "not_found", "That expense doesn't exist.");
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE expenses SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
    ).bind(before.id),
    logStatement(env, c.room.id, c.who.name, "expense.delete", before, null),
  ]);
  return json({ ok: true });
};

export const restoreExpense: Handler = async (request, env, params) => {
  const c = await context(request, env, params);
  if (ctxError(c)) return c;
  const id = Number(params.id);
  const row = Number.isInteger(id) ? await loadExpense(env, c.room.id, id) : null;
  if (!row || row.deleted_at === null) return error(404, "not_found", "Nothing to restore.");
  const tooOld = await env.DB.prepare(
    "SELECT ? < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days') AS old",
  )
    .bind(row.deleted_at)
    .first<{ old: number }>();
  if (tooOld?.old)
    return error(410, "gone", "Deleted more than 30 days ago; it can't be restored.");
  await env.DB.batch([
    env.DB.prepare("UPDATE expenses SET deleted_at = NULL WHERE id = ?").bind(row.id),
    logStatement(env, c.room.id, c.who.name, "expense.restore", null, row),
  ]);
  return json(await loadExpense(env, c.room.id, row.id));
};
