---
type: Decision
title: "The import authorizes confirm plan expiry"
date: 2026-11-29
state: answered
---

I chose; the agent recommended the same. The import authorizes expiry before the D1 workflow can delete a staged
confirm plan. After 24 hours, the workflow asks the import's Durable Object whether the specific plan was used.
The import checks its committed confirm history and makes this decision in the same serialized path that accepts
a confirm.

The answer is `KeepAccepted` for a plan an accepted confirm referenced, including after the items were written or
the import was taken back. For an unused plan the import records that the confirm ID has expired and answers
`FencedUnused`. That decision is permanent for the same organization, import and confirm ID. A delayed press
with that ID can no longer be accepted. The workflow can delete only the staging generation it checked and retry
the delete if interrupted. If the import cannot answer or the lookup is ambiguous, the workflow retries and keeps
the plan. A new press uses a new confirm ID.
