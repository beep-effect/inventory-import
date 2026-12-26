---
type: Decision
title: "Transcripts of my private launcher are not kept"
date: 2026-12-25
state: answered
chose: benjamin
asked: chat
options:
  - "Keep no transcripts of it, only its numbers"
  - "Keep them in the private store"
recommended: "Keep no transcripts of it, only its numbers"
answer: "at least I don't want the transcripts stored or analyzed for [the launcher] other telemetry is fine."
decides: goals/agent-threads#7
governs:
  - packages/tooling/tool/agent-record/src/PrivateModels.rules.ts
---

# Transcripts of my private launcher are not kept

**Question.** One launcher runs Claude Code on models of another provider, for work I keep to myself. Do its threads go
to a store like the others?

**Answer.** No. In my words: "at least I don't want the transcripts stored or analyzed for [the launcher] other telemetry
is fine." I said it in a chat about another repository's telemetry, without being asked. The two options above are the
agent's wording of what I turned down and what I chose.

**Rationale.** What is said there is mine alone, and no lesson from it is worth a copy. How many runs there were, how
long they took and what they cost say nothing of what was said.

**What follows.**

- No transcript of it goes to any store, the private one included. No count of content, search or corrections pass reads
  one.
- A session is recognised by the model that Claude Code itself writes on a line. A name in what a tool answered does not
  count, so an ordinary session that only mentions the provider is kept.
- One such line in any transcript of a session keeps the whole session out. Its sub-agents' transcripts count, and so do
  its copies in another project's folder of the same account. Capture does not look for copies under another account.
- A session that holds the words of a private one is kept out with it: a copy, a session that carries it on, and one
  that begins at a compaction written there. Capture looks for the last kind in the same project folder alone. What
  happens when the first session is not here any more is a decision of its own, of 2026-12-26.
- A session that names no model yet is held back and counted, by the capture and by the count of owners, until a line
  names one. One with a transcript that cannot be read waits too, and the report says so. In every session, what
  follows the last answer waits for the next, since the launcher may give it. The last words that nobody answered are
  never captured.
- A session that began on an ordinary model and later goes on under the launcher keeps what was captured before the
  change. Nothing more of it is captured.
- Each capture says how many sessions were kept out for this, also when there were none.
- What is stored now holds none of it, as far as this machine's list of what it captured shows. If any turns up later,
  removing it is a deletion, and mine to allow.
- Launchers of other harnesses may be private too. I named only this one; the agent asks me before step 8 reads those
  harnesses.
