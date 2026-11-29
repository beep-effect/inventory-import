---
type: Plan
title: Import organization, plan
description: The order of the import-organization work, from the standard and its checks to the formatter's reformat, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) has the rules, the objective and the acceptance. A step's status is `todo`, `doing` or `done`.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | This packet, the standard `docs/standards/imports.md` (draft) and the three rounds in the decision log | agent | done |
| 1 | Decisions, rounds one to three (2026-11-29) | Benjamin | done |
| 2 | Pull request 1, the checks: an import law (IM-4, IM-5, IM-7, IM-8) with a ledger and tests and a `--write`; `laws boundaries` refuses a relative path out of a package (IM-6); `laws module-headers` requires the blank line (IM-2, ledger); the `sort-imports` `.oxlintrc` (IM-3) | agent | todo |
| 3 | Pull request 1, the rewrites: tests by name, own-name imports, React whole, the app's `@/`, `@inventory/review`'s fixtures export and the gallery's imports; each ledger emptied and deleted | agent | todo |
| 4 | Pull request 2, once #130 and #139 are merged: the blank line after every header, `sortImports` in `.oxfmtrc.json` (`vendor/**` ignored), `bun run format`, the names sorted with `--fix` | agent | todo |
| 5 | Close: `bun run check:full`, `/gallery/review` and the messy sample seen on screen, the standard's status `accepted`, the closing note | agent | todo |
| — | Merging each pull request | Benjamin | — |

Step 2 comes before step 3 so that no count can rise while the rewrites run. Step 4 comes last so that the rewrites'
import lines are sorted once, and a branch it conflicts with is repaired by `bun run format` alone.

## Current blocker

None for steps 2 and 3. Step 4 waits on #130 and #139.

## The trial configuration

The `sortImports` block the trial ran (step 4 starts from it):

```jsonc
"sortImports": {
  "ignoreCase": false,
  "newlinesBetween": true,
  "internalPattern": ["@/"],
  "customGroups": [
    { "groupName": "type-effect", "selector": "type", "elementNamePattern": ["effect", "effect/**", "@effect/**"] },
    { "groupName": "effect", "elementNamePattern": ["effect", "effect/**", "@effect/**"] },
    { "groupName": "type-beep", "selector": "type", "elementNamePattern": ["@beep/**"] },
    { "groupName": "beep", "elementNamePattern": ["@beep/**"] },
    { "groupName": "type-workspace", "selector": "type", "elementNamePattern": ["@inventory/**"] },
    { "groupName": "workspace", "elementNamePattern": ["@inventory/**"] },
    { "groupName": "platform", "elementNamePattern": ["cloudflare:*", "bun:*"] }
  ],
  "groups": [
    ["type-builtin", "value-builtin", "platform"],
    ["type-effect", "effect"],
    ["type-external", "value-external"],
    ["type-beep", "beep"],
    ["type-workspace", "workspace"],
    ["type-internal", "value-internal"],
    ["type-parent", "value-parent", "type-sibling", "value-sibling", "type-index", "value-index"],
    "unknown",
    ["side_effect_style", "side_effect"]
  ]
}
```

## Choices made along the way

None yet.
