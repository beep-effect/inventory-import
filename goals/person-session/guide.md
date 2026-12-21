---
type: Reference
title: "The person's session, one-page guide"
description: The one page Benjamin keeps beside him while he runs person-session step 1 with one operations person - what to set up, the task to hand them, what to watch for at each step from upload to take-back, the timed record he pastes back, and how step 2 turns each problem into a fix or a question.
about: explorations/ideal-architecture
---

# The person's session, one page

Step 1 of [PLAN.md](PLAN.md). This page is the short version. [SESSION.md](SESSION.md) has the full list of things
to watch for and the screen words as they were read. Their file stays on your machine. The record holds counts, times
and what was seen and said. It never holds a value, a column heading, an item name, a file name or the person's
name. Where a note needs a column, name the field it fills ("the column that fills Unit cost").

## Set up

- **Use a fresh local worktree.** Record the commit on `main`. Follow the [setup steps](SESSION.md#before-they-sit-down)
  to run `bun run dev` from its root and open the printed HTTPS address. Check the test account and empty Items
  list before leaving the window full size on Import at Upload. Rehearse in a different checkout because the
  local app keeps its data across restarts. Keep the participant's file off hosted stages.
- **Their own file**, a .csv or .xlsx they really use, opened from their own folder. The samples in `public/samples/`
  are for you, to rehearse the run the day before. A session run on a sample does not meet the SPEC: if they bring no
  file, run it anyway, mark it "sample" in the record, and book a second one.
- Before they start, ask: "Roughly how many items are in this file, and would you expect any to be refused?" Write
  the answer down. The counts on screen are compared with it.

## The task to hand them

> This app takes a spreadsheet of inventory items and adds them to a shared list. Before anything is added it shows
> what it read and what it would change, and you decide what goes in. Use it with your own file, the way you would if
> nobody were here, and say aloud what you expect and what you are looking for. I will help only if you ask.

Say nothing else. Don't explain a screen, and don't point at a button.

## What to watch for

- **Upload.** Do they find how to choose their file? With several sheets, do they pick the right one and know why
  they were asked?
- **Match** (opens only when a required field has no column). Can they say what it asks, and pick the right column
  by hand?
- **Review.** Do they read the counts, and do these add up to the rows they expected? Do they see a before-and-after
  as a proposal, not as done? Do they accept for a whole column, go row by row, or reject? When a value can be read
  two ways, do they choose, or look for a default? Can they say from a "Cannot import" reason what is wrong in their
  file? Do they use undo?
- **Confirm.** Before pressing it, ask what the button will do. Note its words ("Import 155, skip 45" on the messy
  sample) and whether they looked at the totals first.
- **Result.** Do they find what was not imported and why, and do they download it? Ask: "If you loaded this file again
  tomorrow, what would happen?" Let them try it if they want; the screen should say "Already there".
- **Take-back.** Do they find "Take back this import", and would they trust it? Let them press it only if they want
  to.
- **Anywhere.** Each pause of more than a few seconds, each hover without a click, each "hm": note the time, the
  step and what they said.

## The record to paste back

Copy this under step 1 in [PLAN.md](PLAN.md). Times are clock times (14:05). Leave a cell blank rather than guess.

```markdown
**Session <n>, <date>.** One operations person who did not build the import, their own file / the sample (.csv or
.xlsx, <n> sheets), `bun run dev` at <commit>, <start>–<end>.

Expected before starting: about <n> items, <n> expected to be refused.

| Step | Time | What they did | What they said | Where they hesitated | Counts on screen | Broken |
| --- | --- | --- | --- | --- | --- | --- |
| Upload | | | | | rows read <n> · values fixed <n> | |
| Match | | opened / not shown | | | required fields with no column <n> | |
| Review | | | | | Needs a decision <n> · Cannot import <n> · Ready <n> · Left out <n> · Already there <n> · All <n> | |
| Confirm | | | | | the button said "<its words>" | |
| Result | | | | | the counts as the screen names them | |
| Second load | | tried / asked only / no | | | Already there <n> | |
| Take-back | | found / pressed / not found | | | | |

Did the counts match what they expected: yes / no / could not say. Where not:

Problems, one line each:

1.
```

## How step 2 uses it

Each line under "Problems", and each cell under "Broken", becomes one of two things. Something that is plainly wrong
with what exists (a count that does not add up, a reason with no column named, a button that does nothing) becomes a
fix with its own pull request. Something that asks what a rule should be (they expected a re-import to update, they
read 03/04 the other way) becomes a question for you, asked by dialog and written in the root `decisions/` folder.
Either way its pull request or decision is linked from the line, as the [SPEC](SPEC.md)'s acceptance asks. No rule of
the import changes without your answer.
