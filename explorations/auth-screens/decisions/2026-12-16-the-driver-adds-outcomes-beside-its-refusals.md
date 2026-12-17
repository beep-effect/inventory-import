---
type: Decision
title: "The browser driver adds outcomes beside its refusals"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Add cases beside refusals"
  - "Outcome unions throughout"
  - "Leave the driver"
recommended: "Add cases beside refusals"
answer: "Add cases beside refusals"
governs:
  - packages/drivers/better-auth/src/BetterAuthClient.schema.ts#FreshSignInNeeded
  - packages/drivers/better-auth/src/BetterAuthClient.schema.ts#PromptCancelled
  - packages/drivers/better-auth/test/BetterAuthClient.outcomes.test.ts
---

## Question

The browser's Better Auth driver turns every non-success into one `BetterAuthRefused` with a code. A second factor asked and a fresh sign-in needed are not refusals. How does the driver say them?

## Answer

Benjamin chose "Add cases beside refusals"; the agent recommended the same. `BetterAuthRefused` stays, with a sentence per code. Tagged cases are added for what is not a refusal: a second factor asked, a fresh sign-in needed, and a prompt the person cancelled. Screens match them with the union's own match.

## Rationale

- Keeps the sentence per refusal code, which tells a wrong code from an expired one ([report 06](../research/06-better-auth-ui-in-effect.md)).
- Rejected, better-auth-ui's outcome unions throughout: its `Rejected` flattens those refusals into one.
- Rejected, leaving the driver: every screen would read codes to find what is not a failure.

## How to reverse

A new decision; the cases live in the driver's schema.
