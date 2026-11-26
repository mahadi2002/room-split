// One response and error shape for the whole API: { detail, code }.
import type { ZodError } from "zod";

export type Env = { DB: D1Database };
export type Params = Record<string, string>;
export type Handler = (request: Request, env: Env, params: Params) => Promise<Response>;

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export function error(status: number, code: string, detail: string): Response {
  return json({ detail, code }, status);
}

export function invalid(e: ZodError): Response {
  const first = e.issues[0];
  const where = first?.path.length ? `${first.path.join(".")}: ` : "";
  return error(422, "invalid", `${where}${first?.message ?? "invalid request"}`);
}

export const TOO_LARGE = Symbol("too-large");

/** Parsed JSON body, TOO_LARGE over 16 KB, or undefined when the body isn't JSON. */
export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 16_384) return TOO_LARGE;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Shared guard: 413 for oversized bodies, otherwise null. */
export function tooLarge(body: unknown): Response | null {
  return body === TOO_LARGE ? error(413, "too_large", "Request body is too large.") : null;
}
