---
type: Decision
title: "The root names go in one cut, and the Bash hook says the command to run instead"
date: 2026-12-03
state: answered
---

About 105 root names go under [the short list](2026-12-03-the-roots-scripts-are-a-short-named-list.md), and other
sessions type them from habit (`bun run docs:check`, `bun run typecheck`). Asked by dialog on 2026-12-03, with whether
a goal is opened for the work. I chose; the agent recommended the same in both.

- Question: how does the cut-over go?
- Answer: "One cut, hook redirects (Recommended)". The documents, failure sentences, workflows and agents move to the
  new paths first; the names are removed in one last step. The Bash hook answers a removed name with the command to
  run instead ("`docs:check` is now `bun run beep docs check`").
- Rejected: one cut with bun's own "script not found" and no redirect; removal in waves over several pull requests
  (the root list in a half-state for days).
- Question: is a goal opened now?
- Answer: "Open the goal (Recommended)": [root-scripts](../../../goals/root-scripts/SPEC.md), its SPEC and PLAN
  written from these decisions. Nothing is built until I say start.
- Reverse: the redirect table is dropped from the hook.
