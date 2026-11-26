# Security policy

## Reporting a vulnerability

Please don't open a public issue for a security problem. Use GitHub's private reporting instead: open the **Security** tab of this repository and choose **Report a vulnerability**. Include what you found, how to reproduce it, and what an attacker could do with it.

You should get a first reply within a week. Fixes go into the next release, and the CHANGELOG credits the reporter unless you ask otherwise.

## What to know before you deploy it

Room Split is built for a small group who trust each other, such as one shared room. Read these limits before putting it on the internet:

- **The link is the key.** Anyone who has a room's link can see and change that room. There are no accounts or passwords. The token is 128 bits of randomness and the server stores only its SHA-256 hash, but a link that gets forwarded can't be taken back yet: **link rotation is not built**.
- **No rate limiting.** The API doesn't limit how often a client can call it. On a public host, put a rate-limiting rule in front of `/api/` (for example Cloudflare WAF rate limiting) before sharing the address.
- **No backups by default.** Set up exports or point-in-time recovery for your D1 database yourself.

What is in place: server-side validation of every request, parameterised SQL only, the token sent in a header and never in a URL, a strict Content-Security-Policy, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `nosniff`, and JSON errors without stack traces. The threat model is in [docs/architecture.md](docs/architecture.md#threat-model-stride-short).
