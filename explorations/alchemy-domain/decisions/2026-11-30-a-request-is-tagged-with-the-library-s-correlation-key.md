---
type: Decision
title: "A request that sends a command is tagged domain.correlation_id, the library's own key, beside the app's span vocabulary"
date: 2026-11-30
state: answered
---

**Decision:** host-21 tags the site's request span with the id of the command it sends, so one search finds the
request and everything the model did for it. The library writes that id as `domain.correlation_id`. My span vocabulary
of 2026-11-29 allows `import.`, `upload.`, `items.`, `auth.` and `app.` for our own keys. Which key to use.

**Answer:** keep `domain.correlation_id`, registered in `@beep/observability/Keys` with a note naming the library. I
chose; the agent recommended the same.

**Why:** with the library's key, one search on one key finds the request and every span the model writes for it.
Rejected: `app.correlation_id`, which fits the vocabulary but makes that search need two keys.

**Where:** host-21, `namesFlow` in `apps/inventory/src/server/Models.service.ts` and `Span.onRequest` in
`@beep/observability`.
