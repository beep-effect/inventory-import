---
type: Decision
title: "An import still being written an hour after its confirm says that this is a problem on our side"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Say it is our problem"
  - "Say nothing more"
recommended: "Say it is our problem"
answer: "Say it is our problem"
decides: goals/alchemy-domain-uptake#3
governs:
  - packages/catalog/web/src/Result/ResultWriting.component.tsx
  - packages/catalog/web/src/Result/ResultWords.data.ts
  - packages/catalog/web/src/Result/ResultStep.rules.ts
  - packages/catalog/web/src/Result/ResultRead.atoms.ts
supersedes:
  - decisions/2026-12-25-an-import-unfinished-for-an-hour-says-it-cannot-be-taken-back-yet
---

# An import still being written an hour after its confirm says that this is a problem on our side

**Question.** An import can still be unfinished after an hour if our storage is away for long. What should its page say
then? The line I chose on 2026-12-25 said that the items are in and cannot be taken back yet. The counts now show only
once every item is written, so that line no longer has a place to show, and its first words would not be true.

**Answer.** Say it is our problem. After an hour the page adds a line: this takes longer than it should because of a
problem on our side, it goes on by itself and nothing is lost. I chose; the agent recommended the same.

**Rationale.** It keeps what I wanted from the first line, in words that are true now. The other option was to say
nothing more: the page would go on saying that the items are being written and give no reason for the wait.

**How to reverse.** A new decision. The line is worked out in the page from the moment of the confirm, so nothing stored
changes.
