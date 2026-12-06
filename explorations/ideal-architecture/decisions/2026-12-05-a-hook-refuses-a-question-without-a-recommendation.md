---
type: Decision
title: "A Claude Code hook refuses a question to Benjamin without its recommended option first"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Claude hook refuses the ask"
  - "Claude hook warns only"
  - "Skill and CLAUDE.md text only"
recommended: "Claude hook refuses the ask"
answer: "Claude hook refuses the ask"
governs:
  - packages/tooling/tool/cli/src/commands/Hook/AskHook.rules.ts
---

How is the rule that every question to Benjamin marks one recommended option, first, enforced in this repository?

I chose a Claude Code hook that refuses the question before I see it. `bun run beep hook ask` runs before every `AskUserQuestion` and refuses any question whose first option is not the only one whose label ends "(Recommended)"; the agent reads why and asks again. The `grilling`, `grill-me` and `grill-with-docs` skills and `CLAUDE.md` already said it in prose, and an agent broke it anyway in the session that asked this.

A warning would still put an unmarked question in front of me. Text alone is what failed. Codex, Cursor and the other harnesses keep the rule in their skills and instructions; whether their hooks can read their ask tool is not verified.

To change this rule, record a superseding decision.
