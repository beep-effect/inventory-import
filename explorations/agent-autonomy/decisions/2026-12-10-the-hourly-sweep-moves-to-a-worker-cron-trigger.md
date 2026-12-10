---
type: Decision
title: "The hourly confirm-plan sweep moves to a Worker cron trigger"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/consoles-as-code#4
options:
  - "Move schedule to Worker cron"
  - "Workers Paid plan"
  - "Keep waiting on support"
recommended: "Move schedule to Worker cron"
answer: "Move schedule to Worker cron"
---

# The hourly confirm-plan sweep moves to a Worker cron trigger

## Question

The isolated staging cutover is stopped at its step 5: Cloudflare refuses `ConfirmPlanSweep`'s own hourly Workflow
schedule (`schedules: ["0 * * * *"]`, `apps/model/src/ConfirmPlanSweep.host.ts`) with HTTP 403, code `10208`
(`workflows.api.error.workflow.cron_requires_paid_plan`). It did so after Workers Paid showed Active on the account
([the two-phase cutover](2026-12-09-the-isolated-staging-cutover-runs-in-two-phases.md),
[the bounded retry](2026-12-09-bounded-retry-for-staging-workflows-cron-entitlement.md)), and again at
2026-12-10T03:56:51Z, 3 h 20 min later (`cf-ray: a679533e1c288569-MSP`). Earlier that night the cutover was left
paused for Cloudflare support. A Worker's own cron trigger is a separate feature, which `AgentRecord.stack.ts`
already uses (`crons: ["0 9 * * *"]`). How is the cutover unblocked?

- **Move the schedule to a Worker cron trigger.** The model Worker gets an hourly scheduled trigger that starts a
  `ConfirmPlanSweep` instance, and the Workflow loses its own schedule. Every stage, production included, runs the
  sweep the same way, so staging does not diverge.
- **Workers Paid plan.** It is already active on the account, so this option would change nothing.
- **Keep waiting on support.** The cutover, doc-site step 6, the better-auth staging apply and the GitHub stack
  apply keep waiting on Cloudflare.

## Answer

Move schedule to Worker cron. I chose; the agent recommended the same.

## Rationale

A Worker cron trigger is not subject to the Workflows refusal, the sweep's work and its stored rows are unchanged, and
four held items wait on this one step. The Workflow keeps the work as durable steps, and only its start moves.

## Rejected

- Paying for a plan already held fixes nothing.
- Waiting holds four other items on a reply that has no date.

## How to reverse

Once Cloudflare accepts a Workflow schedule on the account, the trigger can move back to `schedules` in one change.
The retention test (`apps/model/test/Retention.test.ts`) states where the schedule lives and moves with it.
