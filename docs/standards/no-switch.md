---
type: Standard
title: No switch statement
description: Use the owning union's match API or effect/Match for dispatch. A switch statement fails the repository check and gets an advisory hint from the idioms hook.
tags: [effect, engineering]
status: draft
reach: offered to beep-effect
---

Use the matcher that owns the cases. An exhaustive match makes a new variant a compile error at each consumer
that needs to handle it. A fallback makes the treatment of unmatched values explicit.

| Dispatch | Match API |
| --- | --- |
| A schema union built by `S.TaggedUnion` or `S.toTaggedUnion` | `.match` for every variant, `.matchOrElse` for a deliberate shared fallback |
| An in-memory `Data.TaggedEnum` | The `$match` from `Data.taggedEnum`. Use `$matchOrElse` when the union exposes it. The installed Effect factory exposes `$match` only. |
| A domain declared by `LiteralKit` | Its `.match` or `.matchOrElse` |
| External values without a matcher, or branches that depend on other predicates | `effect/Match` with an exhaustive match for a closed input or an explicit `Match.orElse` for an open input |

The [matcher trait](../../.agents/traits/match-with-the-owning-union.md) reviews whether a tagged union's
dispatch uses its own matcher when the type provides one.

## The check

`bun run beep laws switch` runs in `bun run check` and CI as `switch:check`. It reads the syntax tree of each
JavaScript and TypeScript file git would commit, including tooling and tests. It parses JSDoc examples
separately and scans fragments that cannot be parsed as modules. Statements fail at their file and line. A name, property, string or ordinary comment containing the word passes. The
law skips `.agents/` and `scratchpad/`. It also checks the [vendored UI](../../explorations/ideal-architecture/decisions/2026-12-03-the-switch-law-reads-vendored-ui.md). It has no ledger or suppression.

`bun run beep hook idioms` also gives a match hint on an edit that contains a switch. The
[scope](../../explorations/ideal-architecture/decisions/2026-12-03-no-switch-statements-in-owned-code.md) and
[hook behavior](../../explorations/ideal-architecture/decisions/2026-12-03-the-switch-hook-advises-and-the-law-refuses.md)
were agreed by dialog.
