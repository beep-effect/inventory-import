---
type: History
title: Signed-in Workers invocation and audit close
description: The hosted acceptance checks and sanitized Workers Logs result for the combined audit pull request.
date: 2026-12-04
---

[PR #1029](https://github.com/beep-effect/inventory-import/pull/1029) merged steps 6–8 as `279ed57c7`.
The exact candidate `db763504e` passed both required [hosted acceptance checks](https://github.com/beep-effect/inventory-import/actions/runs/47281331315)
and its [preview deployment](https://github.com/beep-effect/inventory-import/actions/runs/47281331292).
The [independent reader's record](2026-12-03-step-8-verification.md) covers the frozen ledger and focused checks.

At 08:47:47 UTC on December 4, the preview returned HTTP 200 and a ready session for
`GET /api/v1/identity/session` after Cloudflare Access and synthetic app sign-in. The Workers telemetry API returned
one matching invocation group for that preview Worker, request path and request window.

| Field in the raw invocation request headers | Result |
| --- | --- |
| App session cookie value | Masked |
| Cloudflare Access email | Masked |

The [invocation-log decision](../../../explorations/ideal-architecture/decisions/2026-12-03-cloudflares-invocation-logs-stay-until-one-live-log-is-read.md)
keeps invocation logging enabled on this result.
