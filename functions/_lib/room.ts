// Room lookup by token, the acting member, and the append-only log.
import { hashToken } from "../../src/lib/token";
import { error, type Env, type Params } from "./http";

export type Room = { id: number; name: string; created_at: string };
export type Member = { id: number; name: string };

export async function findRoom(env: Env, token: string): Promise<Room | null> {
  if (!/^[A-Za-z0-9_-]{22}$/.test(token)) return null;
  return env.DB.prepare(
    "SELECT id, name, created_at FROM rooms WHERE token_hash = ? AND deleted_at IS NULL",
  )
    .bind(await hashToken(token))
    .first<Room>();
}

export async function members(env: Env, roomId: number): Promise<Member[]> {
  const { results } = await env.DB.prepare(
    "SELECT id, name FROM members WHERE room_id = ? AND active = 1 ORDER BY id",
  )
    .bind(roomId)
    .all<Member>();
  return results;
}

/** The phone says who it is with X-Member (a member id); it must belong to this room. */
export function actor(request: Request, roster: Member[]): Member | Response {
  const id = Number(request.headers.get("x-member"));
  const who = roster.find((m) => m.id === id);
  return who ?? error(403, "unknown_member", "Pick who you are on this phone first.");
}

/** Room, roster and acting member for a write, or the error response to return. */
export async function context(request: Request, env: Env, params: Params) {
  const room = await findRoom(env, params.token ?? "");
  if (!room) return error(404, "not_found", "This room link doesn't work.");
  const roster = await members(env, room.id);
  const who = actor(request, roster);
  if (who instanceof Response) return who;
  return { room, roster, who };
}

export const ctxError = (c: unknown): c is Response => c instanceof Response;

export function outsiders(roster: Member[], ids: number[]): boolean {
  const known = new Set(roster.map((m) => m.id));
  return ids.some((id) => !known.has(id));
}

export function logStatement(
  env: Env,
  roomId: number,
  actorName: string,
  action: string,
  before: unknown,
  after: unknown,
  /** Put the log row right after a guarded write: it is skipped when that write changed nothing. */
  onlyIfPreviousChanged = false,
): D1PreparedStatement {
  return env.DB.prepare(
    "INSERT INTO log (room_id, actor_name, action, before_json, after_json) SELECT ?, ?, ?, ?, ?" +
      (onlyIfPreviousChanged ? " WHERE changes() > 0" : ""),
  ).bind(
    roomId,
    actorName,
    action,
    before === null ? null : JSON.stringify(before),
    after === null ? null : JSON.stringify(after),
  );
}
