---
type: Decision
title: "every numbered rule of a standard ends with its check, or with who judges it"
date: 2026-12-03
state: answered
governs:
  - packages/tooling/tool/cli/src/commands/Docs/RuleChecks.check.ts
---

Raised by [goals/reference-grade](../../../goals/reference-grade/SPEC.md), step 10 (every rule names its check). He
was asked by dialog, with the recommended option first, and chose it; the agent recommended the same.

76 rules carry an id (`## XX-N.`) across 9 standards, and their checks are written five ways: "Check:" paragraphs,
"Checked by" in prose, "**Check.**" manual steps, one "## The check" section per standard, and 16 TB rules that say
"not built yet". 28 standards have no ids.

- Question: how does each rule name its check, or say a person judges it?
- Answer: "One closing line per numbered rule (Recommended)". Every `## XX-N.` rule ends with one line,
  `Check: \`<command>\`` or `Judged: <who, or which review page>`, and `bun run docs:check` refuses a rule with
  neither. The 76 rules are reworded only: no rule's meaning changes. TB's 16 rules become `Judged: …` until a check
  exists. Standards without ids wait until they get ids.
- Rationale: one form, parsed from the rule itself, so a rule and its check cannot part. Rejected: "also give the 28
  standards without ids their ids now" (touches every standard) and "a table of rules and checks per standard" (a
  second place to keep in step).
- Lands with: [goals/reference-grade](../../../goals/reference-grade/PLAN.md), step 10.
- Reverse: let docs:check list the rules with neither line and refuse nothing.
