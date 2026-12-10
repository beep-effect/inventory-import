---
type: Plan
title: "modeling-ports, plan"
description: The steps of the modeling-ports goal, their status, the current blocker and the choices made along the way.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`.

Two pull requests, as Benjamin asked: step 1 is the first (branch `modeling-ports/packet`); steps 2 to 8 are the
second (branch `modeling-ports/port`), each step one or more commits on it, and the branch never broken between
commits. Upstream is beep-effect at `aeeca4c8146`.

| # | Step | Status |
| --- | --- | --- |
| 1 | The packet: SPEC, PLAN and the four decisions; its pull request merged | done |
| 2 | Census: every source and test file of the nineteen with its ported path and role suffix, the kit modules to vendor, the test-helper rewrites, as `history/<date>-census.md` | done |
| 3 | The kit: the new `@beep/schema`, `@beep/utils` and `@beep/types` entries in `VendorSubset.data.ts`, `bun run beep vendor sync` with identity patches, `vendor check` green | done |
| 4 | The shells: `bun run beep create-package <name> --family foundation --kind modeling` for the nineteen | done |
| 5 | Leaves: semver, github-commands, github-references, jsonc, jsonl, toml, yaml, glob, with their tests | done |
| 5a | Use the class names of the three internal glob and toml errors ([decision](../../explorations/ideal-architecture/decisions/2026-12-09-ported-guard-and-toml-errors-use-their-class-names.md)) | done |
| 5b | Render structured YAML scalar keys as compact JSON ([decision](decisions/2026-12-10-yaml-structured-scalar-keys-use-compact-json.md)) | done |
| 6 | The reached files of spdx, text, package-json, managed-section and markdown, with their tests | doing |
| 7 | Dependents: npm-spec, tsconfig, lockfiles, sbom, rdf (with its own IRI and registry modules), github-reporting, with their tests | todo |
| 7a | Tag JSON-LD property value members on the decoded side only ([decision](../../explorations/ideal-architecture/decisions/2026-12-10-rdf-jsonld-property-value-tags-decoded-only.md)) | done |
| 7b | Tag ProvBundle on the decoded side only for ProvO ([decision](../../explorations/ideal-architecture/decisions/2026-12-10-rdf-prov-bundle-tags-decoded-only.md)) | done |
| 8 | Every law green in hosted CI with no new exception; the porting pull request merged through the gate | todo |
| 9 | Close: SPEC `status: done`, the Acceptance boxes, the closing note, in a pull request of Markdown only | todo |

## Order

A package is ported after every package it imports: semver before npm-spec; jsonc and yaml before tsconfig and
lockfiles; npm-spec and semver before lockfiles; spdx and package-json before sbom; iri before jsonc, text and rdf;
spdx and text before rdf; managed-section and markdown before github-reporting. Step 2 confirms the order from the
imports.

## Steps that are Benjamin's

Any law the port cannot meet without an exception (step 8), and any upstream module whose port needs a decision the
packet's decisions do not cover, are asked with the ask tool, and the step waits on the answer.

## Current blocker

None. `main` turned green on 2026-12-06 (#1368, `bda63a045`); the packet's pull request is open. The port continues on
`modeling-ports/port` and opens its pull request when every law passes.

## Choices made

- 2026-12-05: `IRI` cannot live in rdf, since jsonc and text import it and rdf imports text. Benjamin chose a new
  `@beep/iri` package ([decision](../../explorations/ideal-architecture/decisions/2026-12-05-iri-gets-its-own-small-package.md)).
- 2026-12-05: the port stays one pull request; each lane makes one package pass every law before the next, across
  as many sessions as it takes ([decision](../../explorations/ideal-architecture/decisions/2026-12-05-the-modeling-port-stays-one-pull-request.md)).
- 2026-12-05: a ported file that reads text a character at a time is exempted from the defaults law by name, as the
  csv and xlsx readers are; every other place, tests included, is rewritten ([decision](../../explorations/ideal-architecture/decisions/2026-12-05-modeling-port-readers-take-the-csv-defaults-exemption.md)).
- 2026-12-05: the ported folders join the locale laws' English-only list, so semver's count-chosen messages stay
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-05-modeling-libraries-stay-english.md)).
