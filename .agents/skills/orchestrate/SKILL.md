---
name: orchestrate
description: Hold the orchestrator role of this repository, the one session that routes red checks, conflicts and review threads to the session that owns each pull request, fixes an inherited red on main once, keeps merging every pull request that is ready through the gate, starts the next planned work when the merge queue is empty and relays Benjamin's decisions. Three procedures on `bun run beep orchestrator`, for Claude and Codex alike - take over (who, a send check, claim, the broadcast), run (renew and read the sweep at every wake, the event table, questions for Benjamin, keep merging, keep work started) and hand off (convert in-process units, handover, the brief). Use on /orchestrate, when asked to take over, run or hand off the orchestrator role, when a thread is started with a lapsed record, or when a sweep arrives in this thread.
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
5. If the sweep timer started this thread (its first message is `/orchestrate` and the lapsed record), the register holds
   a row for it, `orchestrator-successor-<generation>`. Once your claim holds that generation, retire the row:
   `bun run beep orchestrator register retire --id orchestrator-successor-<generation>`. Until then the timer starts
   no other successor for a sweep's interval; after that it starts another.
6. `bun run beep orchestrator timer status`. Both timers should be active and their files as `timer install` writes
   them ([decided](../../../goals/orchestrate/decisions/2026-12-26-the-sweep-timer-is-back-on-and-silent-when-nothing-changed.md)).
   If one is off, `bun run beep orchestrator timer install` in DankStation's primary clone turns both on.

## 2. Run

Two timers run. `bun run beep orchestrator tell` runs every minute and sends each red job's failing lines to the
thread that did the work. `bun run beep orchestrator sweep --deliver` runs every half hour and sends you the sweep. It
stays silent when nothing changed since the sweep it last sent you and your lease outlasts the next one by more than
five minutes. So silence is no fault, and a sweep that says nothing new means your lease needs renewing. The timer
renews nothing for you: the lease lapses 60 minutes after your last renewal, and the next sweep then starts a
successor thread. At every wake (a sweep, a pull request's watch, a child's hand-back, an owner's message, the end of
a merge):

1. `bun run beep orchestrator renew`. A refusal (`NotHolder`) means the lease lapsed and another session claimed the
   role: stop acting as the orchestrator, and report to the thread `who` prints. When no command runs at all (the
   shell fails on every call, as E2BIG did on 2026-12-13) but sends still work, renew nothing: say so to the units
   you route. The lease lapses within the hour, and the sweep timer then starts a successor.
2. `bun run beep orchestrator sweep`, and read its table. A partial sweep names the reads that failed. Leave
   incomplete rows for the next sweep.
   When jobs or the main push are unavailable, treat a red result as provisional until the comparison succeeds.
   Act on the remaining lines by the table below.
3. Delegate any larger read (a run's logs, a long diff, a thread's history) to a child or to the owner, and keep only
   its answer. The orchestrator's context is for routing. The orchestrators of 2026-12-09 compacted on routing detail.

| Event | Where it is recorded | What follows |
| --- | --- | --- |
| Red introduced on a pull request | the pull request's run | `tell` sends the failing lines within a minute or so to the helper the footer names, or to the root thread when it names none or the helper cannot be found, and asks for one push once the run has ended. Do not send those lines again. Nothing else tells the helper that the run is over: when your pull request watch wakes you at the end of the run, send the thread that was told one short "the run has ended" word, once. If the job was not told (its owner has a question open, or it failed over an hour ago), `route <n>` and send the failing job and the head yourself |
| Red inherited (red on `main`'s last push run too) | the register: one unit owns the fix (`register add --owns "main red: <job>"`) | One owner and one fix for the red on `main`, whose body says `Mends main: <job>`. Tell the other owners it is not theirs and to wait for it |
| Cancelled and superseded (a "not held" job included) | the pull request's runs | Nothing. The newer run speaks for the head |
| Conflicting | the pull request | `route <n>`, then ask the owner to merge `main` into its branch and push |
| Waiting on review threads | the threads on GitHub | `route <n>`, then send the owner the thread count. The owner answers each one on GitHub |
| Green, no open threads | the pull request | The holder merges it, by "Keep merging" below. The owner may merge its own first; the fence lets either through and refuses everyone else |
| A decision of Benjamin's | a decision file: the root's `decisions/` for a product decision, the exploration's or goal's `decisions/` for an architecture one (`CLAUDE.md`, "Decisions by dialog") | Ask him by "Questions for Benjamin" below. Send the owner the file's path, never his words alone. Never a second log |
| A temporary order for all sessions (local checks off, no deployments) | `AGENTS.md`, "Standing rules": one dated line that says what ends it | Merge that line the same day, then message only the threads now running. When Benjamin lifts it, remove the line and tell the same threads |
| A new lane, before its pull request | the register: `register add --id <name> --kind thread --address <thread> --machine <machine> --owns "<what>" --orphan-plan "<plan>"` | The first row needs an orphan plan: what to do when nobody can reach the unit |
| A unit silent past its lease (the sweep lists it) | the register | Read its thread (only after your last message), then follow its orphan plan; `register convert` or `register retire` as it says |
| A unit moved (a new thread, a new machine, an account spent and moved by account-pool) | the register | `register convert --id <name> --address <thread>` (and `--machine`, `--state`) |
| A unit retiring | the register | `register retire --id <name>`. The ref's history keeps its row |

### Questions for Benjamin

A question open in the holder's thread stops it from merging and routing. So the holder never asks there. It asks
through a T3 thread of its own
([decided](../../../goals/orchestrate/decisions/2026-12-26-questions-go-to-one-questions-thread.md)).

1. Find the thread titled "Questions for Benjamin" with `t3_thread_list`. If there is none, launch it with
   `t3_thread_launch` under that title.
2. Send it the question with `t3_thread_send`: an id that names the question, its exact words, the options with the
   recommended one first, and the background he needs to answer. A question must stand on its own there. Ask it to
   put the question with its ask tool and to send his answer back verbatim, with the id, to your thread.
3. Go on merging and routing. Hold only the work his answer would change.
4. When the answer arrives, read that thread (`t3_thread_read`) and check that he gave it there, to that question and
   in those words. A message alone is not his answer. Then write the decision file and act on it.

The brief of a hand-off names each question still open by its id and the thread's title.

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

### Keep work started

At every wake, when the merge queue is empty (`bun run beep orchestrator ready` prints it), start the next planned work
without being asked
([decided](../../../goals/orchestrate/decisions/2026-12-26-the-holder-starts-the-next-planned-work.md)):

1. For each `goals/*/SPEC.md` with `status: active`, read the `todo` rows of its `PLAN.md`. Leave out a step that is
   blocked, waits for a date, or already has a register row, an open pull request or a live thread.
2. Start the steps that need no decision of Benjamin's, each in a worktree thread of its own, on the account the
   [account-pool skill](../account-pool/SKILL.md) gives. Run `machine-load` first and keep to the delegation rules in
   force. Add a register row for each start.
3. Put the steps that need him in one round, by "Questions for Benjamin" above.
4. Say in one line per step: started, asked, or why it waits.

### When a timer stops

A sweep that does not arrive usually means that nothing changed. When none came for over an hour and you renewed
nothing in that time, or failing lines stop reaching owners, `bun run beep orchestrator timer status` says whether each
timer is installed and when it last and next fires. While the sweep's timer is down nothing starts a successor for a
lapsed lease. Until it is back, run `bun run beep orchestrator sweep --deliver` every half hour in DankStation's
primary clone: it does what one firing does, the message to the holder and the successor included. Without
`--deliver` the sweep only prints.

## 3. Hand off

1. Convert in-process units first. A native sub-agent or a background shell dies with this session: move its work to
   a thread of its own, then `bun run beep orchestrator register convert --id <name> --kind thread --address <thread>`.
   Retire what has ended.
2. `bun run beep orchestrator handover --to <thread> --machine <machine>`. One commit moves the holder, the register
   and the sweep's target together. The timers read the record, so nothing is rebound. The successor
   must be a top-level thread. The CLI refuses delegated T3 targets before moving the lease and refuses writes
   from a delegated T3 thread before looking up its parent.
3. Send the successor a brief: the promises made, the next actions, the pull requests on `hold` and what each waits
   for, and anything waiting on Benjamin. The brief is prose and goes by `t3_thread_send` only. It never goes on the
   ref, which is public: no environment id, host address, token or account there. Ask the successor to run this
   skill's take-over; its `claim` completes the move.
4. Broadcast as in take-over step 4, naming the successor's thread.

To stop without a successor, `bun run beep orchestrator release` lets any session claim at once. A holder that just
stops loses the role 60 minutes after its last renewal, and its later commands are refused.
