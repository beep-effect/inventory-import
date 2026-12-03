---
type: Decision
title: "Step 7, part 9e keeps version-sync's two flags"
date: 2026-12-01
state: answered
---

**Decision:** C07, the CLI's versions and specs read by hand, had 15 open lines. Part 9e moved 14 of them. Should
line 425, `version-sync`'s `--write` and `--dry-run`, become one `Flag.choice`?

**Answer:** No, keep it. Benjamin delegated this decision to the orchestrator (night of 2026-12-01). The orchestrator
chose to keep the line. The agent recommended the same.

**Why:** What a person types is a printed shape that a lane may not change. The command writes `-- --write` and
`-- --dry-run` in `docs/commands.md`, `docs/sync-commands.md` and the package.json scripts, and `modeOf` already
reads the two flags once, at the command, into the `Mode` LiteralKit. A codec over the flags would only wrap that
fold. Turning them into a `Flag.choice` would change the command line, the documents and the scripts. That is for
Benjamin to order, not for a lane.

The line's reason is in the census, `census/tooling-tool-cli.md`.
