---
type: Plan
title: "knowledge-substrate-ports, plan"
description: The steps of the knowledge-substrate-ports goal, their status, the current blocker and the choices made along the way.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`.

There are seven pull requests: the packet (step 1) and one for each wave (steps 4 to 9). Each wave's branch,
`knowledge-substrate-ports/wave-<letter>`, starts from `main` once the waves it imports have merged, and is never
broken between commits. Upstream is beep-effect at `4ea81404b8e`.

| # | Step | Status |
| --- | --- | --- |
| 1 | The packet: SPEC, PLAN, the four decisions and the planning census; its pull request merged | doing |
| 2 | Census: every source and test file of the thirty-six with its ported path and role suffix, the kit modules to vendor, the `@beep/text` modules beyond modeling-ports, the observability call sites, each npm dependency and native binary, as `history/<date>-census.md` | todo |
| 3 | `create-package --kind capability`: the kind, its parity test and the Layout block in `docs/architecture.md`, in wave B's pull request before its first package | todo |
| 4 | Wave A, modeling: the rest of `text`, then `annotation` and `epistemics`, with their tests; pull request merged | todo |
| 5 | Wave B, capability: `file-processing`, `mcp-kit`, `walker`, `semantic-web`, `nlp-processing` (onto this repository's observability), `langextract`, `config-file`, `xdg`; pull request merged | todo |
| 6 | Wave C, the six: `commands`, `exiftool`, `github`, `libpff`, `n3`, `wink`, `nlp-mcp`; pull request merged | todo |
| 7 | Wave D, core drivers: `doc-text`, `tika`, `firecrawl`, `git`, `oxigraph`, `shacl`, `rdf-canonize`, `anthropic`, `openai`; pull request merged | todo |
| 8 | Wave E: `github-actions`; pull request merged | todo |
| 9 | Wave F, connectors: `tesseract`, `poppler`, `pdf-tools`, `ffmpeg`, `m365`, `m365-mcp`, `hubspot`, `box`, `phoenix`; pull request merged | todo |
| 10 | Close: SPEC `status: done`, the Acceptance boxes and the closing note, in a pull request of Markdown only | todo |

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

Waves A to F wait on the modeling-ports porting pull request. At planning it was not open, and its branch
`modeling-ports/port` was still porting yaml. Steps 1 and 2 do not wait.

## Choices made

- 2026-12-09: the route and the scope, by four decisions asked in one round (see SPEC, Decisions). The goal takes
  the whole brief, against the recommendation to move the nine connectors to a later goal.
- 2026-12-09: one pull request for each wave rather than modeling-ports' single port, because the brief asks that
  partial progress land cleanly.
- 2026-12-09: the brief asked for an `ops/manifest.json`. No goal here has one, and neither `goals/README.md` nor
  `bun run beep goals` reads one, so the packet has none.
