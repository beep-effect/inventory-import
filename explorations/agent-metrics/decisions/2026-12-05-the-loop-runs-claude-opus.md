---
type: Decision
title: "The weekly loop's agent is Claude Opus 5.5, not Codex"
date: 2026-12-05
state: answered
chose: benjamin
asked: chat
decides: goals/agent-loop#3
supersedes:
  - "explorations/agent-metrics/decisions/2026-12-05-codex-on-the-rebuild-machine-signs-in-with-chatgpt"
options:
  - "Sign in with ChatGPT"
  - "Use the existing API key"
recommended: "Sign in with ChatGPT"
answer: "Codex out of usage. Use opus"
governs:
  - packages/tooling/tool/agent-record/src/WeeklyLoop.task.ts
superseded_by:
  - "explorations/account-pool/decisions/2026-12-14-route-automation#Claude-only model and harness choice"
---

In my words: "Codex out of usage", then "Use opus". The private session that assesses the replay cases on the
rebuild machine is Claude Code running `claude-opus-5-5` at medium effort on my Claude subscription, not Codex. No
run of the loop uses Codex or an API key. The ChatGPT sign-in for Codex on that machine may stay; the loop does not
use it.

The session keeps the limits the Codex run had, in Claude Code's terms: no session saved to disk, no MCP server,
and only the file tools (read, search, edit, write), so it has no shell and no web. The runner clears the Anthropic
API key and token variables from its environment, so it signs in only with the subscription.
