---
type: History
title: "Fresh trials against reference f462562d19"
description: "The exact source commits, hosted checks and refusals for independent agents working from the reference."
---

# Fresh trials against reference f462562d19

The [earlier trials](2026-12-15-trials.md) used exported source and scoped checks. For this run Benjamin
authorized independent clones and full checks on hosted runners. Each trial used a separate new agent
session without parent conversation history, instructed to avoid memory folders and earlier trial material.
Each received the assignment and recording instructions, with no solution or code hints.
The [reference commit](https://github.com/beep-effect/inventory-import/commit/f462562d19cf75495017ac468a536a57eb4403bb)
was the tip of reference when the trials started.

The trial branches carry their own read-only workflow. GitHub Actions checked out the agent's exact source
commit in a fresh runner before installing dependencies. The workflow commit that triggered the run
was separate from the tree tested. Only the evidence belongs on main.

## One context in a generated app

After a dry run, `create-beep-app init outside-grade --vite --libs=docs,agent-kit --yes` created
`77a3fe35b3d1e6d9e00c1f89562604cc5ea0750e`. The agent was told to follow the reference and build
one context. It chose Usage. The table assistant and the key check share the contract, domain policy
and D1 adapter for the existing 40 calls per organization over a rolling 24 hours.

The [hosted run](https://github.com/beep-effect/inventory-import/actions/runs/49573736983/job/152645972963)
checked out [315b4fee](https://github.com/beep-effect/inventory-import/commit/315b4fee310bb602bdc90bc08c387279e912dd77).
After `npm ci`, `bun run check` passed 249 tests. `bun run check:full` passed 296 tests in 43 files,
including the Usage policy and 17 assistant integration tests. The full run includes the fast tests.
The documentation check accepted all 33 documents.

The [command transcript](2026-12-15-outside-fresh.txt) records the generator attempt that Bun interpreted
as a JSON file and the TypeScript invocation that needed an explicit project choice. The generated kit
had no beep command. The agent used the reference layout by hand and reached the passing checks without
a repair from another agent. The first directory probe preceded capture and early tracing omitted heredoc
bodies. The staged diff is included. Personal paths were redacted and trailing whitespace removed.
