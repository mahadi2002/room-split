// Adapts a plain handler to a Pages Function. The room token comes from the X-Room header,
// never the URL, so it stays out of server and proxy logs.
import type { Env, Handler, Params } from "./http";

export function route(handler: Handler): PagesFunction<Env> {
  return ({ request, env, params }) => {
    const flat: Params = {};
    for (const [k, v] of Object.entries(params)) flat[k] = Array.isArray(v) ? v.join("/") : v;
    flat.token = request.headers.get("x-room") ?? "";
    return handler(request, env, flat);
  };
}
