---
type: Goal
title: Propose, rule and read a goal step's state from outside the model
description: Host the WorkItem model as apps/model's fourth model, with passkey-signed rulings, a propose CLI, read-only MCP, a signing page and an hourly probe recheck, proved end to end on staging.
status: active
from: explorations/federated-knowledge
---

# Propose, rule and read a goal step's state from outside the model

## Objective

Let an agent propose that a numbered goal step is Blocked or Cleared from the command line, let Benjamin rule on
it with a passkey touch over the ruling's digest, and let an agent read the accepted answer when it asks. The
`WorkItem` model from [`knowledge-domain`](../knowledge-domain/SPEC.md) runs as the fourth model in `apps/model`,
with D1 rows for the lists, and an hourly recheck raises a challenge when a cited probe stops holding.

This is the second goal in the [brief](../../explorations/federated-knowledge/BRIEF.md#appetite). The
[phased plan](../../explorations/federated-knowledge/design/06-build-vendor-and-phased-plan.md#goal-2-goalsknowledge-surfaces) holds its scope and its
eleven tests; the [plan](PLAN.md) tracks them.

## Non-goals

`apps/knowledge` and its screens, the paired run and the measures page belong to `knowledge-app`. No write MCP
tool, no claim injected at session start, no offline submit queue, no bulk accept, no queue cap and no new vendored
package.

## Constraints

- If Test 1 (a real passkey assertion whose challenge is a ruling digest, on the PostgreSQL passkey store) fails,
  the goal stops and goes back to Benjamin as a new decision
  ([D16](../../explorations/federated-knowledge/decisions/2026-12-09-a-passkey-touch-signs-each-decision.md)).
- `Knowledge.http.ts` mounts on the site Worker beside `McpItems.http.ts`
  ([decision](../../explorations/federated-knowledge/decisions/2026-12-17-knowledge-routes-mount-on-the-site-worker.md)).
- `ProbeRecheck.cron.ts` runs hourly on the model host's schedule and only raises challenges
  ([decision](../../explorations/federated-knowledge/decisions/2026-12-17-the-probe-recheck-runs-hourly.md)).
- Passkeys stay on the PostgreSQL auth store, any organization admin with a registered passkey rules, and two
  passkeys are planned from the start ([D31](../../explorations/federated-knowledge/decisions/2026-12-09-passkeys-stay-in-the-existing-postgresql-auth-store.md),
  [D30](../../explorations/federated-knowledge/decisions/2026-12-09-any-organization-admin-with-a-passkey-can-rule.md),
  [D32](../../explorations/federated-knowledge/decisions/2026-12-09-plan-for-two-passkeys-from-the-start.md)).
- Agents propose through `bun run beep knowledge propose` with `knowledge:propose` and read with `knowledge:read`
  only when they ask ([D14](../../explorations/federated-knowledge/decisions/2026-12-09-agents-propose-through-a-cli-with-a-propose-scope.md),
  [D15](../../explorations/federated-knowledge/decisions/2026-12-09-agents-read-accepted-claims-only-when-they-ask.md)).
- `packages/knowledge/host` is made with `bun run beep create-package knowledge --family context --layer host`.
  `@alchemy.run/domain` stays on the repository's pin. No production deploy; staging only.

## Acceptance

Each test is seen failing in hosted CI before its behaviour is built, then passes there.

- [ ] Test 1: the passkey plugin verifies an assertion whose challenge is a given ruling digest, on the PostgreSQL
  passkey store.
- [x] Test 2: each Alchemy block the goal uses (`toCli`, `toMcp`, any `ExternalSystem`) is declared in npm
  `@alchemy.run/domain` 2.0.0-beta.88, recorded in a history note.
- [ ] Tests 3–5: two concurrent accepts on one step leave one winner and one `HeadMoved`; a resend after a crash,
  and one 31 days later on the test clock, return the first receipt; a zero-row D1 guard fails the batch and a
  redelivered event applies once.
- [ ] Test 6: `knowledge:propose` proposes and cannot accept, `knowledge:read` reads only and `items:read` reads
  items only, across `McpIssuer.config.ts` and `DeviceGrant.config.ts`.
- [ ] Test 7: the `Propose` route ignores crafted authorship labels, attaches digests and server labels, and refuses
  an unreadable pointer with `EvidenceNotFound` before `SubmitProposal`.
- [ ] Test 8: the CLI's `propose`, `get-work-item` and `list-my-proposals` pass; it writes no hook, memory file or
  start-up list, and offline it fails "Not sent: no connection." and writes no local file.
- [ ] Test 9: MCP over HTTP refuses without a grant and exposes `GetWorkItem` and `ListMyProposals` only.
- [ ] Test 10: the recheck raises one `Recheck` challenge for a merged pull request, changes no answer, and a second
  run hits `AlreadyChallenged`.
- [ ] Test 11: T-17 and one real goal step pass end to end on staging, recorded in `history/`.

## Decisions

- [knowledge-surfaces is seeded now](../../explorations/federated-knowledge/decisions/2026-12-17-knowledge-surfaces-is-seeded-now.md)
- [Routes on the site Worker](../../explorations/federated-knowledge/decisions/2026-12-17-knowledge-routes-mount-on-the-site-worker.md)
- [The recheck runs hourly](../../explorations/federated-knowledge/decisions/2026-12-17-the-probe-recheck-runs-hourly.md)
- [A passkey touch signs each decision](../../explorations/federated-knowledge/decisions/2026-12-09-a-passkey-touch-signs-each-decision.md)
- [The knowledge model is a fourth model in apps/model](../../explorations/federated-knowledge/decisions/2026-12-09-the-knowledge-model-is-a-fourth-model-in-apps-model.md)
