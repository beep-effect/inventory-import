---
type: Goal
title: Security audit
description: Repair verified security findings from the inventory-import audit and review each committed repair until reviewers identify no further issue or improvement.
status: active
from: explorations/ideal-architecture
---

# Security audit

Benjamin opened this goal on 2026-12-04 and requested one pull request containing the packet and every repair.

## Objective

Continue the review of the inventory application's request guards, session and tenant boundaries, model forwarding, deployment credentials and dependencies. Start with the two advisories and the shared staging credential identified in the first audit. Record evidence, the affected boundary and the verification for each finding.

## Non-goals

Production releases, changes to live account ownership, and staging migration or activation are outside this pull request.

## Constraints

Use the [review and fix loop](../../.agents/skills/quality-review-fix-loop/SKILL.md). Each read-only panel reviews a committed tree. Commit and verify its repairs before the next panel. An actionable enhancement keeps the round open. A change to an existing architecture decision goes to Benjamin.

## Acceptance

- [x] A frozen install and `bun audit` confirm that the dependency advisories have been addressed.
- [x] The provisioned staging destination has its own account and deploy credential. The preview token's scoped account policies exclude this destination. Legacy staging remains in the preview account pending cutover.
- [x] The security and tenancy Vitest suites and checks for each repaired boundary pass.
- [ ] The review inventory names each round's commit and disposition. A fresh panel identifies zero findings and enhancements in scope.
- [ ] `bun run check` and the publication preflight pass. The packet and repairs are published in one pull request.

## Decisions

The [security standard](../../docs/standards/security.md) governs the app. Benjamin [chose separate staging credentials](../../explorations/ideal-architecture/decisions/2026-12-04-isolate-staging-from-pull-request-previews.md) during this review.

Benjamin [chose to preserve provider telemetry and move the live-read member into the redacted query](../../explorations/ideal-architecture/decisions/2026-12-05-keep-cloudflare-telemetry-and-redact-the-live-read-member-query.md).
