---
type: Decision
title: "Simplified Technical English is checked by a laws command"
date: 2026-12-01
state: answered
---

Benjamin asked on 2026-12-01 for requirements on the use of ASD-STE100 Simplified Technical English (STE) in the
repository's documentation, and which hooks, plugins or skills can check it. The agent read the READMEs of ten tools
and ran none. Asked by dialog on 2026-12-01. He chose the option the agent recommended.

- Question: how does the repository check that its documents follow STE?
- Answer: "A laws command (Recommended)". A new `bun run beep laws prose` in the repository's own CLI, part of
  `bun run check`, with a write hook as the other laws have. It calls the engine of
  [agent-simple-english](https://github.com/jyooi/agent-simple-english) (TypeScript, Effect 4.0.1, MIT) if a trial
  shows that the engine fits. If it does not, the command holds its own rules.
- Rationale: one check for Claude, Codex and CI. It follows commands-only. Rejected: the plugin alone (no check in CI
  or for Codex), a Go binary in CI (`stazelabs/ste`: a second toolchain and an exception to commands-only), a skill
  alone (nothing is checked).
- Not verified: no tool was run. The trial of the engine against Effect 4.1.7 and the kit is the first step of the
  goal that builds the command.
- Reverse: remove the command from `bun run check`. The documents stay as they are.
