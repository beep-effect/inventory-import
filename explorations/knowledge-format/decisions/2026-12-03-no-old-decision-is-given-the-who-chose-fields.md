---
type: Decision
title: "No old decision is given the who-chose fields"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Backfill nothing"
  - "Backfill the exact sentence"
recommended: "Backfill nothing"
answer: "Backfill nothing"
reversal: "Add the fields by a command to the decisions whose body holds the exact sentence and quotes its options, and let the freeze admit those five keys once."
---

Question: step 2 of [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md) makes a new decision say who chose in five fields (`chose`, `asked`, `options`, `recommended`, `answer`). When it was built, 666 decision files existed. Each is counted once, its line breaks read as spaces: 362 held the exact sentence "I chose; the agent recommended the same", 6 held "I chose each; the agent recommended the same each time", 34 held "the agent recommended the same" in another wording, 2 held "I chose against the recommendation", 12 held "the orchestrator chose the recommendation", and 250 held none of them. The dialog showed him a first count that read line by line and so missed a sentence broken across two lines (308 with the exact sentence, 1 against, 237 with none, of 664); the answer does not turn on the difference. Do the old files get the fields?

Answer: no. Nothing is backfilled. A decision written before the fields stays as it is and reads `unknown` in `bun run beep decisions list --against`; only a decision `main` does not hold yet carries them. He was asked by dialog, with this option first. "I chose; the agent recommended the same."

Rationale: it is what [the decision that made them fields](2026-12-03-who-chose-is-fields-on-a-new-decision.md) already says, and the count does not change it. The sentence says who agreed with whom; it does not say which labels were offered, so the options of an old decision would be read out of prose and could be wrong. No frozen file changes. Rejected: a command that adds the fields to the files with the exact sentence, which leaves about 300 unknown anyway, needs the freeze opened for five keys, and writes options nobody recorded.
