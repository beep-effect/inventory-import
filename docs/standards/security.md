---
type: Standard
title: Security and tenancy
description: Production headers on every response, secrets kept on the server, every write checked for its role and origin, and one organization never sees another's rows.
tags: [security, cloudflare]
status: draft
reach: kit
---

## Headers

- **Production headers on every response** (`public/_headers` for the app, `src/server/Security.rules.ts` for the API): a
  content security policy with no inline script and no outside origin, except the narrow Google Identity Services (GIS)
  allowances in `apps/inventory/public/_headers` for Google One Tap ([GIS header decision](../../goals/better-auth-plugins/decisions/2026-12-12-google-gis-header-exception.md)): exact `https://accounts.google.com/gsi/client` in `script-src`, `https://accounts.google.com/gsi/style` in `style-src`, `https://accounts.google.com/gsi/` in `frame-src` and `connect-src`, and `Cross-Origin-Opener-Policy: same-origin-allow-popups` (because GIS scripts and frames carry `CORP: cross-origin` and need popup/FedCM interaction while keeping `COEP: require-corp`, `CORP: same-origin`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and API headers in `src/server/Security.rules.ts` unchanged; pinned by test in `apps/inventory/test/server/Security.test.ts`). Reversal if Google One Tap is removed: delete the `https://accounts.google.com/gsi/*` allowances from `public/_headers`, restore `Cross-Origin-Opener-Policy: same-origin`, update the pinning test, and remove `googleOneTap`.
  Check: `curl -sI` on `/` and on `/api/...` under `bun run start` shows each header.
- **No cross-origin access**: the API sends no `Access-Control-Allow-Origin`, so another site's script cannot read
  it. Check: a request with `Origin: https://example.org` gets no such header back.
- **No redirect to anywhere but our own pages**: a return address is checked against our own origin, and plain HTTP
  goes to HTTPS on the deployed copy. Check: a foreign return address is refused.
- **Subresource integrity is considered**: every application script is served from our own origin under `script-src 'self'`, so
  there is no application third-party script to pin; the sole external script exception is Google's dynamically rotated
  `https://accounts.google.com/gsi/client` for One Tap, which cannot carry a fixed SRI hash and is therefore isolated
  to that single script URL under `public/_headers`. Any static external script added later carries `integrity`. Check: no other outside script in the build or `public/_headers`.
- **API responses are `Cache-Control: no-store`.** Check: the header on any `/api/...` answer.
- **The deployed copy is scanned once** with the Mozilla Observatory, and its grade is reported. Without a deployed
  copy the grade is "not checked", never guessed. Check: the write-up names the grade or says "not checked".

## Secrets and writes

- **Secrets stay on the server**, are read as redacted settings ([settings](config-and-logs.md)), are never logged,
  and no commit holds one. Check: `bun run check` runs the key scan over every file git would commit
  (`bun run beep laws keys`). The scan matches OpenRouter and Anthropic key shapes and PEM private-key headers.
  GitHub and 1Password token shapes are outside that scan.
- **Cookies are `HttpOnly`, `Secure` in production and `SameSite=Lax` at least**, so no script reads a session.
  Check: the `Set-Cookie` header under `bun run start`.
- **Every write checks the role on the server and that the request came from our own pages** (`requireRole`, and the
  browser's `Sec-Fetch-Site` or `Origin`). Check: a write as a viewer is refused, and so is one sent from another
  origin.
- **Model output is decoded before use**, and model-written HTML is shown sandboxed (pattern 6 in
  [patterns](../patterns.md)). Check: no model answer reaches the screen or the database without its Schema.

## Tenancy

- **The actor and organization come only from the session** (`CurrentActor`), never from a payload, header or URL.
  The header identity (`HeaderIdentity` in `@inventory/access-host/AccessTest`) is for tests only, and `bun run build` fails if it reaches the
  Worker. People are told apart by
  id, never by name. Check: no handler reads an organization or member id from its payload.
- **Tenancy is enforced in the app and in SQL**: every tenant table has `organizationId`, its indexes start with it,
  and a child row references its parent by `(organizationId, id)`. Every tenant-scoped endpoint has the identity
  middleware. Check: read the migrations; each foreign key to a tenant table includes `organizationId`.
- **A test proves the second organization sees none of the first's rows.** Check: the test exists and passes.
- **Another organization starts from nothing, and signing out reloads the page.** A read is kept per member and
  organization (`@inventory/client/Api.runtime`), so nothing read for one is shown for another; a sign-out lets every read go. An agent acts for a person
  and never above their role. Check: switch organization; the network panel shows every list fetched again.
