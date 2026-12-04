---
type: Decision
title: "Production's count: an agent exports, Benjamin approves"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - Agent exports, I approve
  - I run it myself
  - Staging first, then decide
recommended: Agent exports, I approve
answer: Agent exports, I approve
decides: goals/drizzle#11
---

I chose; the agent recommended the same.

A delegate exports production's D1 with wrangler's read-only `d1 export`, once I approve that one export. It loads
the export into a local SQLite file, runs `bun run beep app db violations` on it, records only counts and rowids,
and deletes the export. Each rule with rows against it comes back to me as one question.
