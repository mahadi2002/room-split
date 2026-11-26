// Thin fetch wrapper. The room token goes in the X-Room header, never in the URL.
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    detail: string,
  ) {
    super(detail);
  }
}

type Opts = { token?: string; member?: number; method?: string; body?: unknown };

export async function api<T>(path: string, opts: Opts = {}): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.token) headers["x-room"] = opts.token;
  if (opts.member !== undefined) headers["x-member"] = String(opts.member);
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError(0, "network", "");
  }
  const data = (await res.json().catch(() => null)) as
    (T & { code?: string; detail?: string }) | null;
  if (!res.ok) throw new ApiError(res.status, data?.code ?? "error", data?.detail ?? "");
  return { status: res.status, data: data as T };
}

/** A fresh idempotency key; one per form submission, reused if the same submission is retried. */
export function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
