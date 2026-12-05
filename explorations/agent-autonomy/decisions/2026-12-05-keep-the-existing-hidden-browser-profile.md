---
type: Decision
title: "Keep the existing hidden browser profile for signed-in secret capture"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the existing profile"
  - "Use a separate capture profile"
recommended: "Keep the existing profile"
answer: "Keep the existing profile"
---

# Keep the existing hidden browser profile for signed-in secret capture

## Question

Which profile should the hidden browser use when capturing a secret from a site that requires sign-in?

## Answer

Keep the existing profile. Let the hidden browser service manage capture and keep its current keyring and sign-ins.
This applies to the signed-in route in [blind secret capture step 4](../../../goals/blind-secret-capture/PLAN.md).

## How to reverse

Benjamin can choose a separate capture profile and sign in to each site there.
