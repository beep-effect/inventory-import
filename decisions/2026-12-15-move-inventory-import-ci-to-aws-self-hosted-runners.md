---
type: Decision
title: "Move inventory-import CI to AWS self-hosted runners"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Use beep-fleet-overflow, keep restricted_to_workflows=true via bypass-merged reusable workflows, and run both repos' updates in parallel -- Reuses beep-effect's AWS Spot runner fleet (cap 48) without raising private Actions billing permanently or relaxing org runner-group security; beep-effect allowlist and inventory-import reusable-workflow refactor proceed concurrently."
  - "Raise GitHub Actions private-repo budget temporarily and defer AWS runners -- Restores GitHub-hosted ubuntu-latest runners immediately via paid private minutes, leaving inventory-import off the shared AWS fleet."
  - "Relax restricted_to_workflows on org runner groups before merging reusable workflows -- Lets feature branches pick up beep-fleet-overflow directly without a bypass-merge, temporarily weakening org runner-group admission rules."
recommended: "Use beep-fleet-overflow, keep restricted_to_workflows=true via bypass-merged reusable workflows, and run both repos' updates in parallel -- Reuses beep-effect's AWS Spot runner fleet (cap 48) without raising private Actions billing permanently or relaxing org runner-group security; beep-effect allowlist and inventory-import reusable-workflow refactor proceed concurrently."
answer: "Use beep-fleet-overflow, keep restricted_to_workflows=true via bypass-merged reusable workflows, and run both repos' updates in parallel -- Reuses beep-effect's AWS Spot runner fleet (cap 48) without raising private Actions billing permanently or relaxing org runner-group security; beep-effect allowlist and inventory-import reusable-workflow refactor proceed concurrently."
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-24-a-release-branch-runs-its-own-ci-steps#a release branch calling main's copy of fleet-ci.yml"
---

# Move `inventory-import` CI to AWS self-hosted runners

I chose; the agent recommended the same.

## Question

After `beep-effect/inventory-import` switched to private visibility on 2026-12-15, GitHub Actions stopped starting jobs under the organization's private-repo `$0` Actions spending limit (`prevent_further_usage=true`). Three coupled routing and rollout decisions settled the migration path (`A1`–`A3`):

1. **`A1` — Pool selection and AWS fleet rollout:** Route `inventory-import` onto `beep-effect`'s `CiRunners` `beep-fleet-overflow` pool (`beep-shard-overflow` org runner group, cap `48`), open the two-file `beep-effect` allowlist PR (`Config.ts` + `Config.test.ts`), run `plan_only`, and pause for Benjamin's approval on the production plan digest before arming `deploy-ci-runners.yml`.
2. **`A2` — Org runner-group restriction during bootstrap:** Keep `restricted_to_workflows=true` on org runner groups, prepare one clean reusable-workflow bootstrap PR on `inventory-import` locally, and have Benjamin bypass-merge it on GitHub UI (or briefly raise the Actions budget by ~$5) so the reusable `@refs/heads/main` workflows exist before runners accept jobs.
3. **`A3` — Execution sequencing:** Execute the `beep-effect` allowlist PR and the `inventory-import` reusable-workflow + CLI migration in parallel.

## Answer

Use beep-fleet-overflow, keep restricted_to_workflows=true via bypass-merged reusable workflows, and run both repos' updates in parallel -- Reuses beep-effect's AWS Spot runner fleet (cap 48) without raising private Actions billing permanently or relaxing org runner-group security; beep-effect allowlist and inventory-import reusable-workflow refactor proceed concurrently.

## Rationale

- **`A1` (`beep-fleet-overflow`, cap 48):** `inventory-import`'s matrix workflows run dozens of parallel check, law, and model jobs simultaneously; the 48-runner `beep-fleet-overflow` pool matches that fan-out while `beep-effect`'s `plan_only` digest gate prevents accidental AWS fleet mutations until Benjamin approves.
- **`A2` (`restricted_to_workflows=true`):** Refactoring every workflow in [`.github/workflows/`](../.github/workflows/ci.yml) into thin caller workflows referencing reusable `fleet-*.yml@main` workflows preserves org runner-group admission control (`@refs/heads/main` allowlist only) without exposing `beep-shard-overflow` to unreviewed branch workflows. Check contexts change from bare `<Job>` to `Fleet / <Job>`, updated in [GitHub.stack.ts](../packages/infra/src/GitHub.stack.ts) and the CLI's job-name readers.
- **`A3` (parallel execution):** Running the `beep-effect` allowlist PR and `inventory-import` workflow/CLI migration concurrently avoids serial delay before the AWS plan review and bootstrap merge.

- **Rejected — Raise GitHub Actions private-repo budget permanently:** Keeps recurring private Actions spend on `ubuntu-latest` instead of using the existing AWS EC2 Spot runner fleet.
- **Rejected — Relax `restricted_to_workflows` during bootstrap:** Weakens org runner-group isolation even temporarily when a single bypass-merged bootstrap PR creates the `@main` reusable workflow definitions cleanly.

## How to reverse

Revert the caller/reusable split in [`.github/workflows/`](../.github/workflows/ci.yml), restore bare required check names in [GitHub.stack.ts](../packages/infra/src/GitHub.stack.ts), and remove `beep-effect/inventory-import` from `beep-effect`'s `CiRunners` allowlist and the `beep-shard-overflow` org runner group.
