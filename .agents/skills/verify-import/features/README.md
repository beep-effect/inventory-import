# Inventory verification map

The user-facing features of Inventory an agent verifies most often, each with how a person reaches it, how to drive
it, and what proves it works. Read [the skill](../SKILL.md) first: its Launch, Doctor and Cleanup hold for every
feature here.

## Baseline preconditions

- For a journey that takes `--origin`: this checkout's `bun run dev`, Doctor passing, its origin read from the
  `Local app:` line. It keeps the data of earlier runs.
- The browser is signed in as Dana Whitfield, Admin of Example Works (test).
- Never drive a stack this run did not start.

## Driving conventions

- Prefer a journey (`bun run beep app journey <name>`): it is code, typed and tested, and prints its verdict.
- Drive features without a journey by ARIA role and accessible name. Use T3’s `preview_*` tools for main-agent checks and isolated headless Playwright for the `qa` agent. See [The browser for QA](../../../../docs/kit.md#the-browser-for-qa).
- Screenshots go to `.scratch/shots/`; what they showed is written down as text.

## Proof and skip reporting

- Capture the action and the resulting state, not only the last screen.
- A change to stored items is proved by a second view of them (the Items page, or the Result step after a reload).
- Report a feature you could not reach with the command tried and the precondition missing; never report it verified
  through another feature.

## Features

| Feature | Journey |
| --- | --- |
| [Import the sample file](import-sample.md) | `import-series`, which starts its own stack, or `import-sample` on the skill's stack |
| [Settle a row in the Review](settle-in-review.md) | `two-reviewers`, which starts its own stack |
| [Take back an import](take-back.md) | `take-back`, on the skill's stack (it imports the sample itself) |
| [Edit an item](item-editor.md) | `item-editor`, on a stack with `items_clean.csv` imported |
| [Sign in and switch accounts](sign-in.md) | `browser-accounts`, `username`, `browser-handoff`, each starting its own stack |
