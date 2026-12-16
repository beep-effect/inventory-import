---
type: Exploration
title: Better Auth for inventory
description: How the Access slice can support personal, enterprise and machine authentication and which cloud resources those paths require.
status: graduated
stage: graduated
next: auth-provider-foundations is done. The remaining capabilities of the capture are carried by better-auth-plugins.
---

# Better Auth for inventory

Benjamin wants cloud-provider requirements established first, followed by a migration of existing authentication and authorization where the requested Better Auth features overlap them.

The [original request](CAPTURE.md) sets the scope. The [signed brief](BRIEF.md) maps the work to vertical slices and names the first proof for each.

## Research

| Report | What it answers |
| --- | --- |
| [Current access](research/01-current-access.md) | Where authority lives today, which moves already have rulings, and what must survive migration |
| [Provider foundations](research/02-provider-foundations.md) | Alchemy resources, Distilled operations, external registrations and staged proof |
| [Plugin coverage](research/03-plugin-coverage.md) | 35 requested capabilities including protocol and organization subfeatures, checked against the application pin |
| [Issuer and API reference](research/04-issuer-and-api-reference.md) | Why JWT depends on the caller and what happened when both OpenAPI generators ran |
| [Design alternatives](research/05-design-alternatives.md) | Thirty independently generated candidates and the three proofs selected for closer examination |

## Decisions

- [Trial a transactional auth store beside D1](decisions/2026-12-03-transactional-auth-storage-trial.md) with [Neon, Hyperdrive and Cloudflare Email](decisions/2026-12-03-neon-and-cloudflare-email.md).
- Use a [dedicated integration stage](decisions/2026-12-03-dedicated-auth-integration-stage.md) and prove email OTP for [one existing approved account](../../decisions/2026-12-03-first-email-otp-existing-account.md).
- [Issue tokens for OAuth and MCP only](decisions/2026-12-03-jwt-consumer-boundary.md). The [first external client](../../decisions/2026-12-03-read-only-mcp-first.md) can list items for one consenting member's organization.
- [Hand back an implementation-ready goal](decisions/2026-12-03-provider-goal-is-the-handoff.md). The brief lists later decisions with their triggers and preserves the People cutover's existing membership authority.

## Trail

- 2026-12-03. Opened the packet, traced both Workers, compared the three reference projects with installed pins, ran the five-frame ADHD exercise and checked both OpenAPI generators on a local fixture.
- 2026-12-03. Benjamin selected the isolated store trial, issuer boundary, providers, external client, controlled stage, OTP admission policy and handoff scope.

- 2026-12-03. Benjamin [signed the brief](decisions/2026-12-03-better-auth-brief-matches.md). Graduated to [auth-provider-foundations](../../goals/auth-provider-foundations/SPEC.md), with all implementation steps pending.

- 2026-12-04. Step 4 returned a [cross-organization session decision](research/06-scoped-deactivation.md) to the exploration.
- 2026-12-05. The foundations goal merged and Benjamin asked for [better-auth-plugins](../../goals/better-auth-plugins/SPEC.md), which carries every remaining capability of the capture.

## Goals

List this packet’s goals and their status with `bun run beep docs links explorations/better-auth`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/better-auth[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.
