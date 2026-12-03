---
type: Plan
title: "traits, plan"
description: The steps of the traits goal in one pull request and their status.
from: explorations/traits
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/traits/BRIEF.md) holds the sketch
and its rabbit holes. Status is `todo`, `doing`, `done` or `dropped`. All seven steps were built in one pull request, #802, and the goal is closed. The
trial that came before was a worktree that is gone; nothing of it is on `main` but the packet's reports.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | Pin `traits` 0.5.17 and `@effect/ai-openrouter` 4.2.0 in the root catalog | nothing | done [notes](history/2026-12-03-setup.md) |
| 2 | `traits.ts` at the root, to the import law, with the model and the excludes | 1 | done [notes](history/2026-12-03-setup.md) |
| 3 | The five trait files from research 04 and the `.gitignore` in `.agents/traits/` | nothing | done [notes](history/2026-12-03-setup.md) |
| 4 | `.agents/skills/traits/SKILL.md` and its links in `.claude/skills` and `.codex/skills` | 1 | done [notes](history/2026-12-03-setup.md) |
| 5 | The server in `.mcp.json` and `.codex/config.toml`, the key through `op run`; time its start | 2, 3 | done [notes](history/2026-12-03-setup.md) |
| 6 | `docs/standards/traits.md`, its rows in `docs/standards/index.md` and `docs/agents.md`, a line in three agent files | nothing | done [notes](history/2026-12-03-setup.md) |
| 7 | One check on `Counts.value.ts` in Claude Code and one in Codex, quoted in the pull request | 5 | done [notes](history/2026-12-03-setup.md) |

## Blockers

None. A law that refuses `traits.ts` or the two packages stops the goal: the allow-list is Benjamin's to give.

## Closing note

**What changed.** Traits 0.5.17 is set up for Claude Code and Codex as an advisory check of five crispen rules, on
`perplexity/pplx-decider-v1.2`: the package, `traits.ts`, the five trait files, the skill, the server entries and
`docs/standards/traits.md` ([notes](history/2026-12-03-setup.md)). One check on `Counts.value.ts` gave the same
finding, to the last digit, in both agents.

**The server's start.** As the entries start it, `node node_modules/traits/dist/main.js`, it answered `tools/list`
in 1.3 s on each of three starts. Through the package's launcher, its `bun install --frozen-lockfile` included, it
took 6.4 s, 2.2 s and 2.6 s; Benjamin chose the start without it
([decision](../../explorations/traits/decisions/2026-12-03-server-starts-without-the-launcher.md)).

**What was learned.**

- Traits 0.5.17 does not apply `excludes` under Effect 4.2.0, so an agent names the files it changed, never a
  folder ([decision](../../explorations/traits/decisions/2026-12-03-excludes-not-applied-said-and-shipped.md)).
  Benjamin sends the report to Traits' authors
  ([decision](../../explorations/traits/decisions/2026-12-03-benjamin-sends-the-upstream-report.md)).
- A file nothing imports, loaded by a server, is an unused file to fallow until it is a support entry.
- A new dependency reaches three generated places: syncpack's catalog group, `version-sync` in every package that
  already names it, and the Effect module index for each `@effect/*` package it brings.
- A review of the branch by four readers found fourteen defects the build had not; most were sentences in the
  standard that said more than was measured.

**Left.** The two agent sessions were not repeated after the start changed; `derive_trait` and a check from inside
a sub-agent were never run. Nothing follows yet: the five traits are used first, and the next step is chosen from
what the checks find ([decision](../../explorations/traits/decisions/2026-12-03-use-it-first-then-decide.md)).
