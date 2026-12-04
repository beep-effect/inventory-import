---
type: Decision
title: "The op-human tool is deleted everywhere, not only its mentions"
date: 2026-12-04
state: answered
chose: benjamin
asked: chat
options:
  - "Delete it everywhere"
  - "Keep the binary, unnamed"
  - "Rename it for you only"
recommended: "Delete it everywhere"
answer: "Delete it everywhere"
---

# The op-human tool is deleted everywhere, not only its mentions

## Question

Benjamin asked for every reference to `op-human` to leave agent memories and his projects. What happens to the tool
itself and to the `op` shim's line "human-only command; use op-human instead"?

## Answer

Benjamin chose; the agent recommended the same. The binary, its install and uninstall lines, the doctor's mention and
the shim's message all go; the shim says the command is not available to agents. He reaches the desktop CLI with
`/usr/bin/op`.

## Rationale

Nothing is left for an agent to find or be pointed at. Rejected: keeping the binary unnamed, and renaming it.

## How to reverse

Restore the seven-line wrapper from the workstation repository's history.
