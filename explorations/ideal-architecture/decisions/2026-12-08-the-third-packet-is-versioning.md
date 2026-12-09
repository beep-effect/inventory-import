---
type: Decision
title: "The third packet is versioning"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Versioning of CLIs, MCP servers, schemas, APIs"
  - "Design-taste tools"
  - "Effect and Alchemy knowledge base"
  - "Packet, docs and decision tooling"
recommended: "Versioning of CLIs, MCP servers, schemas, APIs"
answer: "Versioning of CLIs, MCP servers, schemas, APIs"
---

# The third packet is versioning

I chose; the agent recommended the same.

## Question

Two packets are open, which is the
[limit](2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md). Four lines of my list each need a packet of
their own. Which opens third, when one of the two graduates?

## Answer

The versioning of the CLIs, the MCP servers, the schemas and the APIs: what a version is, what a breaking change
is, and the check that refuses one. The other three wait behind it, in no order yet: the design-taste tools, an
Effect and Alchemy knowledge base, and more tooling for packets, docs and the decision ledgers.

## Rationale

A core that others build on needs contracts that cannot drift, and the read-only MCP server and a builder's apps
will depend on them. The design-taste tools are most useful once it is known which screens are built.

## How to reverse

A new decision that names another packet as third.
