---
type: Decision
title: "One line in a private folder keeps a session private"
date: 2026-12-27
state: answered
chose: benjamin
asked: dialog
options:
  - "Private store"
  - "Where most of it ran"
recommended: "Private store"
answer: "Private store"
decides: goals/agent-threads#7
governs:
  - packages/foundation/modeling/agent-record-model/src/Placement.schema.ts
---

# One line in a private folder keeps a session private

**Question.** A session ran a few lines in a folder that I listed as private and then more in folders of mine. Whose is
it? Until now it went where most of its lines ran, so two lines in the private folder and three at home put all of it in
my own store, which is readable and which the corrections pass reads.

**Answer.** I chose the private store; the agent recommended the same.

**Rationale.** A session is stored whole. What was said in the private folder would go along with the rest. A session
held back can be let in later, and one that was let in cannot be taken back.

**What follows.** One line that ran in a folder listed private keeps the whole session private. Folders that are on no
list keep the rule of the majority: the session is mine when more of its lines ran in my folders than in those. A file
that was only opened in a private folder does not make the session private. The rule stands in one place,
`LinesRan.home` in the model of the agent record.
