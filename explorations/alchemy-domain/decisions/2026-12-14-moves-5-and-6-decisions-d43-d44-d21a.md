---
type: Decision
title: "Moves 5 and 6 settled: press-triggered suggestions (D43), one call per pass (D44), operator FoundOrganization on AdminApi (D21a)"
date: 2026-12-14
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake
options:
  - "Adopt all three now: press-triggered (D43), 1 call/pass (D44), operator FoundOrganization on AdminApi (D21a)"
  - "Adopt D43 and D44 now, leave D21a open until Move 6 opens"
  - "Wait to answer D43, D44, and D21a until Moves 5 and 6 open"
recommended: "Adopt all three now: press-triggered (D43), 1 call/pass (D44), operator FoundOrganization on AdminApi (D21a)"
answer: "Adopt all three now: press-triggered (D43), 1 call/pass (D44), operator FoundOrganization on AdminApi (D21a)"
---

# Moves 5 and 6 settled: press-triggered suggestions (D43), one call per pass (D44), operator FoundOrganization on AdminApi (D21a)

## Question

Moves 5 (`Upload`, suggestions saga, lists, `ImportHistory`) and 6 (`Organization`, `Member`, `MemberEmail`, `AdminApi`) of [alchemy-domain-uptake](../../../goals/alchemy-domain-uptake/PLAN.md) wait on three open decisions recorded in [DECISIONS.md](../DECISIONS.md) and [BRIEF.md](../BRIEF.md):

- **Decision 43 (Move 5):** Do suggestions start on the person's button press, or automatically on upload/finish?
- **Decision 44 (Move 5):** How many calls does one suggestion pass consume from the 40 calls/day allowance?
- **Decision 21a (Move 6):** With Better Auth's organization writes closed under decision 21 so sign-up no longer founds an organization, does the operator found each organization through `FoundOrganization` on `AdminApi` for an existing account, and using an explicit operator actor before any `Member` row exists?

Should all three be settled now so agents can run Moves 5 and 6 uninterrupted once Moves 3 and 4 complete?

## Answer

Adopt all three now: press-triggered (D43), 1 call/pass (D44), operator FoundOrganization on AdminApi (D21a). Benjamin chose; the agent recommended the same. Specifically:

1. **Decision 43:** Suggestions start on the person's press, matching existing product behavior.
2. **Decision 44:** One suggestion pass consumes 1 call from the 40/day allowance, matching today's accounting.
3. **Decision 21a:** The operator founds each organization via `FoundOrganization` on `AdminApi` for an existing account, using an explicit operator actor before any `Member` row exists.

## Rationale

Adopting the brief's defaults upfront lets agents flow directly from Moves 3 and 4 into Moves 5 and 6 without stopping mid-goal for expected domain choices.

- **Rejected — Adopt D43/D44 only / Wait until Moves 5 and 6 open:** Leaves Move 6 (or both Moves 5 and 6) paused later for straightforward brief confirmations.

## How to reverse

Record a new decision adjusting suggestion triggering, allowance billing per pass, or `AdminApi` organization founding before or during Moves 5 and 6.
