---
type: Decision
title: "Step 7, part 9 keeps twenty of C09's lines"
date: 2026-12-01
state: answered
---

**Decision:** C09, the CLI's text read by hand, had 45 open lines. Part 9 moved 25 of them. Should the other 20 stay
as they are?

**Answer:** Yes, all 20. Benjamin delegated this decision to the orchestrator (night of 2026-12-01). The orchestrator
chose to keep all 20, with the reasons the lane gave. The agent recommended the same.

**Why:**
- Six keep bytes already written, which a lane may not change: the hash `bun.lock` holds (17), the tar header (24),
  the decision file (88), NOTE.md (404, 405) and the first line of each vendored file (417).
- One keeps a sentence the person reads: a decision file's missing or wrong field is named one field at a time (82).
- Thirteen would only wrap a function in a codec: 51, 53, 54, 56, 86, 87, 98, 147, 301, 315, 317, 334, 353.

Moving the decision writer (88) onto `Frontmatter` would re-quote every new decision file, and that is a wording
change for Benjamin to make, not a lane.

Each line's own reason is in the census, `census/tooling-tool-cli.md`.
