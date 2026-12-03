---
type: Decision
title: "traits.ts is a support entry for fallow"
date: 2026-12-03
state: answered
reversal: "Remove traits.ts from supportEntry in .fallowrc.jsonc; fallow reports it as an unused file again."
---

Question: fallow reports the new root `traits.ts` as an unused file, an error that fails a pull request's Fallow audit. Nothing imports the file: the Traits server started from `.mcp.json` and `.codex/config.toml` loads it. The goal's SPEC leaves the allow-list to Benjamin.

Answer: add `traits.ts` to `supportEntry` in `.fallowrc.jsonc`, beside `alchemy.run.ts`, with a comment that says who loads it. "I chose; the agent recommended the same."

Rationale: the same treatment the root stack file has, for the same reason. Rejected: not adding it, which stops the goal with the Fallow job red. Fallow reports none of the three new root dev dependencies, so nothing else is allowed.
