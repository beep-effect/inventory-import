---
type: Plan
title: Security audit plan
description: The dependency repairs, verification and successive reviewer rounds for the inventory security audit.
---

# Security audit plan

| # | Step | Status |
| --- | --- | --- |
| 1 | Repair the two dependency advisories and establish the checked baseline. | done |
| 2 | Provision the isolated staging credential and verify its account boundary. | done |
| 3 | Run all ten reviewer roles, fix each verified item and commit before the next review. | done |
| 4 | Verify the final round and publish the one pull request. | done |

The first audit ran on `1ac8f3083`. This branch began at `c72e1e9aa`. The earlier pass found the affected ws and minimatch packages in the lockfile. It verified the shared preview and staging credential in source. Its sixteen security tests and three tenancy tests passed locally.

## Staging cutover

Benjamin chose to [preserve existing staging records](../../explorations/ideal-architecture/decisions/2026-12-04-preserve-staging-at-account-cutover.md). The isolated destination and its token policy are verified. Legacy staging remains in the preview account, and GitHub's legacy staging settings still point there. The workflow guard takes effect when the change reaches the default branch. Until the cutover is verified, keep GitHub pointed at the legacy stage and leave the activation variable unset. The preview credential can still reach the legacy data in its own account.

The [December 5 rehearsal receipt](history/2026-12-05-staging-restore-rehearsal.md) records the isolated D1 restore and the source model inventory. SECURITY_AUDIT (2) owns the rehearsal. The [private model rehearsal procedure](history/2026-12-05-private-model-rehearsal.md) covers the copy of catalog and usage objects. Model continuity and isolated state adoption remain open.

1. Identify three distinct accounts in the provider control plane. Verify the preview token belongs exclusively to its account. Record the result without token values or account identifiers. Keep staging credentials in the protected staging environment.
2. Inventory the source database, model namespaces, bindings and migration versions. Rehearse a restore into isolated storage. The repository's D1 export does not cover model history in Durable Objects. Establish a supported transfer for the catalog and usage models, including command receipts and pending work, before switching traffic.
3. For the final transfer, quiesce old writes and drain pending work. Compare a consistent source checkpoint with the destination, including seeded rows, every chunk of in-progress imports, per-table counts and content integrity, model history, receipts and projection positions. Record only aggregate verification results. Reconcile the app and model Workers' database bindings and verify sign-in, tenant isolation and existing imports on the isolated stage. Establish an authorized restore and adoption procedure that registers the restored resources as `Database` and `ModelWorker` in the isolated Alchemy state with automatic deployment held.
4. Enable deployment only after the account policy, state and continuity checks pass. Define `STAGING_DEPLOY_ENABLED` only in the protected staging environment. Keep it absent from repository and organization variables. Keep the legacy resources until their disposition is separately authorized. If validation fails before activation, use the intact legacy stage. If the new stage has taken writes, reconcile them before redirecting traffic back.

The [Domain span-name patch](../../packages/patches/alchemy-domain/10-bound-live-read-span-names.patch) is maintained in the pinned dependency here. The [Alchemy state-read patch](../../packages/patches/alchemy/02-read-state-without-provisioning.patch) keeps saved profile selection available without granting state reads permission to update the store. The inventory-import dependency maintainer owns the upstream handoff for these patches and the [apply-time retention patch](../../packages/patches/alchemy/03-retain-protected-resources-in-apply-plan.patch) and its [Cloudflare provider identity checks](../../packages/patches/alchemy-cloudflare/01-verify-retained-storage.patch) when this PR lands. Follow the [dependency patch procedure](../../docs/patches.md) to carry the Domain regression test onto a dedicated branch of the Alchemy fork and link each upstream report in its patch header. Remove the state-read patch when a pinned release passes its read-only and saved-profile proof unpatched. Remove the retention patches when the unpatched deploy verifies the physical D1 UUID, Worker identity and Durable Object namespace IDs for the protected resources on the plan it applies under the stage lease, and the same regression tests pass. Remove the Domain patch once the pinned build bounds unknown span names, omits caller-supplied keys, validates trace parents and passes the same proof without the patch.

The same maintainer owns the upstream handoff for the [live-read query composition patch](../../packages/patches/alchemy-domain/11-compose-live-read-query.patch) when this PR lands. Remove it when the pinned Domain socket transport adds its read parameter without discarding or corrupting an existing member query and passes the regression test unpatched.

The dependency and goal baseline is `ad2027064`. Its tree passed all 684 tasks in both `bun run check:changed` and `bun run check`. Three slow application suites covering sign-in, staging passwords and tenant isolation passed all 25 tests on the staging repair.

## Publication

Round 11 returned zero findings and zero actionable enhancements on `f9a53fdb0`. Both repository checks passed 387 tasks. The publication hook verified that commit against `ac2d537a0`, including both slow-test groups, and GitHub received the packet and repairs in [pull request 1239](https://github.com/beep-effect/inventory-import/pull/1239). The repository evaluates formal goal completion after merge.
