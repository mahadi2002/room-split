// Runs on every request (page and API): security headers, and a plain JSON 500 with no stack trace.
const SECURITY_HEADERS: Record<string, string> = {
  "content-security-policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};

export const onRequest: PagesFunction = async ({ next, request }) => {
  let response: Response;
  try {
    response = await next();
  } catch {
    response = new Response(
      JSON.stringify({ detail: "Something went wrong.", code: "server_error" }),
      {
        status: 500,
        headers: { "content-type": "application/json; charset=utf-8" },
      },
    );
  }
  // Unknown /api paths must not fall through to the app page.
  if (
    new URL(request.url).pathname.startsWith("/api/") &&
    response.headers.get("content-type")?.includes("text/html")
  ) {
    response = new Response(JSON.stringify({ detail: "No such API route.", code: "not_found" }), {
      status: 404,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  }
  const out = new Response(response.body, response);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
  return out;
};
