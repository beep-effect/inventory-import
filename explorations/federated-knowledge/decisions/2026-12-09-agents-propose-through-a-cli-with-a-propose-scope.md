---
type: Decision
title: "Agents propose through a CLI with a propose scope"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "CLI with propose scope"
  - "Separate write MCP server"
  - "Both CLI and MCP"
recommended: "CLI with propose scope"
answer: "CLI with propose scope"
---

# Agents propose through a CLI with a propose scope

I chose; the agent recommended the same.

## Question

Through which surface do agent sessions submit a proposal? A Claude session finds that `goals/x#3` waits on #1509 and wants to propose "Blocked". Every machine credential is read-only today.

## Answer

A CLI command, allowed by a new propose scope in `packages/access`. The MCP server stays read-only. MCP can follow later.

## Rationale

It is the smallest new surface and every harness I run has a shell. With each decision signed by my passkey, the submit surface is convenience and not safety. A write MCP server, alone or beside the CLI, answers alchemy-domain's open decisions 50 and 51 against their recommendation and adds surface to secure in goal 2 ([report 07](../research/07-the-lanes-merged-and-checked.md), sections 4.7 and 4.8).

## How to reverse

A new decision that adds a propose tool on an MCP server; the submit capability and its scope stay as they are.
