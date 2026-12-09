---
type: History
title: "Where the steps stand on December 8"
description: "What the plan's status cells say beyond their word on December 8, after trial 1 dropped its Codex runs and the components, explorer and store branches merged into app-mapping-tools/finish."
---

# Where the steps stand on December 8

A status cell holds one word and at most one link, and a branch that carries code changes a plan only in its status
cells and new rows. What the steps need said beyond that is kept here.

Step 6's session lifetime is
proved in [its own record](2026-12-05-session-lifetime.md); steps 18 to 20 passed on [hosted
CI](https://github.com/beep-effect/inventory-import/actions/runs/47546626740). Step 10 is decided on its Claude Code runs: Benjamin
[dropped the Codex runs](../../../explorations/app-mapping-tools/decisions/2026-12-08-trial-1-drops-its-codex-runs.md) on
December 8, and the Playwright CLI is the driver.

Where the doing steps stand on December 8 (the components and explorer branches merged into
`app-mapping-tools/finish`):

- **13.** Done: the [skill](../../../.agents/skills/explorer/SKILL.md), `map state` and `map routes` are built, the Claude
  Code walk on the own app wrote 16 states and 28 transitions, and `map validate` accepted that graph on December 8.
- **16.** `map components` is built and walked on the own app's preview, signed out and signed in (449 entries, 67
  components); trial 5 answered no. Left: the review and Result screens, which wait on trial-7's guard (the model
  service's NDJSON read and the import's sockets), and the first hosted run of `test/Components.test.ts`.
- **17.** Tokens from computed styles and `map clip` (ffmpeg) are built; `test/Clip.test.ts` has not run. Left: clips
  from the Playwright CLI, and dembrandt once step 12 says whether it asks for a `.map` file.
- **22.** `map stack` and the `stack-evidence` skill are on `main`. Left: the run on a saved capture of the own app
  that the Acceptance names.
- **25.** Done: [trial 8](trial-8-store-layout.md#result) chose JSON files queried with DuckDB (a mean of
  197,156 input tokens a run with every answer right, against 275,945 for Markdown and 337,202 for `index.json`).
- **26.** `map validate`, `map query`, the [`map-keeper` skill](../../../.agents/skills/map-keeper/SKILL.md) and the
  commands' rows are built; `map validate` passed on the own app's map. Left: the first hosted run of
  `test/Validate.test.ts`, which plants each raw kind in the store and in the repository.
