---
type: Decision
title: "An agent checks its changed files before a commit, and a finding is advisory"
date: 2026-12-03
state: answered
reversal: "Add a command of ours that checks a pull request's changed files in CI."
---

Question: when an agent runs `check_traits` and what a finding obliges, given that Traits has no command, a check of 24 files took under two seconds and about a cent, and about 1 finding in 16 was wrong or arguable.

Answer: an agent checks the TypeScript files it changed before it commits, reads each finding against the code, fixes those it confirms in its own files, and says in its hand-back what it found and what it left. A finding never fails `bun run check` or CI, and a rejected finding needs no ignore comment. Nothing of ours is built. "I chose; the agent recommended the same."

Rationale: the judgement stays with a reader, and no model's answer is in the gate. Rejected: a `beep traits check` in CI (net-new code against exports the package may change, and the key in CI), and checking only when asked or at a goal's close.
