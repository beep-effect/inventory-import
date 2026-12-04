---
type: Goal
title: "auth-provider-foundations"
description: "Prove transactional Better Auth provisioning beside D1 and one Cloudflare-delivered sign-in code on a dedicated integration stage."
status: active
from: explorations/better-auth
---

# Authentication provider foundations

Benjamin [signed the brief](../../explorations/better-auth/decisions/2026-12-03-better-auth-brief-matches.md) on 2026-12-03. The [dedicated stage declarations](history/2026-12-03-dedicated-stage.md) have been exercised locally.

## Objective

Prove that Inventory can run Better Auth on a transactional PostgreSQL store beside D1, revoke a synthetic member across both Workers, and sign an existing account back into its organization using a delivered email code. Produce evidence that lets Benjamin decide whether to adopt the store. The [exploration brief](../../explorations/better-auth/BRIEF.md) sets the scope and names later plugin journeys. [Provider decisions](../../explorations/better-auth/README.md)

## First vertical slice

1. Describe a dedicated stage in the existing [infra stage model](../../packages/infra/src/Stage.schema.ts). Give the site a stable origin, a synthetic D1, a Neon branch and a Cloudflare Hyperdrive connection configured for current authorization reads. Use the disposable synthetic parent dataset when branching. Keep the model Worker private. Verify the effective binding names and origin with the real Worker entrypoints. [Pinned Alchemy and Distilled source inventory](../../explorations/better-auth/research/02-provider-foundations.md)
2. Extend the Better Auth construction at the data adapter boundary. Use the app's pinned SDK, actual PostgreSQL interactive transactions, shared cookie configuration and stable user and member IDs. Assert both Workers authenticate the same cookie, each resolves the same current actor, and the site remains the owner of browser session renewal. Exercise the SCIM HTTP method set through the real router and a connection scoped to one test organization. [Current adapter](../../packages/access/host/src/AuthDatabase.config.ts) · [Model sign-in](../../apps/model/src/SignIn.layer.ts) · [SCIM requirements](https://better-auth.com/docs/plugins/scim)
3. Put the directory update through the existing or approved Access membership authority. Keep a retryable, uniquely identified record of cross-store work where required and define the point after which a caller is refused. Authentication tables, product membership state and D1 references need an explicit owner each. Demonstrate failure after the first durable write, restart, replay and reconciliation. Use the architecture's current People path or its accepted successor according to the state of Move 6 when implementation starts. [Membership decisions 20–22](../../explorations/alchemy-domain/DECISIONS.md) · [Migration baseline](../../explorations/better-auth/research/01-current-access.md)
4. Add a controlled email OTP through Access. Provision its sending subdomain and Worker binding through Alchemy where supported, wait for actual provider readiness and verify the resulting stage configuration. Use an existing approved synthetic account and a controlled mailbox. The successful flow reaches that account's previous organization and roster. [OTP admission decision](../../decisions/2026-12-03-first-email-otp-existing-account.md)

## Acceptance

- [ ] A second plan or apply against the same synthetic stage preserves the intended database, branch, routing, sender and bind targets. Readback names the operating stage without exposing credentials. The operator records hostname, permitted cost, destination owner and cleanup disposition before the hosted run.
- [ ] An actual SCIM resource request succeeds using the PostgreSQL adapter. A deliberately aborted native transaction leaves no partial user, group, link or resulting grant. Reapplying an accepted lifecycle change produces the same access outcome. Where the deployed SDK returns a documented refusal for an unimplemented method, record that separately from a successful provision.
- [ ] Starting with the same synthetic member active in two organizations and another active admin in each, deactivating its directory assignment in A denies the next A read, write and live update. A review already open cannot confirm. Its prior actor ID and Activity line still resolve for an authorized reviewer. The same person's B membership remains usable. Record how both Workers behaved, including during projection delay.
- [ ] Capture write counts and stable identifiers for a synthetic pre-upgrade draft, historical unlinked member, inventory row and audit line before and after migration, repeated migration, and rollback rehearsal. Check the ordinary People, current-session, model and Catalog entrypoints. Prove isolation using a second organization. Revoked access must remain revoked after rollback. A failed migration or inconsistent authority leaves the synthetic stage closed until reconciled.
- [ ] In a dedicated hosted integration stage, an operator receives the email and uses its code in the sign-in UI. The established account and organization are visible. Unknown addresses create no account. Reused and expired codes fail. Local capture and a provider's accepted-send response are separate from inbox delivery and successful redemption.
- [ ] Local and pull-request configurations pass with synthetic provider layers. Hosted-only credentials, test OTP capture, provider secret values and actual codes stay out of browser bundles, telemetry, CI output and proof records. Unknown provider availability and account entitlements are recorded until verified.
- [ ] The closing assessment identifies measured latency on the two-Worker access path, auth and D1 data ownership, deployment/rollback order, remaining blockers, teardown results and whether the trial supports adopting the store. Production cutover requires its own decision and representative upgrade evidence.

## Non-goals

The first external client after this goal is a [read-only MCP client](../../decisions/2026-12-03-read-only-mcp-first.md). Its [issuer decision](../../explorations/better-auth/decisions/2026-12-03-jwt-consumer-boundary.md) preserves browser and model sessions. Other sign-in methods, broad enterprise onboarding, new global permissions, paid billing, provider account enrollment and production data changes are separate milestones. The trial can use an existing signup-approved fixture and an additional active admin while organization founding and last-admin policy are settled in their owning packets.

## Constraints

Refresh the package pin, Drizzle migration baseline and state of [Move 6](../alchemy-domain-uptake/PLAN.md) at kickoff. Use the repo’s schema, Effect import, deployment and 1Password conventions. Stage creation and external delivery are future implementation steps. A new paid account, plan upgrade, customer contact or production cutover needs its actual owner and scope settled before action.

## Decisions

- [Trial a transactional store alongside D1](../../explorations/better-auth/decisions/2026-12-03-transactional-auth-storage-trial.md) using [Neon and Cloudflare Email](../../explorations/better-auth/decisions/2026-12-03-neon-and-cloudflare-email.md).
- Prove delivery on a [dedicated integration stage](../../explorations/better-auth/decisions/2026-12-03-dedicated-auth-integration-stage.md) with [one existing approved account](../../decisions/2026-12-03-first-email-otp-existing-account.md).
- [The handoff is the implementation-ready goal](../../explorations/better-auth/decisions/2026-12-03-provider-goal-is-the-handoff.md). [Benjamin signed the brief](../../explorations/better-auth/decisions/2026-12-03-better-auth-brief-matches.md).
