---
type: Decision
title: "Flows the port rewrites become state machines"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Flows the port rewrites"
  - "Every multi-step flow"
  - "New flows only"
recommended: "Flows the port rewrites"
answer: "Flows the port rewrites"
governs:
  - packages/access/web/src/SignIn/CodeStep.state.ts
---

## Question

The access web package has no `.state.ts` machine; its flows are loose atoms and booleans, with four copies of the email-code step ([report 08](../research/08-the-rules-an-auth-screen-obeys.md)). How much is remodelled as machines?

## Answer

Benjamin chose "Flows the port rewrites"; the agent recommended the same. Each flow whose screen this goal rewrites (sign-in, the second factor, the fresh sign-in, the code steps, enrolments) becomes one `<Stem>.state.ts` machine exporting `State`, `Message`, `Intent`, `initial` and `update`, read whole, with its atoms running the intents. A flow no screen change touches keeps its atoms.

## Rationale

- One machine per rewritten flow removes the duplicated code steps where the screens change anyway.
- Rejected, every multi-step flow: moves security-sensitive code no screen change needs into the one pull request.
- Rejected, new flows only: a rewritten screen would keep the loose booleans it is rewritten to lose.

## How to reverse

A new decision naming the flows to add or leave.
