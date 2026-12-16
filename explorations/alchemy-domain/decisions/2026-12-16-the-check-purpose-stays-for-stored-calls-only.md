---
type: Decision
title: "The model-call purpose Check stays for stored calls only"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#5
options:
  - "Keep for history"
  - "Retire the term"
  - "Leave Check as is"
recommended: "Keep for history"
answer: "Keep for history"
---

Asked while finishing usage-06, after [the AI check endpoint was removed](../../../decisions/2026-12-15-the-ai-check-endpoint-is-removed.md).

**Question:** Nothing sends the purpose `Check` any more, but `CallTaken` events stored with it still count against
their day, and its concept `check` ("Key check") is a ratified term of the closed scheme `inv:ModelCallPurposeScheme`.
What happens to the term?

**Answer:** I chose to keep it for history; the agent recommended the same. A new call is `View` or `Suggest`
(`ModelCallPurpose`, the purpose `TakeCall` is sent with). `CallTaken` keeps its own recorded purpose, `View`,
`Check` or `Suggest`, so a stored check call still decodes and still counts. The concept `check` stays in the scheme
with its ratified definition, which stays true of the calls stored under it; no term is retired.

**Why:**
- A stored call keeps the name of what it was for, and the allowance it counted against reads the same.
- Rejected, retiring the term: a version bump and release notes through the curator, and the stored calls would lose
  their purpose's name.
- Rejected, leaving `Check` sendable: a purpose no code sends would stay in the contract, and usage-06 would stay
  open.
