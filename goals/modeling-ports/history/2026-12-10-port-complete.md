---
type: History
title: "modeling-ports: all twenty packages landed on main"
description: Closing record of the modeling-ports goal listing every merged pull request, merge commit SHA, and package delivered from beep-effect aeeca4c8146 into packages/foundation/modeling.
---

# Port complete

All twenty packages specified in [SPEC](../SPEC.md) (fourteen whole modeling packages, five reached supporting packages,
and `@beep/iri`) have been ported from `beep-effect` at `aeeca4c8146837c5145ba403505a5d5f7b066cbd`, passed every law,
documentation check, Fallow audit, and upstream test suite in hosted CI, and merged into `main` through the gate.

Following [the per-package landing decision](../../../explorations/ideal-architecture/decisions/2026-12-10-modeling-ports-lands-each-package-when-it-is-green.md)
(#1632), Steps 6 and 7 landed per package as each went green rather than waiting on a single monolithic branch.

## Merged pull requests

| PR | Merge commit | Scope |
| --- | --- | --- |
| #1373 | `9ef80323a8` | Goal packet (`SPEC.md`, `PLAN.md`, and initial decisions) |
| #1516 / #1594 | `243c19a9dc` | Census, vendored kit additions, package shells, and first 10 packages: `@beep/semver`, `@beep/github-commands`, `@beep/github-references`, `@beep/iri`, `@beep/jsonc`, `@beep/jsonl`, `@beep/toml`, `@beep/glob`, `@beep/yaml`, `@beep/spdx` |
| #1613 | `072d1e8850` | Bound `@beep/glob` `ast.property.test.ts` candidate length and index legacy fragment lookup to eliminate CI timeouts |
| #1632 | `778ae54691` | Decision to land each remaining package when green |
| #1607 | `1b89ae25da` | `@beep/text` and `@beep/rdf` (unblocking `goals/knowledge-substrate-ports`) |
| #1627 | `77b448d488` | `@beep/managed-section` |
| #1634 | `47dfed05d4` | `@beep/tsconfig` |
| #1642 | `750f86f9c6` | `@beep/markdown` |
| #1636 | `152e54eca9` | `@beep/yaml` newline-key counterexample fix (`BlockMapStart` termination in block sequences) |
| #1637 | `3f75795d74` | `@beep/npm-spec` |
| #1676 | `3ebee56abf` | `@beep/github-reporting` |
| #1689 | `b7d853eac0` | `@beep/package-json` and delegated decision for clear published `email` metadata fields |
| #1690 | `4eae610f6c` | `@beep/lockfiles` |
| #1694 | `1c52982599` | `@beep/sbom` |

## Closing verification

- All twenty package directories exist under `packages/foundation/modeling/` with exact exports, package-local
  `src/internal/identity.ts` composers, and zero `@beep/identity/(packages|Registry|Iri|Term|PnLocal)` or `@beep/data`
  imports in source or test code.
- Public manifest and SBOM contact `email` metadata exceptions (`Person.schema.ts`, `SbomDocument.ts`) are recorded in
  [the delegated decision](../decisions/2026-12-10-public-manifest-and-sbom-contact-emails-stay-clear.md) and scoped by
  file and count in `ShapeRules.check.ts`.
- Every PR landed through `bun run beep pr merge <n> --wait --head <sha>` with hosted CI green and no `tsconfig`
  overrides or silent ledger additions.
