---
type: Decision
title: "Step 7, part 9f keeps config-sync's two flags and reads mutants' four into one union"
date: 2026-12-01
state: answered
---

**Decision:** C08, the CLI's modes written as separate flags or branched by hand, had 8 open lines. Should line 70,
`config-sync`'s `--check` and `--dry-run`, become one `Flag.choice`? And should `mutants`' four selection flags
become one?

**Answer:** No to both. Benjamin delegated these decisions to the orchestrator (night of 2026-12-01). The orchestrator
chose:

- Keep line 70 as it is.
- Leave `mutants`' flags as they are, and read them once into a `MutantSelection` union (lines 333 and 336). When two
  of them are given, the union refuses the run with a sentence that names both flags; neither silently wins.

The agent recommended the same.

**Why:** What a person types is a printed shape that a lane may not change. `config-sync:check` and `-- --dry-run`
are written in `docs/commands.md`, `docs/sync-commands.md` and the package.json scripts, and the command already
reads the two flags once, at the command, into the `Mode` LiteralKit. Turning them into a `Flag.choice` would change
the command line, the documents and the scripts. That is for Benjamin to order, not for a lane.

Each line's own reason is in the census, `census/tooling-tool-cli.md`.
