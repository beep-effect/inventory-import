---
type: Decision
title: "Imports the catalog's model has no record of are retired"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "Retire them now"
  - "Keep only Remove"
  - "Keep everything"
recommended: "Retire them now"
answer: "Retire them now"
decides: goals/alchemy-domain-uptake#3
governs:
  - packages/catalog/domain/src/Import/Imports.handler.ts
supersedes:
  - "decisions/2026-11-30-an-import-the-model-has-no-record-of-finishes-as-before"
  - "decisions/2026-12-04-an-import-started-before-the-model-is-loaded-again"
  - "decisions/2026-12-10-an-import-the-model-has-no-record-of-keeps-its-old-result"
  - "decisions/2026-12-15-imports-before-the-model-keep-their-history-lines"
  - "decisions/2026-12-15-a-take-back-removes-the-seeded-items-too"
---

# Imports the catalog's model has no record of are retired

**Not built yet.** On the date of this decision the app still opens these imports as it did before. Step 7 of
[the settled steps](../goals/alchemy-domain-uptake/history/2026-12-25-how-the-old-import-tables-leave.md) builds it.

**Question.** The app is moving to one record of each import, kept by the catalog's model, and the old import tables go
away. An import made before that record existed lives only in the old tables. What happens to it? The app is not
deployed, so such an import can exist only in a local development database. Nobody opened one to look, so there is no
count.

**Answer.** Retire them now. I chose; the agent recommended the same. Such an import, its result and its history are
gone from the app, and a local database that holds one is reset.

**Rationale.** This removes the most code, and no deployed data is lost. "Keep only Remove" would have kept the notice
and its button while results and history went. "Keep everything" would have kept the old tables, and the last steps
would have stopped with host-16 and tests-15 open.

**In local development.** The lightweight server, `bun run --cwd apps/inventory dev`, keeps the model's record in memory
and forgets it at each restart, while its database keeps the rows. Imports made before a restart are therefore retired
too. The root `bun run dev` keeps both across a restart. [Commands](../docs/commands.md) says how to reset each.

**What it replaces.** Five earlier answers about these imports:

- [finishing one the old way](2026-11-30-an-import-the-model-has-no-record-of-finishes-as-before.md);
- [the notice with a Remove button](2026-12-04-an-import-started-before-the-model-is-loaded-again.md), which I had promised;
- [its old Result step](2026-12-10-an-import-the-model-has-no-record-of-keeps-its-old-result.md);
- [its old history lines](2026-12-15-imports-before-the-model-keep-their-history-lines.md);
- [removing the model's copies of its items when it is taken back](2026-12-15-a-take-back-removes-the-seeded-items-too.md).

The question did not cover the decisions on copying older stored items into the model, or on how the Activity page reads
two tables. They stand until step 7 names them.

**How to reverse.** A new decision before step 7 is built. After the old tables are dropped, in step 10, their rows
cannot be brought back.
