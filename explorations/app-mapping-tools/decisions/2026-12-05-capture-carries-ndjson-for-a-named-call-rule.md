---
type: Decision
title: "Capture carries NDJSON for a named call rule"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Only for a named call rule"
  - "Never"
recommended: "Only for a named call rule"
answer: "Only for a named call rule"
---

# Capture carries NDJSON for a named call rule

I chose; the agent recommended the same.

The own app's model service sends `application/x-ndjson` and streams its reply in the same type. Capture read only a
JSON or GraphQL body and refused every streamed reply, so the import's review could not load under it
([trial record](../../../goals/app-mapping-tools/history/2026-12-05-trial-7.md)).

- A request body of `application/x-ndjson` passes only under a call rule that names its method and route. Under a
  create, update, delete or child rule, or with no rule, it is refused.
- Each non-empty line must be a JSON object and must pass the guard's body checks for that rule, as a JSON body would.
  One line that fails refuses the request. A body with no line is refused.
- Capture sends each line in canonical JSON, the bytes the guard judged.
- The reply may be a stream of `application/x-ndjson` only for such a request. Every other streamed reply is still
  refused.
