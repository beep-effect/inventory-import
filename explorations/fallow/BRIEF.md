---
type: Brief
title: Brief
description: Adopting fallow in two pull requests, first as advisory reports, agent kit and nightly jobs, then with the inherited dead files, dependencies and cycles cleared and a gate on new findings.
---

# Brief

Status, 2026-11-29: pull request 1 merged as #138. Three passages no longer hold as written:

- Pull request 1, step 2 was edited after signing (`3464b458`, `466f281f`). Its last sentence, "`laws boundaries`
  owns those", means fallow's boundary rules (`.fallowrc.jsonc:34-36`), not the security candidates.
- Pull request 1, step 3 and the Map's "MCP server" row: `.mcp.json` names no fallow version, as it does
  `shadcn@4.23.0`. It runs `node_modules/.bin/fallow-mcp`, the catalog's 3.51.0 (`.mcp.json:23-30`,
  `package.json:159`).
- Pull request 2, step 3: `type-aware-require` cannot be met as written; the work for pull request 2 puts the
  question to Benjamin as a new decision, not yet on `main`.

## Problem

Nothing in `bun run check` finds unused files, exports or dependencies, import cycles, duplication or complexity.
The read-only run of fallow 3.51.0 on `main` at `e3ab24c9` ([research 01](research/01-fallow-survey.md)) found 30
cycles (17 of them real value cycles in catalog-web and review), unused dependencies in the app and in
`packages/client`, a dead `Browser.runtime.ts`, 6.95 % duplication and a health score of 63.6. Agents writing code
here have no fast way to ask "is this used?" or "did my change add dead code?".

## Appetite

Two pull requests (decision 12). The first is about a day. The second depends on how many cycles are tangled and why
the type-aware sidecar stops on 18 of 26 projects. If either runs past two days, it is reported and the rest waits.

## Sketch

**Pull request 1: fallow as advisory.**

1. `fallow@3.51.0` is pinned in the root catalog as a dev dependency. `fallow-similar-code@3.51.0` is pinned beside
   it.
2. A root `.fallowrc.jsonc` is built from the draft in research 01 §9, but without the two `packages/foundation` and
   `packages/tooling` ignores, which were not needed (the re-measured numbers are in the goal's PLAN.md). The config keeps fallow's boundary rules off. Security candidates come from running `fallow security`, which the
   workflow does; the config does not scope them.
   `laws boundaries` owns those (decision 1).
3. The agent kit, installed by hand (decision 4):
   - the `fallow` and `fallow-setup` skills in `.agents/skills/` with `.claude/skills` links;
   - the MCP server pinned in `.mcp.json` and enabled, with `fix_apply` and `submit_feedback` denied;
   - a row in `docs/agents.md`.

   There is no commit hook.
4. A new workflow `.github/workflows/fallow.yml` runs on pull requests. It uses the Action pinned by SHA, runs
   `audit` against the base, and reports without ever failing (decision 2). Security candidates go in the comment
   only, with no SARIF (decision 8). Telemetry is off.
5. Nightly, in `proofs-nightly.yml` or beside it:
   - `fallow mutation` on the model packages, as advisory (decision 5);
   - similar-code discovery, with the model held in the Actions cache and the JSON kept as an artifact
     (decision 6).

   The runtime of each is measured.
6. On a push to `main`, a job writes `fallow health --format badge` to an orphan `badges` branch, and the README
   links it (decision 7).

**Pull request 2: clean, then gate.**

1. Delete the confirmed-unused files and dependencies, each checked by hand (decision 11).
2. Break the value cycles. The lazy `Otlp` ↔ `Telemetry` `import()` is allowed with its reason (decision 3).
3. Find and fix why type-aware analysis fully checks only 8 of 26 projects. Then turn on `type-aware` and
   `type-aware-require` in the Action (decision 9).
4. Switch the gate on: `audit` fails a pull request on new dead code, dependency and cycle findings. Complexity and
   duplication stay reports (decision 10).

## Rabbit holes

- Unused exports and types: they are removed when someone next touches the file, not here (decision 11). The 612
  `private-type-leaks` warnings stay off until they are triaged.
- Type-aware coverage may come down to the patched `@effect/tsgo` setup. If it needs a patch upstream, report it
  rather than fork the sidecar.
- `fallow fix`, and the MCP `fix_apply`, edit source. Nothing here runs them.
- The parallel `module-kinds-everywhere` and `shape-rules` work moves files. The cycle work in PR 2 rebases onto
  whatever they have merged by then.

## No-gos

- fallow's boundary rules (owned by `laws boundaries`).
- Replacing `beep-cli mutants`.
- Runtime coverage (a closed-licence sidecar, paid beyond one capture).
- Fallow Cloud.
- Any commit to `main` by a workflow.
- Gating on complexity or duplication.
- Uploading security candidates to code scanning.

## Map

Goal `fallow`. Its first slice is PR 1, steps 1 to 6. Each part:

| Part | Existing code or NET-NEW |
| --- | --- |
| Pinned dev dependency | the root `package.json` catalog, as `@effect/tsgo` and `oxlint` are |
| `.fallowrc.jsonc` | NET-NEW, from research 01 §9 |
| Skills and links | `.agents/skills/` and `.claude/skills/` (the existing symlink layout) |
| MCP server | `.mcp.json`, as `shadcn@4.23.0` is pinned there |
| Agent guidance | `docs/agents.md`, the skills table |
| PR workflow | NET-NEW `.github/workflows/fallow.yml` (the Action, by SHA) |
| Nightly mutation and similar code | NET-NEW jobs in `.github/workflows/fallow.yml`, beside `proofs-nightly.yml` |
| Badge | NET-NEW job and orphan `badges` branch; the README |
| Sweep, cycles, type-aware, gate | catalog-web `Draft.state.ts` and `internal/draft*`; review `ReviewDraft` and `ReviewRegion.schema`; `fallow.yml` |
