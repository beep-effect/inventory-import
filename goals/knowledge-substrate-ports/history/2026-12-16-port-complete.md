---
type: History
title: The port complete
description: How the goal closed, what its acceptance audit found and the two exceptions Benjamin chose.
---

Every wave is in `main`, each through the pull requests its history note lists, the last being F's eight connectors
in [PR #2032](https://github.com/beep-effect/inventory-import/pull/2032) and box with this closeout in
[PR #2055](https://github.com/beep-effect/inventory-import/pull/2055). The goal's first pull request, #1509, merged
on 2026-12-10, before the waves, so the closeout of the spec and plan travels with box.

## Acceptance audit

- **Tests.** Each Wave F package was counted against its upstream test cases. Tesseract, poppler, pdf-tools, m365,
  m365-mcp, hubspot and phoenix had a counterpart for every case. Box (25 of 62) and ffmpeg (28 of 53) did not, and
  their missing cases were ported in #2055 before the boxes were ticked.
- **Names.** No `@beep/identity` or `@beep/data` import is left outside vendor and tooling files, and neither
  `@beep/colors` nor `@beep/runtime-env` exists as a package.
- **Exports.** No driver or capability package exports `./*`, `./internal/*` or an `index` key.
- **Boundaries.** No web or contract package imports one of the goal's drivers.

## Exceptions

No law gained an exception, an ignore comment or a ledger entry. Two rules changed, each by Benjamin's dialog choice:
m365's MSAL token-cache plugin is listed as a Promise entry point, and a driver may hold its own commands.
