---
type: Decision
title: The production HTTPS redirect is a host-scoped Page Rule
date: 2026-12-06
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#4
options:
  - "Host-scoped Page Rule"
  - "Zone-wide Always Use HTTPS"
  - "Ruleset owning the phase"
recommended: "Host-scoped Page Rule"
answer: "Host-scoped Page Rule"
---

# The production HTTPS redirect is a host-scoped Page Rule

## Question

The `beep-effect.com` zone's `http_request_dynamic_redirect` phase already holds the beep-effect website's rule that
sends `www.beep-effect.com` to the apex, and Alchemy's Ruleset resource owns a whole phase, so its apply would
overwrite that rule. How is `inventory.beep-effect.com`'s HTTP-to-HTTPS redirect built?

## Answer

I chose a Page Rule that applies Always Use HTTPS to `http://inventory.beep-effect.com/*` only; the agent recommended
the same. It touches no other rule or host. Page Rules are Cloudflare's legacy product, and the Free plan allows three;
this is the zone's only one. The zone-wide setting would also force HTTPS on the apex and `www`, and a Ruleset owning
the phase would have two stacks writing one phase. The production apply stays mine
([the redirect decision](2026-12-06-the-https-redirect-is-added-as-code-and-benjamin-approves-the-apply.md)).

## How to reverse

Remove the Page Rule from `packages/infra/src/Inventory.stack.ts` and apply production with my approval; its delete
removes only that rule.
