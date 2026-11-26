import { balances, settleUp, type Expense, type Settlement } from "../../src/lib/split";
import { createRoomSchema } from "../../src/lib/schema";
import { hashToken, newToken } from "../../src/lib/token";
import { error, invalid, json, readJson, tooLarge, type Env, type Handler } from "./http";
import { findRoom, members, type Room } from "./room";

export const createRoom: Handler = async (request, env) => {
  const body = await readJson(request);
  const big = tooLarge(body);
  if (big) return big;
  const parsed = createRoomSchema.safeParse(body);
  if (!parsed.success) return invalid(parsed.error);

  const token = newToken();
  const hash = await hashToken(token);
  const roomId = "(SELECT id FROM rooms WHERE token_hash = ?)";
  // One batch = one transaction: the room and all its members, or nothing.
  await env.DB.batch([
    env.DB.prepare("INSERT INTO rooms (token_hash, name) VALUES (?, ?)").bind(
      hash,
      parsed.data.name,
    ),
    ...parsed.data.members.map((m) =>
      env.DB.prepare(`INSERT INTO members (room_id, name) VALUES (${roomId}, ?)`).bind(hash, m),
    ),
  ]);
  const room = (await findRoom(env, token)) as Room;
  return json({ token, room: { name: room.name }, members: await members(env, room.id) }, 201);
};

export async function roomState(env: Env, room: Room) {
  const roster = await members(env, room.id);
  const { results: expenseRows } = await env.DB.prepare(
    `SELECT e.id, e.payer_id, e.amount, e.note, e.spent_on, e.version, e.created_at,
            group_concat(s.member_id) AS share_ids
       FROM expenses e JOIN expense_shares s ON s.expense_id = e.id
      WHERE e.room_id = ? AND e.deleted_at IS NULL
      GROUP BY e.id ORDER BY e.spent_on DESC, e.id DESC`,
  )
    .bind(room.id)
    .all<{
      id: number;
      payer_id: number;
      amount: number;
      note: string;
      spent_on: string;
      version: number;
      created_at: string;
      share_ids: string;
    }>();
  const expenses = expenseRows.map((e) => ({
    ...e,
    share_ids: e.share_ids.split(",").map(Number),
  }));
  const { results: settlements } = await env.DB.prepare(
    "SELECT id, from_id, to_id, amount, method, created_at FROM settlements WHERE room_id = ? AND deleted_at IS NULL ORDER BY id DESC",
  )
    .bind(room.id)
    .all<{
      id: number;
      from_id: number;
      to_id: number;
      amount: number;
      method: string;
      created_at: string;
    }>();

  const b = balances(
    roster.map((m) => m.id),
    expenses.map((e): Expense => ({
      payerId: e.payer_id,
      amount: e.amount,
      shareIds: e.share_ids,
    })),
    settlements.map((s): Settlement => ({ fromId: s.from_id, toId: s.to_id, amount: s.amount })),
  );
  return {
    room: { name: room.name, created_at: room.created_at },
    members: roster,
    expenses,
    settlements,
    balances: Object.fromEntries(b),
    transfers: settleUp(b),
  };
}

export const getRoom: Handler = async (_request, env, params) => {
  const room = await findRoom(env, params.token ?? "");
  if (!room) return error(404, "not_found", "This room link doesn't work.");
  return json(await roomState(env, room));
};
