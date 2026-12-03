---
type: Decision
title: "A decision is frozen once answered; a change of mind is a new file, and a command marks the old one"
date: 2026-12-03
state: answered
reversal: "Let an answered decision be edited again, and hold a hand-written `state: superseded` equal to the new file's `supersedes:`."
---

Question: is a decision frozen once answered, and how does a superseded one show it? Of 465 decision files, nine were edited on `main` after landing, each to note a later event: five "Confirmed" lines and four supersession notes ([report 06](../research/06-the-adhd-run.md), idea 2). Supersession is written twice in the repository, neither time at both ends ([report 05](../research/05-a-graph-over-the-real-documents.md)).

Answer: frozen. Once `main` holds a decision as answered, the check refuses a change to its body or to its existing frontmatter values; the target of a link in it may still be repaired. A change of mind is a new decision file with `supersedes:`, which may name one part of the old decision. A command marks the old file with OKF's own `superseded_by:`, the one edit the freeze allows, and the check holds the pair equal. "I chose; the agent recommended the same."

Rationale: a decision is an event; the nine edits are the later events written into the earlier one. The mark in the old file is what `grep` and a reader on GitHub see, and since a command writes it and the check compares it, it is not a second hand-written end ([link written once](2026-12-03-a-link-is-written-once-at-the-end-that-asserts-it.md)). Rejected: frozen with supersession computed only (a plain read shows a dead decision as in force); editable with the pair held equal; left as it is.

Comes with it, from the sceptic's reading ([report 06](../research/06-the-adhd-run.md)): the frontmatter is parsed as YAML; the two values written before this (the sentence under `supersedes:` in `merge-conflicts`, the one `state: superseded` in `ideal-architecture`) stay as they are; the skill's `ADR-FORMAT.md`, `explorations/README.md` and `CLAUDE.md`, which tell an agent to edit the old file, change in the same pull request; the frozen logs are compared with a hash by a recorded choice, and a decision file is compared with `main`.

Not settled by this, each Benjamin's: whether the 80 product decisions of the root `decisions/` fall under the freeze; how his confirmation of a choice made under delegation is recorded once a "Confirmed" line can no longer be appended; whether who chose and what was recommended become fields; what the old file's `state` reads once it is marked.
