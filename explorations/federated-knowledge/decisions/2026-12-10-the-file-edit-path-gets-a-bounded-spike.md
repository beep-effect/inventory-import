---
type: Decision
title: "The file-edit path gets a bounded spike"
date: 2026-12-10
state: answered
chose: benjamin
asked: chat
options:
  - "Spike file editing, limited to typed fields, each edit becoming a SubmitProposal"
  - "Keep files read-only until the read path is measured in goal 3's paired run"
  - "Build file editing into the goals with no spike"
recommended: "Spike file editing, limited to typed fields, each edit becoming a SubmitProposal"
answer: "Spike file editing, limited to typed fields, each edit becoming a SubmitProposal"
---

# The file-edit path gets a bounded spike

I chose; the agent recommended the same.

## Question

Research 17 found that reading the knowledge base as plain Markdown files is practical now, and that editing those
files is practical as a bounded spike: limited to typed fields, each edit becoming a `SubmitProposal`, so nothing
is overwritten and nothing needs merging. Do we spike the edit path?

## Answer

Yes. Benjamin, on that verdict: "I do think we should spike this."

The spike tests whether an edit made to a rendered Markdown file with any editor or with bash can be captured
against the base it was rendered from and turned into one `SubmitProposal` or one named refusal.

## What this does not decide

These stay open until research 20 and 21 report and the grilling round is held:

- whether prose may be edited, or typed fields only;
- where the rendered files live (a synced folder outside the repository, a tracked folder, an ignored folder);
- whether an edit is made in place or written as a separate proposal file;
- when the spike runs against the three-goal plan;
- whether [D20](2026-12-09-the-pilot-has-no-offline-queue.md) changes, since a synced folder is a cached read.

## Rationale

beep-effect's `agent-memory-store` already captures file edits against an exact base and measured it (research 17:
3,096 edits with none outside the edited span; typed status fields resolving 10 of 10 conflicts with 0 of 14
wrong). What it never built is the admit command, a census of edits that bypass hooks, and a trial of ids written
into the file. A spike is the cheapest way to learn whether those gaps matter here.

## Rejected options

- **Read-only until goal 3's paired run**: delays learning about the write path by two goals.
- **Build it into the goals with no spike**: commits goal scope to a path three research lanes call unproven.

## How to reverse

Record a new decision that supersedes this one if the spike's result, or research 20 and 21, shows the edit path
is not worth its cost.
