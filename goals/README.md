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

## Running a goal with `/goal`

A goal run with Claude Code's `/goal` ends its condition with a hand-off clause:

```text
/goal follow the instructions in goals/<slug>/, or stop when the only work left is a step the plan names as Benjamin's
```

The `/goal` judge checks the condition at the end of every turn and cannot tell on its own that a step is Benjamin's
(a deploy, a secret, a repository setting, a product decision). Without the clause it keeps blocking the turn until
Claude Code's cap of nine ends it ("A hook blocked the turn from ending 9 consecutive times"). The `ci-speed` run did
this on step 9 while it waited on the cache variable and the GitHub stack's deploy. So a plan names every step that is
Benjamin's as his, and when only those are left the agent says which step, what it unblocks, and stops.

`bun run beep docs check` holds every file here to Open Knowledge Format 0.3 with the repository's own check: frontmatter
that is a YAML mapping and names its `type`, links that lead somewhere, and an `index.md` or `log.md` held to the
format's rule for one (goals/documents-graph, step 3). It holds each file's frontmatter to the schema of its type too:
the `type` is one of sixteen (`Decision`, `History`, `Reference`, `Research`, `Plan`, `Goal`, `Standard`, `Brief`,
`Exploration`, `Capture`, `Decisions`, `Index`, `Guide`, `Note`, `Glossary`, `Term`), and a key the type does not declare, a
key it requires missing or a value of the wrong shape is refused with the file, the line and what is allowed. The
schemas are the one source of the `status` words above, and the check refuses this page when they differ
(goals/documents-graph, step 4). The folder's own `index.md` declares `okf_version: "0.3"` and links here.
