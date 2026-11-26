import { error, json, type Handler } from "./http";
import { findRoom } from "./room";

const PAGE = 50;

/** Newest first, 50 per page; pass ?before=<next> for the following page. */
export const getLog: Handler = async (request, env, params) => {
  const room = await findRoom(env, params.token ?? "");
  if (!room) return error(404, "not_found", "This room link doesn't work.");
  const before = Number(new URL(request.url).searchParams.get("before"));
  const cursor = Number.isInteger(before) && before > 0 ? before : Number.MAX_SAFE_INTEGER;
  const { results } = await env.DB.prepare(
    `SELECT id, actor_name, action, before_json, after_json, at
       FROM log WHERE room_id = ? AND id < ? ORDER BY id DESC LIMIT ?`,
  )
    .bind(room.id, cursor, PAGE + 1)
    .all<{ id: number }>();
  const entries = results.slice(0, PAGE);
  const next = results.length > PAGE ? entries[entries.length - 1]!.id : null;
  return json({ entries, next });
};
