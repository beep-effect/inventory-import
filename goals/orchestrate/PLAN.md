---
type: Plan
title: "orchestrate, plan"
description: The steps of the orchestrate goal in order, schema first, what each returns and waits on, and which two wait on Benjamin's open decisions.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; [MAPPING](MAPPING.md) holds what each step takes from
beep-effect. Status is one of `todo`, `doing`, `done`, `dropped`. A lane writes what it measured or proved in
`history/<date>-<lane>.md` and links it from its status cell.

The order is the record first, then what reads it, then what wakes it, then the skill that drives it all. Each step
is schema, then the `Context.Service` contract, then the implementation and its tests, in one pull request that names
`goals/orchestrate`. No step waits on Benjamin: the eight decisions the goal needed are answered.

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | The record. Schemas in `commands/Orchestrator/`: `Holder` (the footer's `Harness`, `SessionKey`, `Title` and model, the T3 thread id, the machine's name), `Generation`, `Lease` (renewed at, lapses at), `RoleRecord` (version, generation, holder, lease, predecessor, how it was taken, the sweep's interval, the register). The `RoleStore` contract: `read` the tip of the ref and the record it holds; `write(expectedTip, record)` that fails with `StaleTip` when another write moved it. Implemented through `Repo` as a commit of one `orchestrator.json` on `refs/beep/orchestrator`, pushed without force, so GitHub refuses a write on a stale tip. First prove that GitHub keeps a ref outside `refs/heads` and refuses a push that is not a fast-forward; if it does not keep it, use the branch `orchestrator/record` and say so in history. Commands: `who`, `claim`, `renew`, `release` | one holder that every machine reads | nothing | done [the record](history/2026-12-10-the-record.md) |
| 2 | The rules of the role, pure and tested with `TestClock`: a claim wins on an empty record, a released one or a lapsed lease (renewed at + twice the sweep's interval, 60 minutes), and is refused with the holder's name otherwise; every write by a session that is not the current generation's holder is refused, naming the holder (`NotHolder`); `handover --to <thread>` writes the successor as holder with the next generation, the register and the sweep's target unchanged, in one commit | a role that cannot be held twice, and a dead holder that frees it | step 1 | done [the rules](history/2026-12-10-the-rules.md) |
| 3 | The register inside the record: `register add`, `list`, `retire`, `convert` for the units no pull request names (a lane before its pull request, a child task, a timer, a scheduled wake), each with its kind, address, machine, what it owns, state, what it waits on, last contact and an orphan plan required on its first row. Kinds adapted from beep-effect (MAPPING) | what the memory note kept by hand, moved with the role | step 2 | done [the register](history/2026-12-10-the-register.md) |
| 4 | The owner of a pull request: `route <pr>` reads its footer through the `Provenance` schemas, prints the owning session, its thread, its machine and the literal `t3_thread_send` call (or `t3 thread send` line), and falls back to the register, saying which it used. A footer that names no thread is said as such, never guessed | routing without asking anyone who owns what | step 3 | done [route](history/2026-12-10-route.md) |
| 5 | The sweep: `sweep` reads every open pull request once over REST (head, mergeable state, the latest attempt of each run, labels) and review threads over one GraphQL call, and reports each pull request as green, red introduced, red inherited (red on `main`'s last push run too), cancelled and superseded (a "not held" job of a cancelled run included), conflicting or waiting on threads, with its owner from step 4; the register's units whose last contact is older than their lease; open pull requests per goal; and `main`'s last push and night runs. Reuses the run helpers of `ci census-pulls` and `ci night-red` | the 30-minute picture, without reading each run by hand | step 4 | done [the sweep](history/2026-12-10-the-sweep.md) |
| 6 | The wake: `sweep --deliver` sends the report with `t3 thread send` to the thread the record names, and renews nothing (only the holder renews). `timer install` and `timer status` write and read a systemd user timer on DankStation, every 30 minutes, whose one line is `bun run beep orchestrator sweep --deliver`. Prove a delivery to a holder on a linked machine; if `t3 thread send` cannot reach one, record it and ask Benjamin. Delete scheduled task 13025aa3 | a sweep that survives every handover | step 5 | done [the wake](history/2026-12-10-the-wake.md) |
| 7 | The skill: `.agents/skills/orchestrate/SKILL.md`, linked from `.claude/skills/`, with three procedures. Take over: `who`; check that this session can send (`t3_thread_send` to itself), else stop and say so; `claim`; broadcast "the orchestrator is <thread>; `bun run beep orchestrator who`" to each live unit. Run: the events and where each is recorded (MAPPING), renewing at each sweep. Hand off: `handover --to`, then the broadcast. `CLAUDE.md`, `AGENTS.md`'s pointer, `docs/agents.md` and the generated `docs/commands.md` say where sessions report | one way to hold the role, for Claude and Codex alike | step 6 | done [the skill](history/2026-12-10-the-skill.md) |
| 8 | A lapsed lease filled: when `sweep --deliver` finds the lease lapsed it starts one T3 thread on DankStation (`t3 thread start`) with `/orchestrate` and the lapsed record, on the account account-pool's order gives next, and records the start in the register; it starts no second one while that start is younger than one sweep; the new thread claims through step 7's take-over | the night of 2026-12-09 settled without Benjamin | step 7; [decided](decisions/2026-12-09-a-lapsed-lease-starts-a-successor-thread.md) | done [the successor](history/2026-12-10-the-successor.md) |
| 9 | The merge fence: `bun run beep pr merge <n>` reads the pull request's footer and the role record and refuses, naming both, unless this session owns the pull request or holds the current generation; owners and goal runs merge their own as before | a fenced holder that cannot merge another session's work | step 2; [decided](decisions/2026-12-09-only-the-owner-or-the-holder-merges-a-pull-request.md) | done [the merge fence](history/2026-12-10-the-merge-fence.md) |
| 10 | The rehearsal and the close: a live handover from a Claude holder to a Codex holder and back, the timer following each; a holder stopped on purpose and its lease lapsing; `who` on the four machines; the memory note's routing table replaced by a pointer to `who`; the closing note | the acceptance boxes | the rest | done [the rehearsal](history/2026-12-13-the-rehearsal.md) |

## What each step reuses

| Step | Reused | Where |
| --- | --- | --- |
| 1, 4 | `Harness`, `SessionKey`, `Title`, `SessionFacts`, `detectSession` | `packages/tooling/tool/cli/src/commands/Pr/Provenance.schema.ts`, `Pr/Session.task.ts` |
| 1 | `Repo` (git and tools, `CLICOLOR_FORCE=0`) | `packages/tooling/tool/cli/src/Repo.service.ts` |
| 4 | The footer's parser and `pr opener-claims` | `Pr/Provenance.rules.ts`, `Pr/OpenerClaims.task.ts` |
| 5 | The run helpers of the census and night commands, `ci not-held` | `commands/Ci/` and `test/support/ciGitHub.ts` |
| 6 | The T3 CLI lookups | `Pr/SessionSources.service.ts` |
| 7 | The ask rule and the decision files | `bun run beep hook ask`, `bun run beep decisions list` |

## Closing note

Closed on 2026-12-15. Steps 1 to 9 built the role record on `refs/beep/orchestrator`, its rules, the register,
`route`, the sweep, the timer, the skill, the successor and the merge fence, each in its own history. Step 10 ran them
live ([the rehearsal](history/2026-12-13-the-rehearsal.md)): `who` on four machines under Claude and Codex, a lease
left to lapse and the successor the timer started, the old holder's refusals, two claims in the same second, a
handover from a Claude holder to a Codex holder and back with the timer reaching each, and `route` and the merge
fence on a live pull request. The history lists its seven findings and what each changed; the sixth (a delegated child
cannot complete a handover) is written into the skill's hand-off.

After the rehearsal, [pull request 1909](https://github.com/beep-effect/inventory-import/pull/1909) fixed finding 7.
A sweep now reports missing GitHub reads and continues with the results it has. For finding 6, the role check
refuses delegated callers and handover targets before resolving provenance. The December 13 rehearsal did not
capture which parent lookup ran, so the reason the two sessions reported different identities remains unknown.
The [rehearsal follow-up](history/2026-12-15-rehearsal-follow-up.md) describes the safeguards and fixture tests.
