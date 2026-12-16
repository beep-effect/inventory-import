---
type: Decision
title: "The fourteen modeling packages from beep-effect are owned ports, not vendored copies"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Owned ports"
  - "Vendored, hash-locked"
recommended: "Owned ports"
answer: "Owned ports"
decides: goals/modeling-ports
---

# The fourteen modeling packages from beep-effect are owned ports

## Question

Benjamin asked on 2026-12-05 for fourteen of beep-effect's `packages/foundation/modeling` packages in this
repository: yaml, npm-spec, rdf, tsconfig, toml, semver, sbom, lockfiles, jsonl, jsonc, glob, github-reporting,
github-references and github-commands. Do they land as code this repository owns, like `@beep/csv` and `@beep/xlsx`,
or as hash-locked copies that `bun run beep vendor sync` keeps, like `@beep/schema` and `@beep/utils`?

Two facts weigh against vendoring. This repository's `@beep/identity` is the one-file redesign
([goals/identity](../../../goals/identity/SPEC.md)), and the fourteen import `@beep/identity/packages`,
`Registry`, `Iri`, `Term` and `PnLocal` in over 200 places, so a vendored copy would be a recorded patch in most of
its files. Upstream, each package exports `./*` and `./internal/*`, which the public-surface standard refuses.

## Answer

"Owned ports". Each package is copied once from a recorded beep-effect commit and becomes this repository's own
code: made with `bun run beep create-package`, its declarations named by its `src/internal/identity.ts` composer, its
file names carrying their role suffix, its exports exact with nothing under `internal/` exported, and held to every
law. No `vendor.json` and no re-sync. Where a file came from is recorded in the goal's history, never in a comment
(the provenance law).

- Rejected: "Vendored, hash-locked", which keeps a re-sync from beep-effect possible but turns the identity rewrite
  into a patch in most files and needs the laws to accept the upstream shape.
- Lands with: [goals/modeling-ports](../../../goals/modeling-ports/SPEC.md).
- Reverse: delete the ported packages and add them to `VendorSubset.data.ts` as whole packages.
