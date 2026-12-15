---
type: Decision
title: "Benjamin confirms the twelve delegated choices and the packet graduates"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Confirm 12, graduate"
  - "Confirm 12, hold graduation"
  - "Change some choices"
  - "Keep it held"
recommended: "Confirm 12, graduate"
answer: "Confirm 12, graduate"
confirms:
  - "explorations/federated-knowledge/decisions/2026-12-09-a-cleared-proposal-reuses-its-dependency-reason-code"
  - "explorations/federated-knowledge/decisions/2026-12-09-a-proposal-starting-later-than-submit-time-is-refused"
  - "explorations/federated-knowledge/decisions/2026-12-09-accepting-a-proposal-closes-matching-pending-proposals"
  - "explorations/federated-knowledge/decisions/2026-12-09-adopt-the-recommended-screen-vocabulary"
  - "explorations/federated-knowledge/decisions/2026-12-09-any-organization-admin-with-a-passkey-can-rule"
  - "explorations/federated-knowledge/decisions/2026-12-09-only-probes-on-cited-evidence-raise-a-plan-challenge"
  - "explorations/federated-knowledge/decisions/2026-12-09-passkeys-stay-in-the-existing-postgresql-auth-store"
  - "explorations/federated-knowledge/decisions/2026-12-09-plan-for-two-passkeys-from-the-start"
  - "explorations/federated-knowledge/decisions/2026-12-09-reject-proposal-accepts-a-closed-list-of-return-reasons"
  - "explorations/federated-knowledge/decisions/2026-12-09-the-pilot-starts-with-six-reason-codes"
  - "explorations/federated-knowledge/decisions/2026-12-09-the-pulse-counts-open-steps-of-active-goals"
  - "explorations/federated-knowledge/decisions/2026-12-09-unknown-is-not-a-claimable-state"
supersedes:
  - "explorations/federated-knowledge/decisions/2026-12-10-graduation-waits-for-benjamin-to-read-the-brief"
  - "explorations/federated-knowledge/decisions/2026-12-14-federated-knowledge-stays-held-until-brief-read"
  - "decisions/2026-12-15-launch-agent-loop-step-3-and-hold-federated-knowledge#federated-knowledge held until Benjamin reads BRIEF.md"
---

# Benjamin confirms the twelve delegated choices and the packet graduates

## Question

[BRIEF.md](../BRIEF.md) is complete with no open design question, and twelve choices were made for Benjamin while he
was away from 2026-12-10 to 2026-12-14. Graduation was held three times until he had read the brief
([December 10](2026-12-10-graduation-waits-for-benjamin-to-read-the-brief.md),
[December 14](2026-12-14-federated-knowledge-stays-held-until-brief-read.md), and earlier on
[December 15](../../../decisions/2026-12-15-launch-agent-loop-step-3-and-hold-federated-knowledge.md), whose launch of
agent-loop step 3 stands). Later on 2026-12-15 he was shown a digest of
the brief (the problem, the three goals, what the pilot leaves out) and each of the twelve choices in one line, with a
link to the brief, and was asked whether he confirms the twelve and lets the packet graduate.

## Answer

Confirm 12, graduate. Benjamin chose it, as the agent recommended. He answered after the digest; he did not say
whether he read the brief in full.

The twelve choices are his now:

1. [The pilot starts with six reason codes](2026-12-09-the-pilot-starts-with-six-reason-codes.md).
2. [A Cleared proposal reuses its dependency reason code](2026-12-09-a-cleared-proposal-reuses-its-dependency-reason-code.md).
3. [Accepting a proposal closes matching pending proposals](2026-12-09-accepting-a-proposal-closes-matching-pending-proposals.md).
4. [Unknown is not a claimable state](2026-12-09-unknown-is-not-a-claimable-state.md).
5. [RejectProposal accepts a closed list of return reasons](2026-12-09-reject-proposal-accepts-a-closed-list-of-return-reasons.md).
6. [A proposal starting later than submit time is refused](2026-12-09-a-proposal-starting-later-than-submit-time-is-refused.md).
7. [Only probes on cited evidence raise a plan challenge](2026-12-09-only-probes-on-cited-evidence-raise-a-plan-challenge.md).
8. [The pulse counts open steps of active goals](2026-12-09-the-pulse-counts-open-steps-of-active-goals.md).
9. [Adopt the recommended screen vocabulary](2026-12-09-adopt-the-recommended-screen-vocabulary.md).
10. [Any organization admin with a registered passkey can rule](2026-12-09-any-organization-admin-with-a-passkey-can-rule.md).
11. [Passkeys stay in the existing PostgreSQL auth store](2026-12-09-passkeys-stay-in-the-existing-postgresql-auth-store.md).
12. [Plan for two passkeys registered from the start](2026-12-09-plan-for-two-passkeys-from-the-start.md).

The packet graduates. Its first goal, `knowledge-domain`, is seeded when an active goal slot opens, as the brief's
no-gos say; this decision starts no work by itself.

## Rationale

`knowledge-domain` is proved in memory by fifty-four tests and adds no service, no screen and no running cost. Each
of the twelve choices is narrow and can be reversed by a new decision before the code that depends on it is written.

- **Rejected: Confirm 12, hold graduation.** It would have left the packet an exploration with nothing left to
  decide.
- **Rejected: Change some choices.** He named none to change.
- **Rejected: Keep it held.** The three holds waited for him to look at the brief, and he has now answered on it.

## How to reverse

Record a new decision that replaces any one of the twelve, or one that drops or pauses `knowledge-domain` before it
is seeded.
