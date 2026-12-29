---
type: Plan
title: "agent-threads, plan"
description: The ten steps of the agent-threads goal, a pull request each, what each waits on, and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is `todo`, `doing`, `done` or `dropped`, and nothing else is
written in that cell but a link: a lane's notes go in `history/<date>-<lane>.md`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | A segment is stored as a zstd frame, after redaction and named by the hash of what is stored; every reader opens a frame or an earlier plain segment; the erase by fingerprint compares with the kept size, not with the range read | nothing | done |
| 2 | Owners: the schemas (an owner, its store's name, the signs that show one, a thread as the group of its files, where it is placed and by which rule, the mark that says why one is to sort), then the placement as a pure function over the whole group, then `bun run beep agents owners`, which prints counts alone. A copy is one thread with its source, and a started thread takes on its starter's signs. Then the rules, first match wins: two clients are to sort; one client's folder in a working folder or a tool's input, the longest match deciding and a short list of shared tools ignored, is that client's; a mail or file connector, a client's name that Benjamin typed, or a starter nobody found is to sort; a folder listed private; the folder most of the thread ran in, by its remote or by a listed path for a deleted worktree or a repository without one, is his; the rest is private | nothing | done |
| 3 | Every place that holds Claude Code threads: each configuration folder, T3 worktrees, a clone found by its remote, a session folder whose main file is gone, and the two older snapshots that hold sessions no live folder has. A place not read is named in a local report, never in a receipt the Worker reads. The links that no line of a session names: a file that begins at a compaction goes with the file that holds the message before it, and a thread that T3 started goes with its starter, by the starter's words and a start within ten minutes. A thread that T3 marks as started and whose starter nobody found is to sort. A repository's owner is read from all its remotes, since a clone of another's work has their address as its origin | 2 | done |
| 4 | The rebuild keeps what it downloaded, on disk and not in a folder held in memory, and fetches only new evidence; the hourly briefing build uses it, and so does an erase, which today reads every object one at a time | 1 | done |
| 5 | Erase: an erased session's next lines are refused at capture and at rebuild, by a private list kept on both machines, since no route of the live Worker gives one. The timer stands aside while an erase prepares, and several threads are erased in one go. The erase by fingerprint takes a short rolling checksum of the secret beside its hash and length, and hashes only where that matches (it now hashes at every byte of the store). The hole that one leaves in a file no longer stops the next: at a tombstone or a sealed key it starts again with an empty suffix, tested by a second erase after one that removed a middle range. Ranges that overlap, from a file that grew between a crashed run and its retry, are read once | 1, 4 | done |
| 6 | Messages: a table with the author's kind (typed by a person, sent by an agent, added by the harness), the text, the segment and byte range it came from, and the line it was copied from; a handoff or a compaction summary is the harness's words, never a person's; copied lines leave the other tables too; `bun run beep agents search`. The table stays on the machine that builds it: the live Worker's list of tables is fixed, and a table it does not know stops every publish | 3, 4 | done |
| 7 | His own store: the rebuild machine's checkout first, then the capturing machine's; the timer at least hourly, sending what has been quiet for twelve hours or waited for a day; every one of his repositories; `bun run beep agents restore` and one thread restored and compared. A repository of his with no remote gets its `owner/name` from the list first, since the live Worker refuses to erase from a manifest without one. **Before anything is sent,** the two older snapshots are on the private list of places, what is still unread is listed, and a thread that T3 started and that only its starter's words placed goes to no store until one of these holds: (a) T3 Code's own list, which step 8 reads, settles its starter; or (b) the same words given earlier by a session of another owner, at any time, send the thread to sort. The [one count Benjamin allowed](decisions/2026-12-25-one-local-count-before-step-7.md) says how many threads (b) would send to sort, and (a) or (b) is chosen on it. It runs when this step is next, not before | 1, 3, 4, 5 | dropped [what grows](history/2026-12-26-own-store.md) |
| 8 | T3 Code first, then Codex, one pull request each. T3 is the index and not a second session: its thread names the harness sessions under it, who sent each message and from where, read at least daily because T3 prunes its events after about a day. Its own list of who started a thread settles a starter that step 3 could only match by words or leave to sort, and it joins the sessions that one T3 thread goes through when its context is cleared. Codex's compressed files are read, and its threads that exist only in its database; a fork goes with the source it needs. A thread that began with a handoff is judged with the one it came from, whichever harness that one ran in. The owner rules read Codex's own folders and tools, for more client threads ran there than in Claude Code | 6, 7 | dropped |
| 9 | Corrections: the schemas of a correction (where the words are, never a copy of them; the agent's message before them; whose they are and how that is known; the pass and its version; how far it reaches) and of a proposal (a rule or a test in new words, the corrections behind it, whether a rule covered it before or since, its state), both following an erase; then the pass on his own store and its first batch shown to Benjamin | 6, 7, and T3 of 8 | dropped |
| 10 | Benjamin's first: he sees how many threads go to each store. How a thread leaves a locked bucket is settled with him, since private is also where threads are sorted. Then a bucket for each client and for private, with the segments, manifests and receipts all encrypted here, because a manifest names folders and sessions too; a notice on the machine when one stops receiving, as no Worker watches it; a restore proven for each; and every thread that sits in the wrong store moved | 2, 5, 7 | dropped |
| 11 | Before step 7 sends anything: transcripts of Benjamin's private launcher go to no store and are read by no count or pass, recognised by the model that Claude Code itself writes on a line; a session that names no model yet is held back and counted ([decision](../../explorations/agent-metrics/decisions/2026-12-25-transcripts-of-one-private-launcher-are-not-kept.md)) | nothing | done |
| 12 | Before step 7 sends anything: a capture that fails after its first piece leaves a queued run with a piece and no manifest, and the sender then stops at that run on every send. Such a run no longer blocks the ones after it, and its bytes are captured again | 6 | done |

## What was measured before the first step

On one machine, on 2026-12-24. Counts of the whole, with nothing that names a thread or a client.

- Claude Code's main folder holds about 34,800 transcript files and 62 GB. 3,302 of them are a session's own file, and
  they fold to about 3,000 once a copy goes with its source. At most about 1,630 of those are conversations a person may
  have started. The rest were started by an agent, a script or a schedule, or never got an answer.
- 487 threads that T3 started were linked to their starter from the transcripts alone. 125 of them are children of a
  client's thread and show no client's file themselves, so without the link they would be counted as his.
- 18 files begin at a compaction whose first half is in another file under another identifier. In 3 of them the halves
  show different owners. 37 more begin with a handoff from T3, and most of those first halves are not Claude Code's.
- 579 Codex threads ran in a client's own folder. The same test over all of Claude Code finds about 120.
- The first full count of step 2 could not read 19 repositories that threads point to, and held back every thread that
  touches one. Some were mended after it, by how much is not measured. The count is repeated, and what is still unread is
  listed, before anything is sent.
- 63 sessions worked on something named after a client inside his own repositories. The rules leave them his. Whether they
  are that client's files is Benjamin's to say, before step 10.
- T3's background compaction copies a whole transcript and gives every line a new identifier, so a file's hash does not
  find the copy. Each copied line names the session and the line it came from, and that does. This was read from the code
  that makes the copy, not from a real file known to be one.
- Compressed, the whole folder is about 8 GB. In pieces of 16 MB a transcript shrinks about seven times.
- The record in use holds this repository's sessions only when their folder lies under the one enrolled clone. Its T3
  worktrees are left out and no receipt says so.
- A thread that T3 moves to another account goes on in a new file in another configuration folder, with a new session
  identifier. The new file opens with a machine's summary of the old one.
- The T3, Codex and Grok readers have never run on real threads. As they are, the Codex reader would skip most of its
  files without a word, and the T3 reader never opens the tables that hold whole messages.
- The hourly briefing build downloads the whole store each time. That is why step 4 comes before the store grows.
- Where a session started does not say whose it is, so the paths it touched decide. Mail and browser pages show no path.
- A name or a path that appears only in a tool's result was almost never a true sign in a sample read by hand. It is
  noted beside the thread and does not place it.
- No mark in a T3 Code transcript says whether a person or an agent wrote a message; T3's own table does. An answer in a
  dialog can be an agent's too. This is why step 9 waits for T3. On Claude Desktop about a quarter of the messages look
  like suggested replies he clicked: they show that he agreed, never how he words a thing.
- Benjamin types about 220 messages a week in the sessions that are his beyond doubt. That is few enough to read every
  one, and his corrections read as polite new instructions, so a filter on words would miss most of them.
- In eight weeks no pattern of his corrections reaches the bar the loop uses, five cases over fourteen days. The pass
  needs a bar of its own. The most common useful finding is a rule that was there and did not hold.
- The live Worker stores a compressed segment and any repository's manifest without a new version. This was read from the
  code it was built from; nobody has sent it one.
- An erase or a move reads the whole store once and rebuilds it once. At a store of his size that takes hours for each
  thread until steps 4 and 5 are done, so no thread is moved before them.

## Closing note

Dropped on 2026-12-29 by [Benjamin's decision](../../explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md).

[How it stops](../../explorations/agent-metrics/decisions/2026-12-29-agent-threads-stops-and-its-recording-is-paused.md)
was his choice too.

- **What works and stays.** Steps 1 to 6, 11 and 12 are merged. Stored records stay untouched.
- **What stopped.** The session's work on step 7. The unfinished work is one commit, `93db8b8f7b`, on the local branch
  `t3/agent-record-line-counts`. It is not pushed: the push check refuses a test option named `then`
  (`CertainLines.test.ts`, line 245, in that commit). The recording on this workstation is
  paused: its timer is off since 2026-12-29T08:32Z. The question put to Benjamin called the recording hourly; the timer
  was in fact daily. The version that was recording is older and lacks the privacy rules he chose.
- **How to take it up again.** Record a new answered decision and set the SPEC's `status` to `active`. On the kept
  branch, rename that option, run `bun run check:changed` and push. Finish the privacy rules before the timer is turned
  on again, then carry on at step 7.
- **Still open after that commit.** Joining private copies by their first line, hashes of the places they used, the
  folder a later clone replaced, and the README's limit.
- **Do not run `agents stored-keys` on real records.** It came with
  [#2478](https://github.com/beep-effect/inventory-import/pull/2478) and has known faults in how it counts. A small
  separate change takes it out.
