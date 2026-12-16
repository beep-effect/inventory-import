---
type: Decision
title: "The shadcn CLI, its registries, skill and MCP server are retired"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Retire all of it"
  - "Keep components.json"
recommended: "Retire all of it"
answer: "Retire all of it"
---

# The shadcn CLI, its registries, skill and MCP server are retired

## Question

Five `components.json` files point the shadcn CLI at registries (shadcn, `@diceui`, `@tablecn`) that emit Radix code; there are also the `.agents/skills/shadcn` skill, the shadcn MCP server and the `create-package` template's `components.json`. Once Radix is gone, what happens to them?

## Answer

Retire all of it.

## Rationale

I chose; the agent recommended the same. They are deleted, and the docs and agents (`docs/ui.md`, `docs/kit.md`, the frontend agent, `CLAUDE.md`) point at the ui-sdk skill and docs that ship in the installed packages (`node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md`, `node_modules/@ui-sdk/react/docs/llms.txt`), so `shadcn add` cannot bring Radix back. Keeping the CLI behind a law that refuses the removed packages was rejected.

## How to reverse it

A new answered decision in this folder that supersedes this one, before the migration's pull request merges; after it,
a follow-up pull request.
