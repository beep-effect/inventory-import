---
type: Exploration
title: Fallow
description: How fallow (dead code, dependencies, duplication, health, cycles, changed-code audit, and its agent skill, MCP server and GitHub Action) is adopted here without duplicating the repository's own gates.
status: graduated
stage: graduated
next: nothing; the goal `fallow` is done once its pull request 2 (#151) merges
---

# Fallow

Benjamin's request is in [CAPTURE.md](CAPTURE.md). The survey and the read-only trial run against `main` at
`e3ab24c9` are [research/01-fallow-survey.md](research/01-fallow-survey.md); the decisions are
[DECISIONS.md](DECISIONS.md); the brief is [BRIEF.md](BRIEF.md).

## Trail

- 2026-11-29: captured; fallow 3.51.0 surveyed from its clone and docs and run read-only on `main` (593 dead-code
  issues, 6.95 % duplication, health 63.6 C, 30 cycles; 21 findings checked by hand, 7 real, 5 intentional, 9 false
  positives). A first reading that the draft config's two package ignores hid real code was re-measured and withdrawn.
- 2026-11-29: decisions 1 to 13 answered in three rounds; the brief signed and graduated to the goal `fallow`.
- 2026-11-29: pull request 1 merged as #138 (`7076e995`). `fallow.yml` has run on pull requests since, and a push to
  `main` wrote `health.svg` to the orphan `badges` branch (`cbbea70d`, for `80f5e05`).
- 2026-11-29: pull request 2 built on `fallow/gate`: the unused files and dependencies swept, the 29 cycles broken,
  every tsconfig named for type-aware analysis, and the audit's gate on. Decision 9 could not be met as written
  (fallow's own abstentions leave any run partial), so decision 14 is open.
- 2026-11-29: decision 14 answered: type-aware analysis stays out of CI until fallow counts its abstentions apart.

## Goals

List this packet’s goals and their status with `bun run beep docs links explorations/fallow`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/fallow[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.
