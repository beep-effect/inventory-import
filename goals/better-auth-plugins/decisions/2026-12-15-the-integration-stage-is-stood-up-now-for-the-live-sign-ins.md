---
type: Decision
title: "The integration stage is stood up now for the live sign-ins"
date: 2026-12-15
state: answered
decides: goals/better-auth-plugins#9
chose: benjamin
asked: dialog
options:
  - "Stand up the stage now"
  - "Agents try trial accounts"
  - "Not now"
recommended: "Stand up the stage now"
answer: "Stand up the stage now"
---

# The integration stage is stood up now for the live sign-ins

I chose; the agent recommended the same.

## Question

[Step 9](../PLAN.md) passed its hosted checks on 2026-12-12 and
[stays `doing`](2026-12-12-step-9-holds-live-interactive-sign-ins.md) until I run three live sign-ins with my own
Microsoft and Google sessions ([what is left](../history/2026-12-12-integration-trial-social.md)): a Microsoft
sign-in, with a changed Microsoft address keeping the same person; a Google account Inventory does not know being
refused; and Google One Tap signing in the seeded Google member. The integration stage is removed after each run.
How do I want to do them?

## Answer

Stand up the stage now. An agent deploys the non-production `auth-integration` stage, sends me its address with the
three things to do, reads the stored records back afterwards and removes the stage.

## Rationale

It asks about ten minutes of me and touches nothing in production. Step 9 is one of the last steps that keep
`goals/better-auth-plugins` open.

- **Rejected: Agents try trial accounts.** It would replace
  [my choice to run the sign-ins myself](2026-12-14-agents-run-stripe-and-dub-benjamin-runs-the-sign-ins.md), and a
  CAPTCHA or a device approval could still send one back to me.
- **Rejected: Not now.** Step 9 would stay `doing` with nothing deployed.

## How to reverse

Remove the stage without the sign-ins and record a new decision to hold step 9.
