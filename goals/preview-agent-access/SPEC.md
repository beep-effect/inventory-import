---
type: Goal
title: "preview-agent-access"
description: "An agent can open a pull request's preview through its Cloudflare Access gate with a service token kept in 1Password, so a proof that says \"on the preview\" can be checked without Benjamin's email code; the email policy stays for people."
status: active
from: explorations/verification-ladder
---

# `preview-agent-access`

Seeded on 2026-12-13 by Benjamin's
[decision](../../explorations/verification-ladder/decisions/2026-12-13-agents-get-a-service-token-path-through-preview-access.md),
after `goals/take-back-agreement` closed with its fix not seen on the preview
([history](../take-back-agreement/history/2026-12-11-not-seen-on-the-preview.md)). It enters one in, one out
([decision](../../explorations/ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md)).
[PLAN.md](PLAN.md) has the steps.

## Objective

1. Each preview's Access application (`access.policies` in `packages/infra/src/Inventory.stack.ts`) carries a second
   allow policy, for one Cloudflare Access service token, beside the email policy of `PREVIEW_ACCESS`.
2. The token's client id and secret live in 1Password, referenced from `packages/infra/env/op.env.local`, and reach
   the `preview` environment the way `PREVIEW_ACCESS` does; no value is in the repository, which is public.
3. The journeys (`bun run beep app journey …`) can be pointed at a preview: they send the token's headers and sign in
   with a preview test account, so `journey take-back --cut-off` runs against a pull request's preview.

## Non-goals

- Any gate on staging or production.
- Removing or loosening the email policy for people.

## Constraints

- **Design order.** Schema first, then the `Context.Service` contract, then the implementation (`CLAUDE.md`).
- **Secrets.** The token is minted and stored by the agent through the `op` shim, never printed, never in an argument.
- **Checked on a preview,** from a real pull request's preview, by an agent run with no email code.

## Acceptance

- [ ] A preview's plan shows the service-token policy beside the email one, and a preview reached with the token's
      headers answers the app (not the Access login), while one reached without them still asks for the email.
- [ ] The token is in 1Password and the `preview` environment, referenced and never printed.
- [ ] A journey run against a pull request's preview passes, and its record names the preview's address.
- [ ] Every pull request of the goal names `goals/preview-agent-access` and is merged through
      `bun run beep pr merge <n> --wait --head <sha>`.
- [ ] `bun run beep goals done preview-agent-access` prints `goals/preview-agent-access: complete`.

## Decisions

- [Agents get a service-token path through the previews' Access gate](../../explorations/verification-ladder/decisions/2026-12-13-agents-get-a-service-token-path-through-preview-access.md)
