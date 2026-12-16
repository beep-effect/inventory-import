---
type: Decision
title: "Pull requests in other repositories open through the GitHub MCP tool"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/onepassword-write-route#5
options:
  - "Use the GitHub MCP tool"
  - "You open them"
  - "Fix the hook first"
recommended: "Use the GitHub MCP tool"
answer: "Use the GitHub MCP tool"
---

# Pull requests in other repositories open through the GitHub MCP tool

## Question

kriegcloud/VidBee `fix/onepassword-write-route` and kriegcloud/dankserver `fix/secops-identity` were pushed and needed
pull requests. inventory-import's Bash hook refuses `gh pr create` in every repository, and `bun run beep pr open`
opens pull requests only in inventory-import. How are they opened?

## Answer

I chose the GitHub MCP tool; the agent recommended the same. The agent opens them with the GitHub MCP server's
create-pull-request tool, which the Bash hook does not cover. Each body says what changed and what was checked.
Merging still waits for green checks. They became VidBee #24 and dankserver #34.

## How to reverse

Benjamin opens such pull requests himself, or the hook is narrowed to refuse `gh pr create` only inside
inventory-import.
