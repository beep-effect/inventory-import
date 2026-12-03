---
type: Decision
title: "A decision superseded whole reads `state: superseded`; one superseded in part stays `answered`"
date: 2026-12-03
state: answered
reversal: "Leave `state` alone when a decision is marked, and let `superseded_by:` alone say it is dead."
---

Question: when a new decision supersedes an old one, the command writes `superseded_by:` into the old file. What does the old file's `state:` read afterwards? Three of the four supersessions on `main` replaced only a part of a decision ([report 06](../research/06-the-adhd-run.md), idea 2). [A decision is frozen once answered](2026-12-03-a-decision-is-frozen-once-answered.md) left this open.

Answer: the command sets `state: superseded` only when the new file's `supersedes:` names the whole decision. When it names a part, `state` stays `answered`, and `superseded_by:` names the new file and the part. The check holds both equal to what the new file says. "I chose; the agent recommended the same."

Rationale: `rg '^state: answered'` then lists only decisions still in force somewhere, and a reader who opens a dead file sees that it is dead on the line they already read. The command writes both values and the check compares them, so neither is a second end written by hand. Rejected: `state` never changing (a search for answered decisions also returns dead ones); always `superseded` (wrong for the three partial cases, whose other parts still bind).

Comes with it: the mark is two values in the whole case, `superseded_by:` and `state:`, and the freeze lets the command's edit through for both.
