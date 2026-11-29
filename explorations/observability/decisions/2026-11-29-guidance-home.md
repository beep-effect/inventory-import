---
type: Decision
title: "Rules go in docs/standards, how-to in a reference this repository owns under the skill"
date: 2026-11-29
state: answered
reversal: "Fold the reference into SKILL.md, or move it into a skill of its own."
---

Question: where the new observability and error-handling guidance lives, given that
`.claude/skills/effect-first-development/SKILL.md` is a copy of beep-effect's as it stands and copied skills are
adapted here by adding to them.

Answer: the rules, each with its check, go in `docs/standards` (the draft `config-and-logs.md` is promoted and
`errors.md` extended). The how-to and the measured Workers facts go in a reference this repository owns,
`references/observability-here.md` under the skill, linked from an "In this repository" section. The copied text of
`SKILL.md` is not rewritten. "I chose; the agent recommended the same."

Rationale: a rule belongs where its check is named, and the skill is read on every Effect task, so its reference is
where an agent meets the how-to. Rejected: a separate skill (it loads only on its trigger words), rewriting the copy
(it drifts from beep-effect), and upstream first (this repository would wait, and the Workers facts do not belong
there).

Follows from it: where the copied skill and the code disagree today (rule 8 on `S.Defect`, rule 26 on `runMain`,
rule 36 on `Effect.die`), the "In this repository" section says which holds here.
