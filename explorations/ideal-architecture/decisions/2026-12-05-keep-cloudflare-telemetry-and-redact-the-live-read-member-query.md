---
type: Decision
title: Keep Cloudflare telemetry and redact the live-read member query
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options: ["Preserve provider telemetry", "Disable native request-path collection for these Workers"]
recommended: "Preserve provider telemetry"
answer: "Preserve provider telemetry"
decides: goals/security-audit#3
---

I chose to keep Cloudflare's native Worker telemetry. New clients put the member ID in the redacted query on the socket's address. The site checks that member against the session, then forwards a canonical path and the checked assertion to the model. This keeps the [per-member socket decision](../../alchemy-domain/DECISIONS.md) in effect.

Cloudflare can record the incoming path before the app processes the request. An older client can still send the member in the path, and arbitrary callers can send other paths. Keep the legacy route usable and document this limit. Application diagnostics must redact these paths even when routing fails. Cloudflare documents the path field in its [Workers Query Builder](https://developers.cloudflare.com/workers/observability/query-builder/).
