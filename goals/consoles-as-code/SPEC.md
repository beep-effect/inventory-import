---
type: Goal
title: Consoles as code
description: Move recurring GitHub and Cloudflare settings into Alchemy or authorized API commands.
status: active
from: explorations/agent-autonomy
---

# Consoles as code

Graduated on 2026-12-04 from the [agent-autonomy brief](../../explorations/agent-autonomy/BRIEF.md). Read [report 01](../../explorations/agent-autonomy/research/01-sign-in-and-secret-capture.md) and [report 02](../../explorations/agent-autonomy/research/02-where-work-waited.md) and [report 03](../../explorations/agent-autonomy/research/03-the-old-guidance.md) for the evidence behind this goal.

This goal is seeded and waits for Benjamin's word to start. [Start decision](../../explorations/agent-autonomy/decisions/2026-12-04-the-two-rewrites-start-at-once.md).

## Objective

An organization-owned private GitHub App mints one-hour tokens. A Cloudflare token based on the Create additional tokens template mints scoped, expiring tokens. After a one-time browser bootstrap for each, agents use Alchemy or an API for recurring settings and non-production rollout.

> **Do it yourself.** A secret, a token, a sign-in, a console setting, a deploy outside production, a push of a
> feature branch, a dev server, cleaning up your own merged worktree, and merging your own green pull request
> through the gate are yours to do. Do not plan a step for Benjamin that is one of these, and do not ask leave.

> **Still his.** A product or architecture decision. A production release and a production data export. And the
> hard stops, whatever a goal says: a payment method or paid plan; deleting or archiving a 1Password item or
> vault; deleting a repository, a database or a resource that holds data; adding or removing a member of an
> organization or account; DNS or registrar records of a live domain.

## Non-goals

- Production release and production export still require Benjamin's approval. Capture, sign-in and standing-authority mechanics belong to their own goals.
- Participant recruitment, scope approvals, protected pushes and external sends are outside console ownership. The standing-blocker register records those dependencies separately.

## Constraints

- Use `agent-sign-in` and `blind-secret-capture` for the two one-time console steps. Store the App key and token minting credential in 1Password and keep refs only.
- Record the owned account, environment, planned diff, permission scope and readback. Use Alchemy first where it owns the setting, then official APIs for supported settings.
- Respect the hard stops above, including live-domain DNS and account membership. Preserve the existing production approval path.

## Acceptance

- [ ] The GitHub App is registered and installed with recorded permissions and a stored key reference. An API witness shows a one-hour installation token and a scoped settings read or change.
- [ ] The Cloudflare bootstrap produces a vault reference. An API test mints an expiring scoped token and exercises an allowed Access edit and a denied out-of-scope operation.
- [ ] CI cache and CI speed show repository variables, the read secret and main-only write environment on GitHub. A cross-team 403 and a workstation-to-CI replay close the missing probes in report 02.
- [ ] Infra and release runbooks show reproducible Cloudflare profile and Alchemy state setup, GitHub environments and rulesets, dedicated-stage verification and a model-key reference or its recorded bypass. A scoped preview-token rotation reruns staging setup and produces a readback.
- [ ] Preview Access and staging acceptance show Zero Trust, a working email PIN, the Access policy and signup allowlist, and an agent-written staging admin item. A live preview and HTTP-to-HTTPS request witness Access and the redirect, with any production apply going through its approval gate.
- [ ] Reference-grade and the repository settings register show live rulesets, queue integration, auto-merge and branch deletion policy through readback. The already completed organization transfer is evidenced by its receipt.
- [ ] A doc-site deploy receipt and the hosted Alchemy move ledger show which procedural holds cleared. The ledger accounts for group act/confirm timing, pool gateway, Resend, Discord, conditional TypeSafe, analytics, pin widening, and the collector and existing Traits key where applicable.
- [ ] Review the report 02 register against the updated plans. Each console dependency has a readback or a named conditional trigger. Production release and export, human trials and the protected actions retain their recorded decision or approval.

## Decisions

- [Deploy and configure outside production](../../explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md)
- [Use helper commands for blind capture](../../explorations/agent-autonomy/decisions/2026-12-04-blind-capture-is-helper-commands.md)
- [Graduate all five goals](../../explorations/agent-autonomy/decisions/2026-12-04-five-goals-graduate.md)
- [GitHub API first and owner login for browser-only steps](../../explorations/agent-autonomy/decisions/2026-12-04-github-is-api-first-with-the-owner-login-in-a-vault.md)
- [Use password and one-time code and test passkeys](../../explorations/agent-autonomy/decisions/2026-12-04-sign-in-is-password-and-one-time-code.md)
- [Keep the packets here and open PRs in the changed repositories](../../explorations/agent-autonomy/decisions/2026-12-04-the-goals-live-here.md)
- [Preserve the hard stops](../../explorations/agent-autonomy/decisions/2026-12-04-the-hard-stops-are-money-deletion-people-and-dns.md)
- [Start two rewrites and seed the builds](../../explorations/agent-autonomy/decisions/2026-12-04-the-two-rewrites-start-at-once.md)
