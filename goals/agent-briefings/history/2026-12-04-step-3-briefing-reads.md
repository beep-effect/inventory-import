---
type: History
title: Read receipts from session tool calls
description: Report the package and skill briefings a session read, and the coverage of a UTC day.
---

After `bun run beep agents rebuild --data <directory>`, run
`bun run beep agents briefing-reads <session> --data <directory>` to see the confirmed subjects for one session.
Use `bun run beep agents briefing-reads --day YYYY-MM-DD --data <directory>` to count sessions started that UTC day
whose tool calls were readable and whose call coverage was incomplete or unavailable.

The parser uses Claude Code's matching tool-use and result identifiers. The Codex parser checks completed MCP
items and the paired function calls and outputs in older rollout records. It stores only confirmed subjects and
a coverage flag in the private Witness session row. Missing or partial evidence, older Witness partitions,
and unsupported T3 Code or Grok Build tool record formats remain visible as unavailable coverage.

Synthetic fixtures exercised successful and failed calls, absent results, both Codex rollout representations,
and the public CLI's per-session and mixed-coverage daily output. This check used invented session content only.
