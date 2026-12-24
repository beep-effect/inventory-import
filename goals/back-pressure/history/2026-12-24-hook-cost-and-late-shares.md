---
type: History
title: "The edit hook's cost on December 24, and the late checks' shares"
description: "The newest hook version against 5 seconds and 1 GiB, where its time and memory go, the costed proposal taken the same day, and what the late-check criterion still lacks."
---

# The edit hook's cost on December 24, and the late checks' shares

This reading changed nothing in the hook, its configuration or any check's stage. The observation week for
[verification-evidence](../../verification-evidence/PLAN.md) began on December 24, and a change to the hook restarts it.
The proposal below was taken the same day.

## The reading

```bash
bun run beep check pressure --since 2026-12-17T18:05Z --until 2026-12-24T18:05Z --budget 20 --json
```

The newest hook version is `b9dd8f8634b6b3dd`, with 254 calls between 13:54 and 17:54 UTC on December 24: 204 from
Codex and 50 from Claude Code. It fails both [ceilings](../../../explorations/check-selection/decisions/2026-12-17-the-edit-call-ceiling-is-read-at-the-95th-percentile.md).

| Calls | Count | Time p50 | Time p95 | Memory p50 | Memory p95 | Over 1 GiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| All | 254 | 2,221 ms | **9,642 ms** | 513 MiB | **2,857 MiB** | 73 |
| `.ts` files | 179 | 3,417 ms | 11,003 ms | 811 MiB | 3,326 MiB | 72 |
| Ceiling | | | 5,000 ms | | 1,024 MiB | |

The command prints the 95th percentiles. The medians come from the same records, by nearest rank. Its CI census was
partial, with 212 runs unread, which does not affect the local hook figures.

**The machine was under load.** When read, the load average was 42.8, 51.0 and 64.3 on 48 processors, with 74 of
125 GiB of memory and 36 of 47 GiB of swap in use. The record does not hold the load at each call. This is four hours
of one version, not a week.

Earlier readings were 5,664 ms and about 1.2 GiB. The versions since then vary, so one version's reading is not a trend:

| Version | Calls | Time p95 | Memory p95 |
| --- | ---: | ---: | ---: |
| `26cdaf01f7` | 207 | 6,626 ms | 859 MiB |
| `c5b0052720` | 288 | 6,810 ms | 2,310 MiB |
| `b9dd8f8634` | 254 | 9,642 ms | 2,857 MiB |

## Where the memory goes

The likely main cause is one hint, the schema ownership advice. For a file that passes its gate, `prepareSchemaOperations`
([source](../../../packages/tooling/tool/cli/src/commands/Laws/internal/schemaOperationsCode.ts)) builds a whole
TypeScript program over the file and its imports, with a type checker, inside the hook's own process. The advice never
refuses an edit. CI's `schema-operations` law reads the whole tree and does refuse.

- **The gate lets most files through.** It passes a file with an `import` and a call whose first argument is not a
  literal, object, array or function. A count of syntax over the 7,475 tracked `.ts` and `.tsx` files at `c6fc4996bb`
  found 6,789 that pass (91%). Only 3,871 of those also name `effect/Schema` or `@beep/schema`.
- **A patch builds one program per file.** Commit `d551aa69f1` meant to share one program across a patch, but
  [`editHookCall`](../../../packages/tooling/tool/cli/src/commands/Hook/EditOnce.task.ts) shares it only when the hook
  runs from the edited checkout. The shared hook runs from its own, and all 254 calls took that route. This comes from
  reading the code. In one process the peak rose from 722 to 2,188 to 3,442 MiB over six files.
- **A peak carries over.** The record holds the process's highest memory so far. Of the 73 calls over 1 GiB, 36 reached
  it themselves and 37 followed an earlier file in the same process.

The advice may also cost type errors. Building the program blocks the process while the type server's 3.5-second limit
runs. Of 26 finished `.ts` calls with no reply from the type server, 25 were over 1 GiB. The record has no field that
proves the cause.

## Where the time goes

| Calls | Count | Time p50 | Time p95 | 5 s or more |
| --- | ---: | ---: | ---: | ---: |
| Over 1 GiB | 73 | 4,821 ms | 13,494 ms | 34 |
| 1 GiB or less | 181 | 1,575 ms | 7,188 ms | 21 |

The heavy calls hold 34 of the 55 slow ones. The other 181 still miss the time ceiling, so removing the heavy work would
not be enough in this sample. Fixing the file takes 457 ms at the median and 2,820 ms at p95. The record does not
separate the rest: formatting, laws, Git and the wait for the type server, which answers one question at a time.
Hook calls overlapping each other do not explain it: 160 of the 179 `.ts` calls overlapped none and had a p95 of 11,317 ms.

## Proposal, taken on December 24

The orchestrator decided on December 24 to build changes 1 to 4 at once, not after December 31. The observation week
had begun that day, so restarting it costs one or two days, while waiting costs a week: step 2 needs a full week on the
changed hook in either case. The hook's memory also adds to the load on the workstation. The week restarts at the first
UTC midnight after the change is live.

The effects below are estimates from the records, written before anything was built.

| Order | Change | Cost | Expected effect | What it gives up |
| --- | --- | --- | --- | --- |
| 1 | Record the time of formatting, laws, type reply and advice, and whether a program was built | New optional fields in the edit record, their report and a test | None on speed. It shows what the remaining time is. | Nothing |
| 2 | Build the program only when a call can be traced by syntax to a Schema import | The gate and its fixtures | Up to 2,918 of the 6,789 files (43%) skip it. This is an upper bound, because naming the module is only a proxy. | The early hint where a schema arrives through a renamed re-export. CI still refuses it. |
| 3 | Share one program across a patch on the shared route, grouped by checkout | A few lines in `editHookCall` and a fixture for that route | Less time for a patch of several files. The peak of one program stays. | Nothing known |
| 4 | Run the advice after the refusals and the type reply | The order of work in `EditHook.task.ts` and a test | Type errors no longer lost to the advice. Memory stays the same. | The hint arrives later, or not at all when time runs out |

The recommendation was to take 1 to 4 together in one pull request, so the hook changes version and any observation week restarts
once. Then read the new version for a week, with the load noted. If every call over 1 GiB went away, the rest of this
sample would meet the memory ceiling and still miss the time ceiling at 7,188 ms. Change 1 is what would say why.

If memory still fails, two larger choices remain. Moving the advice to the shared type server needs a port to its
native API and must fit that server's 2 GiB ceiling. Leaving the advice to CI removes the cost, but agents would learn
of the mistake later, so that choice is Benjamin's. A child process is not a fix: it hides the memory from the record
without saving any.

## The late-check criterion

The [criterion](../SPEC.md#acceptance) stays open.

| Clause | State | By what |
| --- | --- | --- |
| The late checks are a committed list | Met | [`LateChecks.data.ts`](../../../packages/tooling/tool/cli/src/commands/Check/LateChecks.data.ts): 31 jobs in `lateChecks`, 47 refusing steps in `lateCheckNames` |
| Each with the stage that first refuses it | Met for jobs, **missing for steps** | Every job row says `ci`, as [check placement](2026-12-21-check-placement.md) found. The 47 steps are names only. |
| Each with its share of the before week | Met for jobs, **missing for steps** | The job counts add up to 2,324. No step has a share. |
| `bun run check` refuses a check of `ci.yml` on neither list | Met by code, not run here | [`LateChecks.check.ts`](../../../packages/tooling/tool/cli/src/commands/Laws/LateChecks.check.ts), run as `late-checks:check`, with [fixtures](../../../packages/tooling/tool/cli/test/Pressure.test.ts) |

The [checker rollout](2026-12-22-checker-rollout.md) does not add the missing data.

### Shares by job

Each share is the job's failures in the before week divided by all 2,324. A job that failed in setup counts once, and
so does a job that runs several checks. Job names are shortened here.

| Job | Failures | Share |
| --- | ---: | ---: |
| Root laws | 321 | 13.8% |
| Similar code | 306 | 13.2% |
| Schemas | 299 | 12.9% |
| Promises and ledgers | 235 | 10.1% |
| Build, all but the two longest | 199 | 8.6% |
| Fallow audit | 174 | 7.5% |
| Documentation laws | 156 | 6.7% |
| CLI and catalog domain | 128 | 5.5% |
| App and the longest packages | 114 | 4.9% |
| Slow tests and the grid | 68 | 2.9% |
| CLI, second set | 35 | 1.5% |
| Search | 35 | 1.5% |
| Catalog screens | 32 | 1.4% |
| Drivers | 32 | 1.4% |
| App slow tests, first half | 30 | 1.3% |
| Plan | 28 | 1.2% |
| Mutant sample | 22 | 0.9% |
| Proofs | 22 | 0.9% |
| App slow tests, second half | 20 | 0.9% |
| Shared parse and scratchpad | 20 | 0.9% |
| Two reviewers | 18 | 0.8% |
| Preview | 16 | 0.7% |
| Docs site | 4 | 0.2% |
| Domain verification | 3 | 0.1% |
| Reasoner | 3 | 0.1% |
| Model against the review region | 2 | 0.1% |
| Heaviest modeling package | 1 | 0.04% |
| Modeling | 1 | 0.04% |

The other three rows, the configurations, the companion links, and the Username and import series, had no failures
that week.

### Why the step shares are not here

The saved census holds each job's name, result and times, but not its steps. Dividing a job's count among its steps
would be a guess. Where a job has one refusing step, the job's share is only an upper bound for it, because setup
failures are counted too.

To close the gap, read the jobs of the before week's 970 attempts from GitHub again, at least one call each, and take
the first failed step of each failed job. Then add a stage and a share to each row of `lateCheckNames`. That read is
over this lane's limit of 150 calls. It should run alone, spread out, because the quota is shared.
