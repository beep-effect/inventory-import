---
name: orchestrate
description: Hold the orchestrator role of this repository, the one session that routes red checks, conflicts and review threads to the session that owns each pull request, fixes an inherited red on main once, keeps merging every pull request that is ready through the gate and relays Benjamin's decisions. Three procedures on `bun run beep orchestrator`, for Claude and Codex alike - take over (who, a send check, claim, the broadcast), run (the sweep every 30 minutes, renewing, the event table, keep merging) and hand off (convert in-process units, handover, the brief). Use on /orchestrate, when asked to take over, run or hand off the orchestrator role, when a thread is started with a lapsed record, or when the timer's sweep arrives in this thread.
---

# Orchestrate

The role is a record, not a memory. It lives on `refs/beep/orchestrator` on GitHub, and every machine and provider
reads the same holder with `bun run beep orchestrator who`. A message between sessions is a pointer; the record is the
truth. The goal behind it is `goals/orchestrate` ([SPEC](../../../goals/orchestrate/SPEC.md),
[MAPPING](../../../goals/orchestrate/MAPPING.md)).

T3 Code is the only route between sessions: `t3_thread_send` in a session that has it, or
`t3 thread send <thread> <message>` (`-` reads the message from standard input) from a shell. There is no other.

## New launches

Use the [account-pool skill](../account-pool/SKILL.md) before starting a successor or assigning a brief.
`bun run beep orchestrator launch-plan` shows the general order used for a lapse. Add `--efficiency`
for work that includes CI speed, back-pressure or another efficiency objective. Check pins and binding rules
before dispatch. A running thread follows server recovery. A new successor still needs the register write
before a single start, and takes over using the procedure below.

## Sending

- Give each `t3_thread_send` a `clientRequestId` that names the send, not the moment: the generation, the event and
  its subject, such as `g7-red-1532-a1b2c3d` (generation 7, red on #1532 at head `a1b2c3d`). A retry of the same send
  reuses the id, so T3 Code drops the copy. The `t3 thread send` line has no such flag: from a shell, read before you
  resend.
- When a receipt is unclear, read the thread (`t3_thread_read`) and look only at what came after your own message.
  Never resend blind.
- A message says the event, the pull request and its head, what is asked, and where it is recorded. It carries no
  environment id, host address, token or account.

## 1. Take over

1. `bun run beep orchestrator who`. If it names another thread whose lease has not lapsed, you are not the
   orchestrator: report to that thread and stop. If it names your thread (a handover to you), or says the record is
   empty, released or lapsed, go on.
2. Check that this session can send. Send one short message to your own thread (`t3_thread_send` with
   `mode: "queue"` and a `clientRequestId`, or `t3 thread send <your thread> "orchestrate send check"`). If the send is
   refused (an auto mode that blocks `t3_thread_send`, no T3 CLI, no thread id), stop. Do not claim. Say so to
   Benjamin with the ask tool, or under **Needs Benjamin** in a headless run. A holder that cannot send routes
   nothing.
3. `bun run beep orchestrator claim`. It wins on an empty record, a released one or a lapsed lease, and is refused
   with the holder's name otherwise. If the CLI refuses a delegated caller, stop and use a top-level thread.
   If someone else holds the role, go back to step 1. A successor named
   by a `handover` claims the same way; that fills in its title, harness, model and machine.
4. Broadcast, once to each live unit: "the orchestrator is `<your thread>`; `bun run beep orchestrator who`". The live
   units are the register's rows of kind `thread` (`bun run beep orchestrator register list`) and the owners of the
   open pull requests (`bun run beep orchestrator sweep`, then `bun run beep orchestrator route <n>` for the call that
   reaches each). One `clientRequestId` per recipient, such as `g7-takeover-<thread>`.
5. If the timer started this thread (its first message is `/orchestrate` and the lapsed record), the register holds
   a row for it, `orchestrator-successor-<generation>`. Once your claim holds that generation, retire the row:
   `bun run beep orchestrator register retire --id orchestrator-successor-<generation>`. Until then the timer starts
   no other successor for a sweep's interval; after that it starts another.
6. `bun run beep orchestrator timer status`. The timer should be active and its files as `timer install` writes
   them. If not, say so in the hand-back; installing it is the owner of goals/orchestrate's step, not part of taking
   over.

## 2. Run

The timer runs `bun run beep orchestrator sweep --deliver` every 30 minutes and sends the report to the thread the
record names. The sweep renews nothing. When it arrives:

1. `bun run beep orchestrator renew`. A refusal (`NotHolder`) means the lease lapsed and another session claimed the
   role: stop acting as the orchestrator, and report to the thread `who` prints. When no command runs at all (the
   shell fails on every call, as E2BIG did on 2026-12-13) but sends still work, renew nothing: say so to the units
   you route, and the lease lapses and the timer starts a successor within the hour.
2. Read the report's table. A partial sweep names the reads that failed. Leave incomplete rows for the next sweep.
   When jobs or the main push are unavailable, treat a red result as provisional until the comparison succeeds.
   Act on the remaining lines by the table below.
3. Delegate any larger read (a run's logs, a long diff, a thread's history) to a child or to the owner, and keep only
   its answer. The orchestrator's context is for routing. The orchestrators of 2026-12-09 compacted on routing detail.

| Event | Where it is recorded | What follows |
| --- | --- | --- |
| Red introduced on a pull request | the pull request's run | `route <n>`, then send the owner the failing job and the head. The owner fixes it on its branch |
| Red inherited (red on `main`'s last push run too) | the register: one unit owns the fix (`register add --owns "main red: <job>"`) | One owner and one fix for the red on `main`, whose body says `Mends main: <job>`. Tell the other owners it is not theirs and to wait for it |
| Cancelled and superseded (a "not held" job included) | the pull request's runs | Nothing. The newer run speaks for the head |
| Conflicting | the pull request | `route <n>`, then ask the owner to merge `main` into its branch and push |
| Waiting on review threads | the threads on GitHub | `route <n>`, then send the owner the thread count. The owner answers each one on GitHub |
| Green, no open threads | the pull request | The holder merges it, by "Keep merging" below. The owner may merge its own first; the fence lets either through and refuses everyone else |
| A decision of Benjamin's | a decision file: the root's `decisions/` for a product decision, the exploration's or goal's `decisions/` for an architecture one (`CLAUDE.md`, "Decisions by dialog") | Send the owner the file's path, never his words alone. Never a second log |
| A new lane, before its pull request | the register: `register add --id <name> --kind thread --address <thread> --machine <machine> --owns "<what>" --orphan-plan "<plan>"` | The first row needs an orphan plan: what to do when nobody can reach the unit |
| A unit silent past its lease (the sweep lists it) | the register | Read its thread (only after your last message), then follow its orphan plan; `register convert` or `register retire` as it says |
| A unit moved (a new thread, a new machine, an account spent and moved by account-pool) | the register | `register convert --id <name> --address <thread>` (and `--machine`, `--state`) |
| A unit retiring | the register | `register retire --id <name>`. The ref's history keeps its row |

### Keep merging

Merging is the holder's standing work, not a favour to an owner who has finished
([decided](../../../goals/orchestrate/decisions/2026-12-25-the-holder-keeps-merging-ready-pull-requests.md)). Do it at every
wake: the sweep, a pull request's watch, a child's hand-back, an owner's message, the end of a merge.

One command carries out the list below
([decided](../../../goals/orchestrate/decisions/2026-12-26-one-command-lists-and-queues-ready-pull-requests.md)). Run
`bun run beep orchestrator ready` at every wake: it prints each open pull request as ready or with everything that
blocks it and its owner, then the merge queue and `main`'s last runs. `bun run beep orchestrator ready --queue` submits
every ready one through the gate, each at the head it has just read, and prints what the gate refused. It does not wait
for the queue. "Not known" means GitHub did not answer in full, so run it again. A review can still end after a pull
request was queued: read a late finding, and when it is right, take the pull request out of the queue and route the
finding to its owner. Files frozen for a time are listed in
`packages/tooling/tool/cli/src/commands/Orchestrator/FrozenFiles.data.ts`. Add an entry when a goal's plan freezes some,
and remove one when the command says its time has ended.

1. List the open pull requests. Call `watch_pull_request` with `until: "merged"` once for each one not watched yet.
   A check that ends or a conflict then wakes this thread at once, and nothing waits for the next sweep. T3 keeps the
   watch across pushes. Where T3's tools are missing, the sweep is the wake.
2. A pull request is ready when all of these hold:
   - Its branch is in this repository, not in a fork.
   - It is not a draft and has no `hold` label.
   - It has no conflict and no unresolved review thread.
   - Its current head has not left the merge queue unmerged, dropped or taken out by hand. A newer commit clears this.
     Read why it left. When the reason does not lie in the change, send the same head again with the command in step 3.
     `--queue` never does that.
   - Every check on its current head has ended and none is red. Read the whole rollup, since T3's notice of the
     required checks comes first. A cancelled run that a newer run of the same workflow replaced does not count.
   - It changes no file that a decision or a goal's plan has frozen.

   A pull request from a fork is never merged as standing work. The holder reads it whole and asks Benjamin.
3. Merge each ready one the same turn, in the background: `bun run beep pr merge <n> --wait --head <sha>`, with the
   head you read. Do not wait for the owner to ask. Do not wait for one merge before starting the next: `main`'s merge
   queue tests each head merged with the ones ahead of it. When order matters, start the later one after the earlier
   one has landed.
4. Route each one that is not ready by the table above in the same turn, so it becomes ready.
5. When the queue drops an entry, read why. Run a job again if it stopped at its time limit before it ran anything.
   A real failure goes to the owner.
6. When `main` is red the gate refuses every pull request but the one that mends it. Mending `main` comes first, as
   one pull request whose body says `Mends main: <job>`.
7. When one lands, tell its owner, who cleans up the worktree, and retire its register row if it has one.

A wait is written on the pull request, not remembered, so the next holder sees it. It is a draft, or the `hold` label
with a comment that says why and what ends it. The holder takes off only a hold it set, once its reason has ended. A
hold of Benjamin's names his decision.

Merging deploys nothing. This section gives no leave for a deployment, a release or a merge by any other command.

### When the sweep stops

`bun run beep orchestrator timer status` says whether the timer is installed and when it last and next fires. If the
sweep stopped arriving, check it there first.

## 3. Hand off

1. Convert in-process units first. A native sub-agent or a background shell dies with this session: move its work to
   a thread of its own, then `bun run beep orchestrator register convert --id <name> --kind thread --address <thread>`.
   Retire what has ended.
2. `bun run beep orchestrator handover --to <thread> --machine <machine>`. One commit moves the holder, the register
   and the sweep's target together. The next timer firing reaches the successor with nothing rebound. The successor
   must be a top-level thread. The CLI refuses delegated T3 targets before moving the lease and refuses writes
   from a delegated T3 thread before looking up its parent.
3. Send the successor a brief: the promises made, the next actions, the pull requests on `hold` and what each waits
   for, and anything waiting on Benjamin. The brief is prose and goes by `t3_thread_send` only. It never goes on the
   ref, which is public: no environment id, host address, token or account there. Ask the successor to run this
   skill's take-over; its `claim` completes the move.
4. Broadcast as in take-over step 4, naming the successor's thread.

To stop without a successor, `bun run beep orchestrator release` lets any session claim at once. A holder that just
stops loses the role 60 minutes after its last renewal, and its later commands are refused.
