---
type: Decision
title: "Keep Step 9 doing after hosted trial-social until Benjamin runs live Microsoft and One Tap sign-ins"
date: 2026-12-12
state: answered
chose: orchestrator
asked: delegated
options:
  - "Keep Step 9 doing after hosted trial-social until Benjamin runs live Microsoft and One Tap sign-ins"
  - "Mark Step 9 done after hosted trial-social and credit slow tests with held live-callback gaps"
recommended: "Keep Step 9 doing after hosted trial-social until Benjamin runs live Microsoft and One Tap sign-ins"
answer: "Keep Step 9 doing after hosted trial-social until Benjamin runs live Microsoft and One Tap sign-ins"
decides: goals/better-auth-plugins#9
---

# Keep Step 9 `doing` after hosted `trial-social` until Benjamin runs live Microsoft and One Tap sign-ins

**Question.** Should Step 9 (`Google`, `Microsoft`, and `Google One Tap`, [SPEC.md](../SPEC.md) lines 43–45) move to `done` after automated hosted `trial-social` and `SocialSignIn.slow.test.ts`, or stay `doing` while live interactive Microsoft and Google One Tap browser sign-ins wait on Benjamin?

**Answer.** Keep Step 9 doing after hosted trial-social until Benjamin runs live Microsoft and One Tap sign-ins, chosen by the orchestrator under Benjamin's delegation while he is away.

**Rationale.** Live provider callbacks are the core of Step 9, so Step 13's TXT-admission credit precedent does not apply here. Agents do not hold personal Google or Microsoft passwords, cannot create Google accounts ([The Google proof signs in with one of Benjamin's own side accounts](2026-12-09-the-google-proof-signs-in-as-benjamin.md)), and may not add tenant users in OppoldIPLaw ([The Entra SSO proof signs in with Benjamin's existing tenant account](2026-12-09-the-entra-proof-signs-in-as-benjamin.md)). After `trial-social` passes on the hosted integration stage, `PLAN.md` row 9 remains `doing` (matching Steps 16, 18, and 19) until Benjamin runs the remaining live interactive callbacks:

1. Live Microsoft social callback (`/api/auth/callback/microsoft`) and a changed Microsoft address keeping the same person.
2. Live unapproved-account Google refusal callback (`/api/auth/callback/google` with an address not seeded in Inventory).
3. Live signed-in Google One Tap prompt reaching `usr_google_member`.

**Reversal.** Once Benjamin completes those live browser checks against a deployed integration stage and their receipts are recorded in `goals/better-auth-plugins/history/`, Step 9 moves to `done`.
