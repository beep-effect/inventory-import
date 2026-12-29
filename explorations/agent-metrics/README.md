---
type: Exploration
title: Agent metrics
description: A coding-agent metrics and eval system designed from first principles for a team on many harnesses and providers; how agent behaviour is modelled, where the record lives, and how the evidence improves the harness.
status: graduated
stage: graduated
next: Nothing is under way. agent-record, agent-outcomes and agent-briefings are done; agent-loop and agent-threads were dropped on 2026-12-29.
---

# Agent metrics

Benjamin's request is in [CAPTURE.md](CAPTURE.md). Decisions are one file each in `decisions/`. The plan is the
[brief](BRIEF.md).

| Report | Headline |
| --- | --- |
| [01 What exists](research/01-what-exists.md) | beep-effect's system parses two harnesses into three overlapping stores, refuses content, never collected an outcome and never ran an experiment; what lasted is a census and a wait timer. Six harnesses keep rich records on one machine and share no id. This repository already holds unrecorded agent evidence. |
| [02 The field](research/02-the-field.md) | Five research lanes on four providers, 54 of their 234 claims checked against primary sources (18 stood, 36 corrected). No product is the team record. The span vocabularies are still at Development status. Open files on object storage, read by DuckDB, with outcomes from git and CI, is what the lanes agree on. |
| [03 The ADHD run](research/03-the-adhd-run.md) | 36 ideas from six providers, 22 of them traps by two of three judges on three providers. Four directions deepened and attacked against the repository: the raw record with separate witnesses, and "silence is not zero", hold with amendments; outcomes and briefings did not hold as sketched and are amended. |

## Goals

Graduated on 2026-12-03 from [the brief](BRIEF.md), which Benjamin signed that day
([decision](decisions/2026-12-03-the-brief-matches.md)).

List this packet’s goals and their status with `bun run beep docs links explorations/agent-metrics`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/agent-metrics[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.

## What is decided

Twenty-two answers, 2026-12-03, each a file in `decisions/`:

- Whole sessions are shared with the team after secrets are stripped on the machine.
- The record is open-format files on Cloudflare R2; DuckDB or any other engine is a reader.
- Only Benjamin's machines send at first, and every record carries a person, a machine and an account.
- Built here, liftable: nothing inventory-specific in the model.
- All of the data: everything a harness records is kept, and a run's settings are fields of the model.
- Each harness's own files are the record, and every table is rebuilt from them; one run seen by several
  recorders is never merged at collection.
- A writer reaches the bucket through an ingest Worker, with a token of its own.
- Nothing cut from agent sessions appears in this public repository or on its pull requests.
- A merge held up unless its lines are rewritten within 30 days or `main` went red on it.
- No table format at first: plain partitioned Parquet beside the raw files.
- No trace viewer runs all the time; a command exports a session into one started when wanted.
- The MCP server gives prebuilt briefings and read-only SQL, and takes no writes.
- The out-of-band agent changes the harness only by opening a pull request a person merges.
- A machine collects only the sessions of the repositories it has enrolled (superseded on 2026-12-24, below).
- Redaction replaces each secret with a typed placeholder and counts it; the session still uploads.
- The model has one neutral unit of work; each repository declares its kinds.
- The first slice is Claude Code alone, from capture to one true number.
- A person is named by their GitHub login, bound to their ingest token.
- The ingest Worker's daily timer tells Benjamin privately when a machine has gone quiet.
- The record does not expire; a command erases a session or a secret and leaves a tombstone.
- The work is four goals in order: `agent-record`, `agent-outcomes`, `agent-briefings`, `agent-loop`.
- The brief matches, and with it two rules it proposed: an outcome never defaults to success, and a session is
  linked to a merge by evidence with a confidence. The goals are seeded and none is started.

Five more, 2026-12-24:

- [Every thread is kept](decisions/2026-12-24-every-thread-is-kept-in-its-owners-store.md), each in the store of its
  one owner: Benjamin, a client or private.
- [Compressed plain files on R2](decisions/2026-12-24-plain-files-on-r2-with-a-store-for-each-owner.md), a separate
  store for each owner. The Iceberg catalog gets a trial when a second learning pass starts writing.
- [The stores are the backup](decisions/2026-12-24-the-stores-are-the-backup.md); there is no nightly copy of the
  harness folders.
- [The first learning pass](decisions/2026-12-24-the-first-learning-pass-is-my-corrections.md) looks for Benjamin's
  corrections to agents.
- [Only a general lesson he signs](decisions/2026-12-24-only-general-lessons-i-sign-leave-a-clients-store.md) leaves a
  client's store.

Eight more the same day, once the threads had been counted:

- [Who counts as a client](decisions/2026-12-24-who-counts-as-a-client-is-a-private-list.md) is answered, and the list is
  private. [A repository of his can be on it as private](decisions/2026-12-24-a-repository-of-mine-can-be-listed-private.md),
  and [a client's own clients share its store](decisions/2026-12-24-a-clients-own-clients-share-its-store.md).
- [A thread with no certain owner](decisions/2026-12-24-a-thread-with-no-certain-owner-goes-to-private.md) goes to the
  private store, marked to sort.
- [A thread is sorted and sent](decisions/2026-12-24-a-thread-is-sent-after-twelve-quiet-hours.md) after twelve quiet
  hours, and [one in the wrong store is moved](decisions/2026-12-24-a-thread-in-the-wrong-store-is-moved.md).
- [The client stores and the private store are encrypted on the machine](decisions/2026-12-24-client-and-private-stores-are-encrypted-on-the-machine.md),
  and each is [a bucket with no Worker in front](decisions/2026-12-24-a-bucket-for-each-client-with-no-worker.md).

Five about erasing, 2026-12-25:

- [The list of erased sessions](decisions/2026-12-25-the-list-of-erased-sessions-is-one-1password-item.md) is one
  1Password item that each machine reads before it sends or rebuilds.
- [An erase of a secret goes on past an unexplained gap](decisions/2026-12-25-an-erase-goes-on-past-a-gap-and-names-the-file.md)
  and names the file, and [the secret has at least 8 bytes](decisions/2026-12-25-a-secret-erased-by-fingerprint-has-at-least-8-bytes.md).
- [An erased session also leaves the copies of what was sent](decisions/2026-12-25-an-erase-also-clears-the-copies-of-what-was-sent.md),
  on each machine the next time it sends.
- [Lines copied from an erased session](decisions/2026-12-25-copied-lines-of-an-erased-session-are-left-out.md) are
  left out of search and the other tables, and counted.

Two about what is never kept, 2026-12-25 and 2026-12-26:

- [Transcripts of one private launcher](decisions/2026-12-25-transcripts-of-one-private-launcher-are-not-kept.md) go to
  no store and are read by no pass; numbers about its runs are fine.
- [Whose models it runs](decisions/2026-12-26-the-code-does-not-say-whose-models-are-private.md) stands in a file of
  each machine's own, never in this repository. Without the file nothing is captured.
- A session that carries on from one whose transcript is gone from the computer is
  [held back and counted](decisions/2026-12-26-a-session-whose-source-is-gone-is-held-back.md).

## Open questions

None blocks the first goal.

Deferred, each asked when its step is reached (the brief's "Deferred" gives the step):

- The package layout and family.
- How the private notice reaches Benjamin, and its threshold.
- Whether a reader other than the MCP server on an enrolled machine is let in, and how.
- Who may read content, asked when a second person joins.
- The order in which the other harnesses are added.
- Whether the pull-request footer gains the person, the machine and a mark for the loop.
- Whether the quality loop writes its rounds where they last.
- Where the loop runs, how often, how many pull requests it may have open, and what it must show first.
- Whether the proxy keeps a record of each request.

## Trail

- 2026-12-03: captured. Eight readers went through beep-effect's ai-metrics, this repository, one machine's
  harness data and the DuckDB and Phoenix checkouts (report 01).
- 2026-12-03: four decisions answered in a first round, and a fifth said unasked ("we want all of the data").
  Research lanes started on Muse Wonder 1.0, Grok 4.7 (once through T3, once natively for X search), GPT-6.2 Astra
  and Gemini 4 Neon; an ADHD run started on six providers, each under its own frame.
- 2026-12-03: the ADHD run returned 36 ideas; three judges on three providers scored them, four directions were
  deepened and each attacked against the repository (report 03). A second round answered: raw files are the
  record, an ingest Worker, nothing from sessions in the public repository, rework within 30 days.
- 2026-12-03: the research lanes returned and 54 claims were checked (report 02). A third round answered: plain
  files first, no standing viewer, briefings and read-only SQL, the loop opens pull requests.
- 2026-12-03: a fourth and a fifth round answered: enrolled repositories only, redaction replaces and counts, a
  generic unit of work, one harness end to end first; a person is a GitHub login, the Worker watches for silence,
  kept and erased by command, four goals in order. The brief written.
- 2026-12-03: Benjamin signed the brief. Graduated to `agent-record`, `agent-outcomes`, `agent-briefings` and
  `agent-loop`, seeded and not started.
- 2026-12-24: Benjamin asked whether whole threads are kept for later learning. Five decisions answered: every thread
  kept in its owner's store, plain files on R2 for each owner, the stores as the backup, his corrections as the first
  learning pass, and only general lessons he signs leaving a client's store.
- 2026-12-24: the threads were counted and the owner rule tried on them. Eight more decisions answered in two rounds.
  `agent-threads` seeded, with its first step under way.
- 2026-12-29: `agent-loop` and `agent-threads` were dropped with
  [the goal set](../ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md), and
  [the recording on this workstation is paused](decisions/2026-12-29-agent-threads-stops-and-its-recording-is-paused.md).
