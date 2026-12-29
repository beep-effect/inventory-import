---
type: Goal
title: "agent-threads"
description: "Every agent thread from every repository kept in the store of its one owner, its text searchable, a restore proven, and a first learning pass that turns Benjamin's corrections to agents into proposed rules or tests."
status: dropped
from: explorations/agent-metrics
---

# `agent-threads`

**Dropped on 2026-12-29** by [Benjamin's decision](../../explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md). The
[closing note](PLAN.md#closing-note) says what stays and how to take it up again. The text below is as it was.

Opened on 2026-12-24 by
[every thread is kept, each in the store of its one owner](../../explorations/agent-metrics/decisions/2026-12-24-every-thread-is-kept-in-its-owners-store.md).
It carries on from [`agent-record`](../agent-record/SPEC.md), which keeps one repository's Claude Code sessions.

## Objective

Benjamin's Claude Code, T3 Code and Codex threads from every repository are kept safely and once, each in the store of
its one owner: his own, one client's, or private. He can search what was said in them. A first learning pass finds where
he corrected an agent, and proposes a rule or a test for each pattern, linked to the exact words that prompted it.

## Non-goals

- No second learning pass: people, projects and decisions need agreed types first. The Iceberg catalog gets its trial
  when that pass starts writing.
- No nightly copy of the harness folders: the stores are the backup.
- No change to the original transcripts. They are read, never moved, rewritten or deleted.
- No reader yet for Grok, Cursor, Antigravity, Kimi, Muse, Junie or OpenCode. Their folders are named in the local report
  as not read, so the gap is seen.
- No viewer that runs all the time, and no change to Phoenix or to beep-effect's ai-metrics.
- No proposal reaches a repository by itself. The pass writes to the owner's store; a rule that reaches a repository is
  written afresh, in a pull request.
- Nothing is learnt across stores. What leaves a client's store is a lesson Benjamin signed, and this goal builds no
  other way out.

## Constraints

- This repository is public. No quote, client name, client folder, session identifier or coverage note enters it or a
  pull request. Tests use invented sessions, and the list of owners is a private file under `~/.config/agent-record/`.
- The costliest mistake is a client's thread in another store. A thread whose owner is not certain goes to the private
  store with a mark that says why, and is counted. Until that store exists, it stays on the machine.
- A thread is judged and sent after twelve quiet hours, or once a day when it never rests. It is judged again whenever it
  grows, and moved when its owner changes: copied, the copy opened and compared, then erased where it was.
- The client stores and the private store are encrypted on the machine before upload, with a key in 1Password. A bucket
  each, made through the account API with a token that reaches it alone.
- Benjamin sees how many threads go to each store before the first one is sent to a client's store or to the private
  one, once.
- Secrets are stripped on the machine before anything leaves it.
- Every count a command prints says what it could not judge beside it.
- A reader ships before the writer it reads: the checkout that rebuilds and erases is updated before a checkout that
  captures.
- No deployment while [the pause](../../decisions/2026-12-24-no-deployments-until-further-notice.md) holds. The live
  Worker keeps its version and keeps serving Benjamin's own store. No step here needs a new one, as long as what is sent
  to it keeps the shapes that version knows: a repository on every source, its list of harnesses, its list of tables.
- Schema first, commands only, a pull request for each step.

## Acceptance

- [ ] Step 1: a captured segment is stored compressed; an earlier plain one still opens; an erase by fingerprint finds a
      secret in a segment that a redaction had shortened. Proof: the tests of `@beep/agent-record`.
- [ ] Step 2: `bun run beep agents owners` reads the private list of owners and prints, for each store, how many threads
      and bytes go there and by which rule, how many are marked to sort and why, how many still wait for quiet, and names
      no thread. Invented sessions in its tests cover one that touches two clients, one that touches a client late, one
      whose sub-agent alone touches a client, a copy whose source touches a client, a thread split over two accounts of
      which one half touches a client, a client's folder inside another client's, a deleted worktree, a repository with no
      remote, one of his repositories listed as private, and a folder that is on no list.
- [ ] Step 3: every place this machine keeps Claude Code threads is read, T3 worktrees and other configuration folders
      included, and a local report names each place that holds threads and was not read. A thread that another one started
      takes that thread's owner, and one whose starter cannot be found is marked to sort.
- [ ] Step 4: a rebuild downloads only what it does not hold yet, and gives the same tables as a full one.
- [ ] Step 5: an erased session does not come back with its next lines, and an erase by fingerprint finishes on a store of
      Benjamin's size within an hour.
- [ ] Step 6: every message is a row with who wrote it, its text and where the bytes are; a copied line counts once. A
      search returns the message and the thread it is in.
- [ ] Step 7: Benjamin's own store holds the threads of all his repositories. The collector looks at least every hour, and
      `bun run beep agents restore` gives back a thread whose text equals the original with its secrets replaced.
- [ ] Step 8: T3 Code and Codex threads are in the store, and a thread seen by two harnesses counts as one session.
- [ ] Step 9: the corrections pass has run on his own store, and Benjamin has seen its first batch: each proposal with the
      words it came from, how the pass knows they are his, and whether a rule already covered it and did not hold.
- [ ] Step 10: the client stores and the private store hold their threads, after Benjamin has seen the counts. A thread
      restored from each opens with the key from 1Password, and none of their threads is left in his store.

## Decisions

- [Every thread is kept, each in the store of its one owner](../../explorations/agent-metrics/decisions/2026-12-24-every-thread-is-kept-in-its-owners-store.md):
  the client rule beats the repository rule, and the whole session goes to that client.
- [Who counts as a client](../../explorations/agent-metrics/decisions/2026-12-24-who-counts-as-a-client-is-a-private-list.md)
  is a private list, a [repository of his can be on it as private](../../explorations/agent-metrics/decisions/2026-12-24-a-repository-of-mine-can-be-listed-private.md),
  and [a client's own clients share its store](../../explorations/agent-metrics/decisions/2026-12-24-a-clients-own-clients-share-its-store.md).
- [No certain owner](../../explorations/agent-metrics/decisions/2026-12-24-a-thread-with-no-certain-owner-goes-to-private.md):
  the private store, marked to sort.
- [After twelve quiet hours](../../explorations/agent-metrics/decisions/2026-12-24-a-thread-is-sent-after-twelve-quiet-hours.md)
  a thread is sorted and sent, and [a thread in the wrong store is moved](../../explorations/agent-metrics/decisions/2026-12-24-a-thread-in-the-wrong-store-is-moved.md).
- [One count on the workstation](decisions/2026-12-25-one-local-count-before-step-7.md) before his own store starts
  sending. Every other check is left to CI.
- [Client and private stores are encrypted on the machine](../../explorations/agent-metrics/decisions/2026-12-24-client-and-private-stores-are-encrypted-on-the-machine.md),
  and each is [a bucket with no Worker in front](../../explorations/agent-metrics/decisions/2026-12-24-a-bucket-for-each-client-with-no-worker.md).
- [Compressed plain files on R2](../../explorations/agent-metrics/decisions/2026-12-24-plain-files-on-r2-with-a-store-for-each-owner.md),
  a separate store for each owner, with Parquet tables that DuckDB reads.
- [The stores are the backup](../../explorations/agent-metrics/decisions/2026-12-24-the-stores-are-the-backup.md).
- [The first learning pass is his corrections](../../explorations/agent-metrics/decisions/2026-12-24-the-first-learning-pass-is-my-corrections.md).
- [Only a general lesson he signs leaves a client's store](../../explorations/agent-metrics/decisions/2026-12-24-only-general-lessons-i-sign-leave-a-clients-store.md).
- [Nothing from sessions in the public repository](../../explorations/agent-metrics/decisions/2026-12-03-nothing-from-sessions-in-the-public-repository.md).
- [Raw files are the record](../../explorations/agent-metrics/decisions/2026-12-03-raw-files-are-the-record.md): every
  table is rebuilt from them.
