---
type: Plan
title: "traits, plan"
description: The steps of the traits goal in one pull request and their status.
from: explorations/traits
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the [brief](../../explorations/traits/BRIEF.md) holds the sketch
and its rabbit holes. Status is `todo`, `doing`, `done` or `dropped`. Nothing is built yet. The trial that came
before was a worktree that is gone; nothing of it is on `main` but the packet's reports.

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
