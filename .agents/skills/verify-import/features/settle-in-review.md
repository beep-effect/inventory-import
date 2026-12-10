# Settle a row in the Review

A person settles the rows that need a decision: one answer for a group of rows, one answer for one row, and an undo
that takes back only their own answer, also when a second reviewer works on the same draft.

## Sub-features

- `problems-nav` lists each kind of problem with what is left ("Category: 3 left").
- `group-fix` accepts one fix for the ticked rows ("Use finished-goods for the 2 ticked").
- `row-answer` answers one row's question (a day-first date).
- `undo` takes back a group's fixes and keeps a row another reviewer changed, saying so.

## How to get to it (user POV)

- Import a file; on the Review, choose a problem under **Problems to settle**, then press its fix.
- **Undo: 2 fixes accepted** appears after a group fix.

## Driving it with the two-reviewers journey

Preconditions:

- No Dev stack of this checkout is running: the journey starts its own on a fresh database and stops it.
- Chromium is found (`CHROME_PATH`).

- **Two reviewers, one draft.** Run `bun run beep app journey two-reviewers`. It ends with a line starting
  `two-reviewers OK`; a difference is printed on standard error and the last line starts `two-reviewers FAIL`.

## Gotchas

- It keeps no screenshot. For evidence on screen, drive the Review by hand on the skill's stack after
  `import-sample`'s first two steps, and save shots to `.scratch/shots/`.
- It runs for several minutes and holds a stack and a browser: one heavy run at a time on a shared machine.
