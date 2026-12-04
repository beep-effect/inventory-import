---
type: History
title: Claude Code and Codex start the private briefing host
description: Repository MCP registration and the synthetic checks that exercise both launch specifications.
---

The [Claude Code registration](../../../.mcp.json) and the [Codex registration](../../../.codex/config.toml)
both start the repository CLI's `agents mcp` command for `beep-effect/inventory-import`. These are the repository's
two tracked MCP configurations. The host uses the launching machine's enrollment and `AGENT_RECORD_READ`. Codex
forwards that variable by name. A machine with no enrollment or credential cannot read a snapshot.

The [synthetic integration test](../../../packages/tooling/tool/agent-record/test/Transfer.test.ts) loads both
registrations, substitutes its invented repository name, then starts the registered command with an isolated home
and a local Worker. Each stdio MCP session lists `get_briefing` and `witness_sql`. The two sessions exercise the
launch specifications directly with an MCP client. No model-backed harness session or live store was used.
