---
type: Index
title: Goals
description: How a goal packet is laid out, its statuses, and where it comes from.
---

# Goals

`bun run beep docs packet goals/forms` lists the forms goal's files, every decision whose `decides:`
names the goal or a numbered step, and each frozen log cited by its SPEC or PLAN. A cited log appears
once as a whole file. The documents check names a citation in an active goal’s SPEC or PLAN that points to a superseded decision.

A goal is work with a definition of done. Each lives in `goals/<slug>/`:

- `SPEC.md`: frontmatter `type: Goal`, `title`, `description`, `status` (`active`, `done` or `dropped`) and
  `from: explorations/<slug>`. The body is Objective, Non-goals, Constraints, Acceptance (checkboxes, each naming the
  command or screen that proves it) and Decisions (links into the exploration's `decisions/`, or its frozen `DECISIONS.md`). A goal may add
  sections of its own between them, each named for what it holds (`erp-vocabulary`'s "Forbidden conclusions",
  `party-slice`'s "Where the goal differs from the brief and the reports" and "Open, Benjamin's").
- `PLAN.md`: the steps with their status, the current blocker, the choices made along the way, and a closing note
  (what changed, what was learned) when the goal is done; a plan may add sections of its own too (both goals' "What
  the design left unchecked"). An identifier such as `goals/forms#7` takes its number from the first table outside a code fence
  whose first column is `#` or `Step` and which has a `Status` column. A repeated number there names both rows in the refusal.
  In a plan's table, a cell under **Status** is one word, `todo`, `doing`, `done` or
  `dropped` (given up, or moved to another goal), and may be followed by one link; `bun run beep docs check` refuses
  anything longer. A status cell is the line two lanes most often both change, and one word merges. Once a plan is
  on `main`, a branch that changes more than Markdown changes it only in its status cells and in rows added to its
  tables: no other cell, no line of prose changed and none added, which `bun run beep docs check` refuses against where the
  branch left `main`. The plan's owner reshapes it (a closing note, a new blocker, a re-planned step) in a branch
  whose changed files are all Markdown, which is not compared
  ([decision](../explorations/merge-conflicts/decisions/2026-12-03-plan-law-against-main.md)).
- `history/<date>-<lane>.md`: what a lane has to say of a step beyond its word (what it measured, what it left, what
  waits on whom), frontmatter `type: History`, `title` and `description`. A lane adds its own
  file and edits no other lane's, so two lanes never meet in one. A status cell may link to it.

A goal is created when its exploration graduates (see [explorations](../explorations/README.md)), or when Benjamin
asks for it by name or a logged decision opens it; such a goal needs no brief, and its SPEC cites the request or the
decision. The SPEC links to the brief, request or decision that opened it. The packet’s goals are listed with `bun run beep docs links explorations/<slug>` ([decision](../explorations/knowledge-format/decisions/2026-12-03-a-packets-goals-are-a-sentence-and-a-command.md)). `from:` holds a document identifier. `goals/<slug>` resolves to the goal’s SPEC and `explorations/<slug>` to the exploration’s README. `from:` names the exploration whose
decisions the goal logs. A goal that continues another names it in `carriedFrom:` (for example,
`carriedFrom: goals/quality`). Plans, histories, research reports and captures omit `from:`. References and notes may name the goal or exploration they describe in `about:`. A goal links to the exploration's research and decisions and never copies them. `rg '^status:' goals` lists where every goal stands;
git history is the archive.

No goal waits for a date: what a goal measures is counted in runs, not days
([decision](../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md)).

## Running a goal with `/goal`

A goal packet is done when all of its success criteria are met and its pull requests are all merged into `main`.
One command says so, from what `origin/main` and GitHub hold, never from a branch:

```text
bun run beep goals done <slug>
```

It prints `goals/<slug>: complete` when the SPEC's `status` is `done`, every Acceptance box is checked, every step of
the plan is `done` or `dropped`, every enrolled item has current passing evidence and no pull request of the goal is open. Otherwise it lists what is left, ends with
`goals/<slug>: not complete` and fails. A pull request is the goal's when its branch starts with `<slug>/` or
`goals/<slug>`, or its title or body names `goals/<slug>`: name the goal in every pull request of a goal
([decision](../explorations/ideal-architecture/decisions/2026-12-04-a-goal-run-is-complete-only-when-a-command-says-so.md)).

For enrolled goals, [checking the evidence](verification-evidence/history/2026-12-15-claims.md)
explains how to read `bun run beep goals evidence <slug>`, add a criterion or roll back an enrollment.
An unenrolled goal still uses the original completion checks.

A goal is launched with a condition that names that line:

```text
/goal follow the instructions in goals/<slug>/ until `bun run beep goals done <slug>` has printed "goals/<slug>: complete" in this conversation. A pull request that is open, a check that is running and a step that waits on Benjamin are not complete.
```

Claude Code's `/goal` judge reads the conversation at the end of every turn and nothing else, so the condition gives
it one line to look for. Codex marks a goal complete by its own call to its goal tool: it makes that call only after
the command printed the line. No agent says a goal is complete, in its harness or in its words, before then. What a
run does on the way:

- **It merges the goal's pull requests when they are green.** The launch is Benjamin's ask for those merges, through
  `bun run beep pr merge <n> --wait --head <sha>` and no other way. The standing rules govern deploys, secret operations
  and steps the plan names as Benjamin's
  ([decision](../explorations/ideal-architecture/decisions/2026-12-04-launching-a-goal-authorizes-its-merges.md)).
- **It waits inside the turn.** A turn that ends is read as finished. Run the merge gate with `--wait` in the
  background and wait on it; do not end the turn to wait for a check, a review or a merge.
- **It considers one proposal when a step's wait changes.** When a step starts to wait on something outside the run, or
  a published wait ends, and a commit, pull request, check or plan row says so, follow
  [Proposing what a goal step waits on](../docs/knowledge-proposals.md). Most status changes need none. A proposal never
  holds up the goal, and nothing is read from the knowledge site at the start of a run.
- **It asks and holds the turn at a step that is Benjamin's** (a product or architecture decision, a production release or
  data export, or a hard stop in [How we work](../CLAUDE.md#how-we-work)). A plan names every such step as his. The run asks with the harness's ask tool, names the step and what
  it unblocks, and carries on when he answers; the goal stays active and the thread reads as waiting on him. The
  condition once ended "or stop when the only work left is a step the plan names as Benjamin's": that clause marked
  goals complete with work left and is gone
  ([decision](../explorations/ideal-architecture/decisions/2026-12-04-a-goal-run-asks-and-holds-at-a-step-that-is-mine.md)).
- **It closes the goal in a pull request of its own**: the SPEC's `status: done`, the Acceptance boxes checked and
  the plan's closing note. The command says complete once that one is merged too.

`bun run beep docs check` holds every file here to Open Knowledge Format 0.3 with the repository's own check: frontmatter
that is a YAML mapping and names its `type`, links that lead somewhere, and an `index.md` or `log.md` held to the
format's rule for one (goals/documents-graph, step 3). It holds each file's frontmatter to the schema of its type too:
the `type` is one of sixteen (`Decision`, `History`, `Reference`, `Research`, `Plan`, `Goal`, `Standard`, `Brief`,
`Exploration`, `Capture`, `Decisions`, `Index`, `Guide`, `Note`, `Glossary`, `Term`), and a key the type does not declare, a
key it requires missing or a value of the wrong shape is refused with the file, the line and what is allowed. The
schemas are the one source of the `status` words above, and the check refuses this page when they differ
(goals/documents-graph, step 4). The folder's own `index.md` declares `okf_version: "0.3"` and links here.
