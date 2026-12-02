---
type: Decision
title: "Step 7, part 9d keeps three of C05's lines"
date: 2026-12-01
state: answered
---

**Decision:** C05, the CLI's import specifiers read by hand, had 21 open lines. Part 9d moved 18 of them. Should the
other 3 stay as they are?

**Answer:** Yes, all 3. Benjamin delegated this decision to the orchestrator (night of 2026-12-01). The orchestrator
chose to keep all 3, with the reasons the lane gave. The agent recommended the same.

**Why:**
- **244, blocks' `moduleOf`, would only wrap a function in a codec.** The function takes `/index` off a specifier
  before a table lookup. A codec whose decode strips `/index` and whose encode passes the value through is not an
  inverse pair: it loses its input on decode. That is worse than the one-line function.
- **260, effect-imports' `readClause`, would only wrap a function in a codec.** It reads import statements quoted in
  prose and comments. The proposed `ImportClause` codec would wrap `readClause` itself. Its output is now the
  `BoundName` union.
- **107, the rule that no module is in both effect-idioms tables, keeps a sentence the person reads.** As a filter on
  `EffectModuleTables`, the rule would refuse the tables at `make`. The tables are a constant in a data file, so every
  CLI command would crash on load, where today `effect-idioms` names the doubled module beside the other table
  problems.

Each line's own reason is in the census, `census/tooling-tool-cli.md`.
