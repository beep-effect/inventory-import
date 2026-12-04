---
type: Decision
title: "unions:check counts a switch only where a schema declares one of its case words"
date: 2026-12-02
state: superseded
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-03-no-switch-statements-in-owned-code"
---

`unions:check` (schema-and-unions step 3) reads three forms. For a discriminator compared by hand
(`x.kind === "a"`), it counts the place only where some schema the law reads declares the word, so the parser's own
node types (`node.type === "Identifier"`), which no schema declares, pass. Its `switch` form counted every switch
except one on `_tag`, whatever its case words. Once the census was empty, six switches over oxc's `node.type` were
still on the CLI's `unions` ledger:

- `atomBuildsCode.ts`, two of them
- `atomNamesCode.ts`
- `collectionsCode.ts`
- `uiHoldsCode.ts`
- `wordsCode.ts`

Those six kept the ledger from being deleted. The C03 decision
([2026-12-01](2026-12-01-the-clis-laws-read-parser-nodes-through-oxcs-types.md)) says the laws read the parser's nodes
through oxc's own types, and that no schema declares the node words.

Should the law change, should the six be rewritten as `if` chains of comparisons the law already passes, or should
the node words be declared in a `LiteralKit`? Declaring them would make the CLI's ~891 node comparisons count, as C03
found.

**Answer:** Change the law. Benjamin delegated this decision to the orchestrator (night of 2026-12-02). The orchestrator
chose it, and the agent recommended the same.

**The rule now:** A `switch` whose every case but `default` tests a word is counted only where a schema the law reads
declares one of those words, the same rule a hand comparison already follows. A switch with any other case (a
number, a name) is counted whatever its words. A switch that mixes a declared word with undeclared ones is still
counted.

**The conditions it met:**

1. The law was run over the whole repository before and after the change. The only places that dropped out were the
   six switches above, each of whose case words no schema declares. No other place changed.
2. `test/Unions.test.ts` covers each side:
   - a switch over oxc's node words is not counted;
   - a switch over a `LiteralKit`'s words is;
   - a switch that mixes a declared word with a node word is;
   - a switch with a number case is.
3. This file, citing C03.

The code is `caseWords` in `packages/tooling/tool/cli/src/commands/Laws/internal/unionsCode.ts`, and `placesIn` in
`Unions.check.ts`.
