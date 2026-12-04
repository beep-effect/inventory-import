---
type: Decision
title: Launch the local Witness MCP host from the CLI
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Launch local host
  - Review layout first
recommended: Launch local host
answer: Launch local host
decides: goals/agent-briefings#1
---

I chose “Launch local host.” The agent recommended the same. The CLI starts the MCP host as a local process. The
host reads repository-scoped Witness snapshots from R2 with a read-only machine credential. The CLI and host
stay in their existing package families and communicate across the process boundary.
