---
type: Goal
title: "fallow"
description: fallow adopted in two pull requests, first as advisory reports, agent kit, nightly jobs and a badge, then with inherited dead files, dependencies and cycles cleared, type-aware coverage complete, and a gate on new dead code, dependency and cycle findings.
status: done
from: explorations/fallow
---

# `fallow`

Graduated from [the fallow exploration](../../explorations/fallow/README.md) on 2026-11-29. The plan is its
[brief](../../explorations/fallow/BRIEF.md); the research is
[research 01](../../explorations/fallow/research/01-fallow-survey.md).

## Objective

Every pull request shows what it adds in unused code and dependencies, import cycles, duplication, complexity and
security candidates. Agents can ask fallow through its skill and MCP server whether code is used. Once the inherited
dead files, dependencies and cycles are cleared, a pull request that adds new dead code, an unused or unlisted
dependency, or a cycle fails.

## Non-goals

The brief's No-gos: fallow's boundary rules, replacing `beep-cli mutants`, runtime coverage, Fallow Cloud, any commit
to `main` by a workflow, gating on complexity or duplication, and security candidates in code scanning. Unused
exports and types are removed on touch, not swept.

## Constraints

- `fallow` and `fallow-similar-code` are pinned exactly, at the same version. The Action is pinned by SHA.
- Telemetry is off (`FALLOW_TELEMETRY_DISABLED=1`) in CI and in the MCP entry.
- Nothing in the repository runs `fallow fix` or MCP `fix_apply`.
- The required "Check, test and build" job is unchanged by pull request 1.

## Acceptance

Pull request 1:

- [x] `bun run check` passes with `fallow@3.51.0` pinned in the root catalog and a root `.fallowrc.jsonc`. No ignore
      takes a whole package out; the re-measured counts are written in PLAN.md.
- [x] `fallow doctor` resolves `.fallowrc.jsonc` and reports `Status: ready`, with no warning.
- [x] `.agents/skills/fallow` and `.agents/skills/fallow-setup` exist with `.claude/skills` links. The `fallow` MCP
      server is listed in `.mcp.json` and answers `tools/list` with `fix_apply` and `submit_feedback` denied.
- [x] `.github/workflows/fallow.yml` posts its comment and check run on pull request 1 itself, and does not fail it.
- [x] The nightly mutation and similar-code jobs have each run once by `workflow_dispatch`, with their runtime written
      in PLAN.md.
- [x] The badge job has written the SVG to the `badges` branch, and the README shows it.

Pull request 2:

- [x] `fallow dead-code` reports no unused files and no unused, unlisted or misplaced dependencies, and every
      deletion was checked by hand.
- [x] `fallow architecture --cycles` reports no cycles except the allowed `Otlp` ↔ `Telemetry` one, with its reason.
- [x] ~~`fallow dead-code --type-aware` checks all 26 projects fully, and the Action runs with `type-aware-require`.~~
      Replaced by decision 14: every project is named and has no blocking diagnostic, held by
      `bun run fallow-projects:check`; type-aware analysis stays out of CI while fallow's own abstentions leave every
      run partial (PLAN, "Type-aware coverage").
- [x] `fallow.yml` fails a pull request that adds an unused export, an unused dependency or a cycle. A throwaway
      pull request shows it (#155, PLAN "The gate").

## Decisions

All in [the exploration's DECISIONS.md](../../explorations/fallow/DECISIONS.md), 1 to 14, all answered.
