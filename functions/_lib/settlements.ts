import { settlementSchema } from "../../src/lib/schema";
import { error, invalid, json, readJson, tooLarge, type Env, type Handler } from "./http";
import { context, ctxError, logStatement, outsiders } from "./room";

const SELECT =
  "SELECT id, from_id, to_id, amount, method, created_at FROM settlements WHERE room_id = ? AND idem_key = ?";

function byKey(env: Env, roomId: number, idemKey: string) {
  return env.DB.prepare(SELECT).bind(roomId, idemKey).first();
}

export const addSettlement: Handler = async (request, env, params) => {
  const c = await context(request, env, params);
  if (ctxError(c)) return c;
  const body = await readJson(request);
  const big = tooLarge(body);
  if (big) return big;
  const parsed = settlementSchema.safeParse(body);
  if (!parsed.success) return invalid(parsed.error);
  const s = parsed.data;
  if (outsiders(c.roster, [s.from_id, s.to_id])) {
    return error(422, "invalid", "Both people must be members of this room.");
  }

  const existing = await byKey(env, c.room.id, s.idem_key);
  if (existing) return json(existing, 200);
  try {
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO settlements (room_id, from_id, to_id, amount, method, idem_key) VALUES (?, ?, ?, ?, ?, ?)",
      ).bind(c.room.id, s.from_id, s.to_id, s.amount, s.method, s.idem_key),
      logStatement(env, c.room.id, c.who.name, "settlement.add", null, s),
    ]);
  } catch (err) {
    if (!String(err).includes("UNIQUE")) throw err;
  }
  return json(await byKey(env, c.room.id, s.idem_key), 201);
};
