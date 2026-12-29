---
type: Goal
title: "back-pressure"
description: "An agent reads the refusal of a mistake ten times sooner: from the write to the refusal in a median of 40 seconds and 3 minutes at the 90th percentile, over the checks that today refuse first in CI, by a report that measures it, checks on the one file edited in every harness under a ceiling, one type-check server a machine, and a red job told to the session that owns it, with nothing checked less."
status: done
from: explorations/check-selection
---

# `back-pressure`

Benjamin asked on 2026-12-10: "Create a goal packet to increase rate of backpressure in this repository by 10x".
Agents write the code here, and what keeps their work to the standards is a refusal that arrives while the mistake
is still in front of them. The goal has no brief: it is opened on that request, and its decisions are in
[check-selection's decisions](../../explorations/check-selection/decisions/). [PLAN.md](PLAN.md) has the steps.

The [baseline](history/2026-12-10-baseline.md) is the latest 30 failed pull-request runs: the first failing job
answers a median of 6.3 minutes after the run is made and 28.5 at the 90th percentile, and 3.1 of the median is the
wait for a runner. Laws and the two Fallow jobs fail first in 21 of the 30.

It builds on three goals and takes nothing from them. [ci-plan](../ci-plan/SPEC.md) owns CI's layout and its time
to the required names. [check-selection](../check-selection/SPEC.md) owns which checks a change runs, the laws in
the plan's stage and the laws run by file. [check-relevance](../check-relevance/SPEC.md) owns the work a change
could not fail. This goal owns the time before a push and the telling of a refusal.

## Objective

1. **The number.** Over the recorded late refusals, at least 20 of them with a known write time, the time from a
   mistake being written to the agent reading its refusal has a median of at most 40 seconds and a 90th percentile of at most 3 minutes. It is taken over the late
   checks: the checks of `ci.yml` that did not run at the edit on 2026-12-10. A late check's refusal counts
   wherever it is now read, at the edit, the commit, the push or in CI. The 90th percentile covers only the late
   checks that can answer before a push
   ([Benjamin, 2026-12-29](../../explorations/check-selection/decisions/2026-12-29-the-three-minutes-cover-only-what-can-answer-early.md)):
   the laws, and the type check. A refusal of one of those first read in CI counts as too late, and so does a failed
   job whose reason cannot be read. Tests, builds, package lint, proofs and the Fallow reviews run only in CI and are
   left out ([Benjamin, the same day, on the reviews](../../explorations/check-selection/decisions/2026-12-29-the-fallow-reviews-stay-out-of-the-three-minutes.md)).
   The report prints their share beside the number.
2. **A report says it.** One command prints each refusal of a window with its check, its stage and its time, from
   the edit hook's record and the runs of `ci.yml`.
3. **Every harness has the edit stage.** Claude Code, Codex, Cursor, Junie and Grok run the same command after an
   edit.
4. **A law that can judge one file judges it at the edit.**
5. **A type error is refused at the edit**, by one type-check server shared by the sessions of a machine.
6. **A red job is told to the session that owns the pull request**, with the lines that refused, without that
   session asking GitHub again.

## What ten times requires

A hosted runner is waited for 3.1 minutes at the median, so CI alone cannot answer in 40 seconds. The median line
is met only when more than half of the late checks' refusals are read before a push, and the 90th percentile only
when nine in ten of those that can answer before a push are, or when the rest are read within 3 minutes of the write.
Tests, proofs and reviews of the whole repository may not fit under the ceiling. Step 0 counts each kind. If that
count shows the 90th percentile cannot be met under the ceilings, the line is put to Benjamin with the numbers before
step 4 starts.

## Non-goals

- No check, law, test or proof removed, loosened or moved to a later tier.
- No result of an edit check trusted by a gate. CI stays the proof, and the two required names stay as they are.
- No runner pool and no paid plan.
- No suite, turbo run, test or build added to a workstation. The standing rule against local checks stands; the
  goal adds only calls under the ceiling.
- No type-check server for each session, and no dev server or browser.
- Nothing of ci-plan's, check-selection's or check-relevance's steps built again: no second census, plan,
  partition table, law-input list or by-file comparison.
- No fix applied at the edit beyond the safe fixes the edit hook already applies.

## Constraints

- **A ceiling on the edit stage's calls.** The calls of one hook version stay under 5 seconds on the clock and
  1 GiB of memory at the peak, each read at the 95th percentile
  ([Benjamin, 2026-12-17](../../explorations/check-selection/decisions/2026-12-17-the-edit-call-ceiling-is-read-at-the-95th-percentile.md)).
  A law added to the edit stage keeps that percentile under both.
- **One type-check server a machine**, with a memory ceiling of its own that Benjamin sets from step 3's
  measurement. A server over its ceiling stops, and the edit stage then says nothing about types.
- **Silence on failure.** A call that passes its deadline, cannot read its payload or fails in itself says nothing
  and exits 0, as the edit hook does today. Only a check that ran refuses.
- **One list of checks.** The edit stage reads the law registry and ci-plan's partition table. A check has one
  definition, and the edit stage runs it on fewer files.
- **A law runs by file only by proof**: check-selection's both-ways comparison, unchanged.
- **The record holds no path and no code**, as `beep/edit-hook.ndjson` holds none today.
- **GitHub is read inside the census's quota guard**, and no session asks it more often than every two minutes.
- Schema first, then the service contract, then the command. Commands only, never a script.

## Acceptance

- [x] `bun run beep check pressure` prints, for a window, each refusal's check, stage and harness with the time
      from the write to the refusal, and the median and 90th percentile of the late checks. [PLAN](PLAN.md) holds
      the "before" week. [Both report windows](history/2026-12-21-plan-comparison.md#checking-the-refusal-report).
- [x] The late checks are a committed list, each with the stage that first refuses it and its share of the "before"
      week's refusals. `bun run check` refuses a check of `ci.yml` that is on neither that list nor the edit stage.
      [Each step's stage and share](history/2026-12-29-late-check-steps.md).
- [x] One refused edit in each of Claude Code, Codex, Cursor, Junie and Grok, each read from the record's line,
      which names its harness.
- [x] Every law that check-selection's comparison lists as run by file runs at the edit. `bun run check` refuses a
      law on that list that the edit stage leaves out.
- [x] A type error written into one file is refused at the edit in two sessions on one machine, and the record
      shows one server answered both.
- [x] Each law that reads the whole tree, the Fallow audit and the similar-code review is listed with what it can
      say at the edit or the commit under the ceiling, or with the reason it stays in CI.
- [x] On one pull request, the session that owns it reads the failed step's refusal within a minute of the job
      ending, and the run of that session shows no call to GitHub in that minute.
- [x] Over at least 20 recorded calls of one hook version, the edit stage's calls stay under 5 seconds and under
      1 GiB at the peak, both at the 95th percentile, and the type-check server stays under its ceiling.
      [109 calls of `e61886f27acd`, and the server's peaks](history/2026-12-29-the-after-reading.md#the-edit-call).
- [x] The "after" reading, at least 20 late refusals with a known write time, meets the number of the objective. It
      is written in [PLAN](PLAN.md#before-and-after) beside the "before" week. [The reading](history/2026-12-29-the-after-reading.md).
- [x] All jobs and tasks from the before week still run on a change that reaches everything,
      except [Preview while local-only](../../explorations/check-selection/decisions/2026-12-21-count-preview-separately-while-local-only.md).
      The [full plan and workflow comparison](history/2026-12-21-refusal-steps.md#the-plan-after-the-relevance-timeout-change)
      accounts for all 26 partitions.
- [x] `docs/laws.md`, `docs/agents.md` and `docs/standards/engineering.md` say what runs at the edit, under which
      ceiling, and how a session is told of a red job.

## Decisions

Answered by Benjamin by dialog on 2026-12-10, in
[the exploration's decisions](../../explorations/check-selection/decisions/):

1. [Back pressure is measured from the write to the refusal](../../explorations/check-selection/decisions/2026-12-10-back-pressure-is-measured-from-the-write-to-the-refusal.md),
   at a median of 40 seconds and a 90th percentile of 3 minutes.
2. [The fast loop is budgeted checks at the edit](../../explorations/check-selection/decisions/2026-12-10-the-fast-loop-is-budgeted-checks-at-the-edit.md),
   in every harness, with one type-check server a machine.
3. [The goal logs its decisions in check-selection](../../explorations/check-selection/decisions/2026-12-10-back-pressure-logs-its-decisions-in-check-selection.md).
4. [Split tracks: back-pressure steps 0–2 proceed on 2026-12-17](../../explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict.md) (2026-12-15).
5. [Count Preview separately while the app is local-only](../../explorations/check-selection/decisions/2026-12-21-count-preview-separately-while-local-only.md) (2026-12-21).
6. [Runs are counted, not days](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md) (2026-12-29): no measured week and no freeze. The targets stay.
7. [The three minutes cover only what can answer early](../../explorations/check-selection/decisions/2026-12-29-the-three-minutes-cover-only-what-can-answer-early.md) (2026-12-29).
8. [The Fallow reviews stay out of the three minutes](../../explorations/check-selection/decisions/2026-12-29-the-fallow-reviews-stay-out-of-the-three-minutes.md) (2026-12-29).
