---
type: History
title: "back-pressure: a busy owner never saw the tell"
description: On #1712 the tell sent every red job, but the T3 CLI queued each message as a new turn behind the owner's turn that never ended, so the owner read nothing; and a thread waiting on questions failed whole passes.
---

# A busy owner never saw the tell

#1712's owner (thread 2c5faf6d, run 48696870477) said no tell reached them, and read its reds from GitHub with
`gh pr checks` and `gh run view --log-failed`. Three questions came from that, each answered from the tell's journal,
its record (`beep/told.ndjson` in the main clone's git common dir) and the owner's thread.

## Did the sends reach thread 2c5faf6d?

They were taken, then queued, and never seen. The journal says the tell told thread 2c5faf6d of job 149686540286 at
02:22:07Z, and of jobs 149686540196 and 149690032882 at 02:26:07Z; each send exited 0. The thread holds one turn
still running (run 369). Each `t3 thread send` created a new queued turn behind it: runs 380 to 387, requested at
00:53, 00:57, 02:01, 02:04, 02:05, 02:20, 02:22 and 02:26Z, none started. A message sent through the MCP tool with
steer did land inside run 369, as a user message.

The `t3 thread send` CLI (v0.1.15-fork.20261210.1401) has no steer mode. Its help says a busy thread gets the message
as its next turn and nothing is interrupted. An owner whose turn does not end, such as one waiting on CI in a loop,
never reads the tell, and its queued turns pile up. The orchestrator chose to steer through the T3 CLI
([decision](../../../explorations/check-selection/decisions/2026-12-11-the-tell-steers-a-busy-owner.md)). The fork
gains `t3 thread send --steer` (beep-effect/t3code#10), and the tell passes the flag once the installed CLI offers it.
Installing the new build is held for Benjamin.

## Why was job 149686540306 never told?

It was. The record holds it with `"toldAt":"2026-12-11T02:20:07.806Z","outcome":"Sent"`, told at 02:20:07Z with the
other jobs of that pass. The record holds eight #1712 jobs in all, the first told at 02:01:05Z.

## Should one refused send fail the pass?

No. From 02:15 to 02:30Z every pass that tried #1674 got `t3 thread send exited 1: Thread 80792400… is waiting on 2
questions` and exited 1, so systemd logged each pass as failed, though the other pull requests' messages were sent in
the same passes. A refused send is now a skip on standard output and the pass exits 0. The skipped pull request's jobs
stay out of the record as before, so the next pass tries them again.

Step 5 stays doing until an owner fixes a red from the told lines alone.
