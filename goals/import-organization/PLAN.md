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
| 1 | Decisions, rounds one to six (2026-11-29) | Benjamin | done |
| 2 | Pull request 1, the checks, no ledger (round four): `laws effect-imports` becomes `laws imports` and adds IM-4, IM-5, IM-7 and IM-8 with tests and a `--write`; `laws boundaries` refuses a relative path out of a package (IM-6); the `sort-imports` `.oxlintrc` (IM-3). IM-2's rule in `laws module-headers` waits for step 4, where the tree is made to meet it | agent | todo |
| 3 | Pull request 1, the rewrites, once #130 is on `main` (round six), in the same commits as their checks: tests by name, own-name imports, React and react-dom whole, the app's `@/`, `@inventory/review`'s `"./fixtures/*"` export and the gallery's imports | agent | todo |
| 4 | Pull request 2, once #130 and #139 are merged: the 55 `//` lead comments made JSDoc headers, the blank line after every header and IM-2's rule in `laws module-headers`, oxfmt pinned exactly in the catalog, `sortImports` in `.oxfmtrc.json` (`vendor/**` ignored), `bun run format`, the names sorted with `--fix`, oxfmt in the Edit/Write hook | agent | todo |
| 5 | Close: `bun run check:full`, `/gallery/review` and the messy sample seen on screen, the standard's status `accepted`, the closing note | agent | todo |

Not steps, and Benjamin's throughout: merging each pull request.

Step 2 comes before step 3 so that no count can rise while the rewrites run. Step 4 comes last so that the rewrites'
import lines are sorted once, and a branch it conflicts with is repaired by `bun run format` alone.

## Current blocker

None for steps 2 and 3 (#130 merged 2026-11-29), nor for step 4 (#139 merged 2026-11-29).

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
