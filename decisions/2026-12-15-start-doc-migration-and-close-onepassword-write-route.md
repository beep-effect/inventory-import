---
type: Decision
title: "Start doc-migration Steps 5–6 and close out onepassword-write-route, keeping federated-knowledge held"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Start doc-migration Steps 5–6 + close out onepassword-write-route — Launch package-by-package doc-loop sweeps to drain the 110 remaining doc ledgers (steering clear of doc-link-inventory files) and run a quick closeout pass on onepassword-write-route; keep federated-knowledge held."
  - "Start doc-migration Steps 5–6 only — Drain the 110 remaining doc ledgers now that doc-loop is complete; leave onepassword-write-route, repository-acceptance Step 7, and federated-knowledge for later."
  - "Tackle repository-acceptance Step 7 + onepassword-write-route — Fix the ResultStep Take-back waiting bug for a 10/10 staging rerun and close onepassword-write-route; hold doc-migration until doc-link-law lands."
  - "None of these right now — Keep focus on the newly graduated/follow-on tracks from Questions 1–3 and keep federated-knowledge held."
recommended: "Start doc-migration Steps 5–6 + close out onepassword-write-route — Launch package-by-package doc-loop sweeps to drain the 110 remaining doc ledgers (steering clear of doc-link-inventory files) and run a quick closeout pass on onepassword-write-route; keep federated-knowledge held."
answer: "Start doc-migration Steps 5–6 + close out onepassword-write-route — Launch package-by-package doc-loop sweeps to drain the 110 remaining doc ledgers (steering clear of doc-link-inventory files) and run a quick closeout pass on onepassword-write-route; keep federated-knowledge held."
---

# Start doc-migration Steps 5–6 and close out onepassword-write-route, keeping federated-knowledge held

## Question

Which idle active goals should join this wave ([doc-migration](../goals/doc-migration/SPEC.md) Steps 5–6 now unblocked by `doc-loop`, [onepassword-write-route](../goals/onepassword-write-route/SPEC.md)'s final two unchecked acceptance boxes, or `repository-acceptance` Step 7's Take-back bug), keeping [federated-knowledge](../explorations/federated-knowledge/README.md) held?

## Answer

Start doc-migration Steps 5–6 + close out onepassword-write-route — Launch package-by-package doc-loop sweeps to drain the 110 remaining doc ledgers (steering clear of doc-link-inventory files) and run a quick closeout pass on onepassword-write-route; keep federated-knowledge held. Benjamin chose; the agent recommended the same.

## Rationale

`doc-loop` merged in PR #1771, unblocking Steps 5–6 of [doc-migration](../goals/doc-migration/PLAN.md) on disjoint package ledgers while steering clear of the active `doc-link-inventory` lane, and [onepassword-write-route](../goals/onepassword-write-route/SPEC.md) has all six plan steps done and needs only verification/closeout of its remaining two acceptance checks. Leaving `repository-acceptance` Step 7 for later avoids colliding with `alchemy-domain-uptake` web/Result work (`#1805`+), and [federated-knowledge](../explorations/federated-knowledge/decisions/2026-12-14-federated-knowledge-stays-held-until-brief-read.md) stays held until Benjamin reads its brief.

- **Rejected — Start doc-migration Steps 5–6 only:** Leaves [onepassword-write-route](../goals/onepassword-write-route/SPEC.md) two checks short of completion.
- **Rejected — Tackle repository-acceptance Step 7 + onepassword-write-route:** Delays draining doc-migration ledgers and risks touching UI screens while `alchemy-domain-uptake` is still finishing Moves 3–4.
- **Rejected — None of these right now:** Misses a low-risk closeout and parallelizable doc cleanup.

## How to reverse

Stop or reprioritize either lane by updating [doc-migration](../goals/doc-migration/PLAN.md) or [onepassword-write-route](../goals/onepassword-write-route/PLAN.md), or record a confirmation decision to graduate [federated-knowledge](../explorations/federated-knowledge/README.md).
