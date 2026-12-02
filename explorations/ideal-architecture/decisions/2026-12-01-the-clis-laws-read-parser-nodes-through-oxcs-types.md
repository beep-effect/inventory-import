---
type: Decision
title: "The CLI's laws read the parser's nodes through oxc's own types, not an OxcNode schema"
date: 2026-12-01
state: answered
---

Schema-and-unions step 7, the CLI's lane, cluster C03: the laws read oxc's parser nodes by hand
(`node.type === "Identifier"`, a typeof wall over a node's `value`). The census proposed an `OxcNode` schema union
keyed by `type`. `unions:check` counts a hand comparison as a place wherever some schema declares its word, so a
schema declaring the parser's node words would make the CLI's ~891 `node.type === "…"` comparisons places at once.
Asked by dialog on 2026-12-01. Benjamin delegated this decision to the orchestrator (night of 2026-12-01); the
orchestrator chose the agent's recommendation.

The laws read nodes through oxc's own discriminated types (`@oxc-project/types`, a union on `type`), which are the
parser's truth, and no schema declares the node words. One shared reader decodes a node's text `value` through a
schema (`stringValueOf` in `packages/tooling/tool/cli/src/commands/Laws/internal/tryCode.ts`), so no law writes its
own typeof wall for it. The census lines of C03 that read the parser are kept with this reason; the two that copied
the value reader moved onto `stringValueOf`.

The other choices were an `OxcNode` schema with an exception in `unions:check` for the parser's words (a new
exception in the law is Benjamin's decision), and an `OxcNode` schema with every node comparison moved onto it, far
beyond the lane's 430 places.
