import { env } from "cloudflare:test";
import type { Handler, Params } from "../../functions/_lib/http";

type Opts = { body?: unknown; params?: Params; member?: number; method?: string; query?: string };

export async function call(handler: Handler, opts: Opts = {}) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (opts.member !== undefined) headers["x-member"] = String(opts.member);
  const request = new Request(`http://local/api${opts.query ?? ""}`, {
    method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const res = await handler(request, env, opts.params ?? {});
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, raw: text };
}

export const key = () => crypto.randomUUID();
