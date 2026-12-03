---
type: Decision
title: "Claude Code and Codex both get Traits, sub-agents included"
date: 2026-12-03
state: answered
reversal: "Remove the server and the skill link from one agent's configuration."
---

Question: which agents get the Traits server and skill, when skills are linked into `.claude/skills` and `.codex/skills` and servers are listed in `.mcp.json` and `.codex/config.toml`, and the trial ran only through a test client.

Answer: both, as every other skill here. The sub-agents that write code here (`backend`, `frontend` and `domain` in `.claude/agents/`) check the files they changed and name findings in their hand-back. The question named `effect-code-writer`, which is not an agent file of this repository; `domain` is. The goal proves a check in each of the two agents before it closes. "I chose; the agent recommended the same."

Rationale: Codex lanes do much of the volume here and would otherwise write code no trait looks at. Rejected: Claude Code only at first.
