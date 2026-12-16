---
type: Decision
title: "A span never carries what the person typed in search or filters; the address stays"
date: 2026-11-29
state: answered
reversal: "Remove the redacted names."
governs:
  - packages/catalog/contract/src/Catalog.contract.ts#typedItemQueryParams
---

Question: what a span may carry about a person's request. Research 05 read in the source that the HTTP server span
records `url.query` and `url.full` unredacted, so Items search text reaches the traces, beside `client.address` and
`user_agent.original`. Not seen in a live trace.

Answer: the search and filter parameters are redacted on the span (`UrlParams.CurrentRedactedNames`). Ids, counts
and the user id stay, and so do the client address and the user agent. A law checks that attribute keys come from
the one registry. "I chose; the agent recommended the same."

Rationale: what a person typed is content, which `config-and-logs.md` keeps out of logs; the address already feeds
the rate limiter and answers abuse questions. Rejected: dropping the address and user agent too, and leaving the
search text in traces.
