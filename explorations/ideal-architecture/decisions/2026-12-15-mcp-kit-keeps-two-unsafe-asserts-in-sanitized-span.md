---
type: Decision
title: "mcp-kit keeps two unsafe asserts in SanitizedSpan"
date: 2026-12-15
state: answered
decides: goals/knowledge-substrate-ports#5
chose: benjamin
asked: dialog
options:
  - "Approve both"
  - "Try a rework first"
  - "Leave mcp-kit out"
recommended: "Approve both"
answer: "Approve both"
---

# mcp-kit keeps two unsafe asserts in SanitizedSpan

I chose; the agent recommended the same.

## Question

Wave B, mcp-kit: `src/SanitizedSpan.ts` needs two type casts. Effect's `Tool.Any` erases the types they restore.
Upstream wrote them as plain `as` casts; here they are `unsafeAssert` calls, and the unsafe-asserts ledger needs a
decision for each. Approve them, rework the toolkit handler path without them, or leave mcp-kit out of Wave B?

## Answer

Approve both. mcp-kit's `ledgers/unsafe-asserts.json` cites this decision for each:

- the failure encoder of a tool, typed with the toolkit's handler services (`Tool.Any` types its encoding services
  as unknown; a registered toolkit's handler services provide them);
- the context captured when the layer is built, typed as holding the toolkit's handler services (its type there is
  `Context<never>`).

The two approvals, as the type-assertion ban's lists record them for
packages/foundation/capability/mcp-kit/src/SanitizedSpan.ts:

- Tool.Any types a failure schema's encoding services as unknown; a registered toolkit's handler services
  provide them.
- The context captured at layer build holds the toolkit's handler services; its type there is Context<never>.

## Rationale

Both restore types that `Tool.Any` erases, and both only touch MCP tool calls. A rework would re-type Effect's
toolkit handler path for no change in behaviour.

## How to reverse

Record a new decision, re-type the toolkit handler path so neither cast is needed, and remove both ledger entries.
