---
type: History
title: The December 27 scheduled review
description: The weekly run finished and proposed nothing, because the capture has not taken sessions in T3 worktrees since the work moved there.
---

# The December 27 scheduled review

I read the rebuild machine on December 28 from 22:38 to 22:55 UTC. I took counts only, and changed nothing.

## The run

The timer started the run on December 27 at 03:20:00 UTC, on checkout `701b2f53bf`. It ended after 33 seconds with
exit code 0 and opened no pull request. Its report:

| Count | Value |
| --- | --- |
| Sessions read | 3,975 |
| Merges linked to one session | 69 |
| Merges linked to several sessions | 130 |
| Days that the 69 can span | 13 |
| Rework reads skipped | 199 |
| Outcomes unjudged | 199 |

The threshold is five cases over fourteen days. Thirteen days cannot meet it, so the run stopped before its private
review. That is what it should do. There was no proposal, so there is nothing to approve or settle.

It read the generation published at 02:21:26 UTC, 59 minutes before. The next one was published at 03:21:55, after the
run had ended.

## Why the count does not grow

The [December 20 run](2026-12-20-scheduled-review.md) had the same 69 merges over the same thirteen days. So I counted
the published session table and `bun run beep agents links` by day.

- 199 of 2,594 first-parent commits have session Git evidence. The last merge linked to exactly one session is of
  December 10. Only three merges after that day have any session's Git evidence.
- 447 sessions started since December 10, all of Claude Code and all from one machine. The 371 that started from
  December 24 to 27 all name `main` as their branch.

The capture takes a session only if its folder is under the enrolled clone. Work now happens in T3 Code's worktrees,
which are elsewhere, so the sessions that write the merged branches are not in the record. The sessions that are in it
ran in the main checkout, and a session on `main` is never linked to a pull request.

The link rule is right and stays as it is. No link was added by hand, and the threshold was not changed.

## What follows

- [Step 7 of agent-threads](../../agent-threads/PLAN.md) replaces the capture's choice of sessions. A linked worktree
  counts there as the repository that keeps it. It is not merged, and nobody has yet shown that it takes these sessions
  on a real machine, above all those whose worktree has been removed.
- The record keeps the first branch that a transcript names. A branch renamed after that gives no link. How often that
  happens is not known, and is to be counted after the first real capture.
- The next run is on January 3 at 03:20 UTC. It can stop at the same count if the new capture is not in use by then.

## State of the machine

- The checkout was moved from `701b2f53bf` to `a617f01810` on December 27 at 04:21 UTC, after the run. It is clean.
- The briefing, outcome and loop timers are active. A generation has been published about every 70 to 80 minutes since.
- The GitHub token is valid until March 26, 2027. The [note of December 5](2026-12-05-rollout.md) that it expires on
  December 30 no longer holds.

## Limits

The history that these counts cover includes the 22 bypass merges of December 22 at 03:09:44 to 03:11:14 UTC, and the
four [counts of cancelled runs](../../back-pressure/history/2026-12-22-checker-rollout.md#exception-in-the-ci-record)
reported for that time. No rates were read this time. The counts by day are from the generation of December 28, not
from the one that the run read. I did not open any transcript, so the cause rests on the counts and on the reader's
code, not on a comparison of single sessions.
