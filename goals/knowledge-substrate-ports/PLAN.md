---
type: Plan
title: "knowledge-substrate-ports, plan"
description: The steps of the knowledge-substrate-ports goal, their status, the current blocker and the choices made along the way.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`.

The packet merged in #1509, and Wave A's `text` and `annotation` checkpoint merged in #1674 (`147d606`). Remaining
waves (`epistemics` and Waves B to F) continue in follow-up pull requests, with no branch left broken between
commits. Upstream is beep-effect at `4ea81404b8e`.

| # | Step | Status |
| --- | --- | --- |
| 1 | The packet: SPEC, PLAN, the five decisions and the planning census, as the first commits of #1509 | done |
| 2 | Census: every source and test file of the thirty-six with its ported path and role suffix, the kit modules to vendor, the `@beep/text` modules beyond modeling-ports, the observability call sites, each npm dependency and native binary, as `history/<date>-census.md` | done |
| 3 | `create-package --kind capability`: the kind, its parity test and the Layout block in `docs/architecture.md`, before the first capability package | done |
| 4 | Wave A, modeling: the rest of `text`, then `annotation` and `epistemics`, with their tests | done [history](history/2026-12-10-wave-a.md) |
| 5 | Wave B, capability: `file-processing`, `mcp-kit`, `walker`, `semantic-web`, `nlp-processing` (onto this repository's observability), `langextract`, `config-file`, `xdg` | done [history](history/2026-12-15-wave-b.md) |
| 6 | Wave C, the six: `commands`, `exiftool`, `github`, `libpff`, `n3`, `wink`, `nlp-mcp` | done [history](history/2026-12-15-wave-c.md) |
| 7 | Wave D, core drivers: `doc-text`, `tika`, `firecrawl`, `git`, `oxigraph`, `shacl`, `rdf-canonize`, `anthropic`, `openai` | done [history](history/2026-12-16-wave-d.md) |
| 8 | Wave E: `github-actions` | done [history](history/2026-12-16-wave-e.md) |
| 9 | Wave F, connectors: `tesseract`, `poppler`, `pdf-tools`, `ffmpeg`, `m365`, `m365-mcp`, `hubspot`, `box`, `phoenix` | in progress: eight in the first pull request, box in its own through its generator ([decision](../../explorations/ideal-architecture/decisions/2026-12-16-box-ports-through-a-generator-command.md)) |
| 10 | Every law green on #1509's head in hosted CI with no new exception | todo |
| 11 | Close: SPEC `status: done`, the Acceptance boxes and the closing note, on #1509; #1509 merged through the gate | todo |

## Order

Each package is ported after every package it imports. The census confirms the order from the imports.

- `goals/modeling-ports` comes before everything. Its port supplies rdf, jsonc, jsonl, semver, glob, npm-spec,
  sbom, github-commands, toml, yaml and the text, spdx and package-json files it reaches.
- `text` comes before `annotation`, `annotation` before `epistemics` and `langextract`, and `text` before
  `file-processing` and `nlp-processing`.
- `rdf` comes before `semantic-web`, which comes before `oxigraph`, `shacl` and `rdf-canonize`. `rdf` also comes
  before `n3`.
- `glob` comes before `walker`. `jsonc`, `toml`, `yaml` and `walker` come before `config-file`, which comes before
  `xdg`.
- `file-processing` comes before `libpff`, `doc-text`, `tika`, `tesseract`, `poppler` and `ffmpeg`.
- `nlp-processing` comes before `wink`. `wink`, `mcp-kit`, `jsonl` and `file-processing` come before `nlp-mcp`.
- `commands` comes before `exiftool` and `pdf-tools`.
- `github`, `walker`, `npm-spec`, `sbom`, `glob` and `github-commands` come before `github-actions`.
- `m365`, `mcp-kit`, `jsonl` and `xdg` come before `m365-mcp`.

## Steps that are Benjamin's

These steps are asked with the ask tool, and the step waits on the answer:

- Any law a port cannot meet without an exception.
- Any driver test that needs a native binary hosted CI does not have.
- The `@beep/data` rewrite in m365-mcp, if it cannot be done without that package.
- Any upstream module whose port needs a decision this packet does not cover.

## Current blocker

None. Wave E merged on 2026-12-16 ([PR #1992](https://github.com/beep-effect/inventory-import/pull/1992),
`69e083714b`). Step 9, Wave F, is under way: the eight connectors other than box are in their first pull request, and
box follows in its own, after its generator is ported as a command.

## Choices made

- 2026-12-16: Benjamin chose, by dialog, that box ports through its generator rewritten as an `effect/cli` command, in
  its own pull request after the other eight connectors
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-16-box-ports-through-a-generator-command.md)),
  and that m365's MSAL token-cache plugin is a Promise entry point
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-16-m365-token-cache-plugin-is-a-promise-entry-point.md)).
- 2026-12-09: the route and the scope, by four decisions asked in one round (see SPEC, Decisions). The goal takes
  the whole brief, against the recommendation to move the nine connectors to a later goal.
- 2026-12-09: the plan first had seven pull requests, the packet and one for each wave; Benjamin chose a single
  pull request then, and later confirmed one successor pull request after #1509.
- 2026-12-14: Benjamin superseded the single-PR rule and chose to merge #1674 as a Wave A (`text` and `annotation`)
  checkpoint, continuing `epistemics` and Waves B to F in follow-up pull requests
  ([checkpoint decision](../../explorations/ideal-architecture/decisions/2026-12-14-knowledge-substrate-wave-a-checkpoint-merges-now.md)).
- 2026-12-09: the brief asked for an `ops/manifest.json`. No goal here has one, and neither `goals/README.md` nor
  `bun run beep goals` reads one, so the packet has none.
