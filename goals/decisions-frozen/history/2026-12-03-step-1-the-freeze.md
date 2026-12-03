---
type: History
title: "Step 1: the freeze, supersedes:, decisions supersede and the instructions"
description: "What step 1 built (the freeze against main with the compare lifted out of the plan law, supersedes: as a checked list, the command that writes superseded_by:, the check of the pair, the instructions changed), what it printed on the real tree and in a trial of the whole loop, and the five values written before the freeze."
from: goals/decisions-frozen
---

# Step 1, 2026-12-03

**Landed in one pull request**, as the SPEC asks: the refusal, the `supersedes:` it points a writer at, the command
that marks the old file and the changed instructions. The branch starts on step 1 of `documents-graph` (its corpus
reader, pull request 824) and uses its YAML reader (`frontmatterOf`) and its Markdown reader (`writtenLinks`).

The code, in `packages/tooling/tool/cli/src/commands/`:

- The data first, `Decisions/Decisions.schema.ts`: `DecisionId` (a path from the root without `.md`, by
  [the identifier decision](../../../explorations/knowledge-format/decisions/2026-12-03-a-decision-is-named-by-its-path-without-md.md));
  `DecisionReference` (the decision and an optional, non-empty part) and `DecisionReferenceFromString`, which reads
  `<id>` or `<id>#<part>`; `DecisionReferences`, a non-empty YAML list of them, the value of both `supersedes:` and
  `superseded_by:`; `Decision` given `supersedes` and `supersededBy`; `LegacyKey` and `LegacyValue`; the new cases
  of `DecisionsFinding` (`LinkUnread`, `NotADecision`, `Unmarked`, `Unclaimed`, `StateStale`, `StateUnmarked`);
  `FreezeFinding`; `SupersedeFinding`. And `Docs/AgainstMain.schema.ts`, `MainBase`: where the branch left `main` and
  what changed since, or why nothing is compared.
- The compare lifted, not copied: `Docs/AgainstMain.task.ts` is the plan law's old code (origin/main, else main; a
  shallow clone or no main refused; outside git, before a first commit or with no shared history, not compared), now
  with `--no-renames` so a moved file reads as its old path gone. `PlanChanges.check.ts` calls it and keeps its own
  exemption of a branch of Markdown alone; its tests pass unchanged.
- The freeze, `Decisions/Freeze.check.ts`, the second rule of `docs check`: each decision file the branch changed
  that `main` holds as `answered` or `superseded`, compared with `main`. A key `main` lacks passes; a link's
  destination may change (each link's destination, found by the Markdown reader, is taken out of its line in both
  texts, and the rest must be the same); entries added to `superseded_by:` pass, and `state` from `answered` to
  `superseded` passes when an entry names the whole. Anything else is `ValueChanged` or `BodyChanged` with the line,
  and the refusal prints the `supersedes:` to write, both forms, with the old file's identifier filled in.
- The pair, `Decisions/Supersession.rules.ts`, run by `Decisions.check.ts` over every decision file: an entry of
  `supersedes:` names a decision file, is answered by that file's `superseded_by:`, a mark is answered by a
  `supersedes:`, and `state: superseded` stands exactly where a mark names the whole.
- The command, `Decisions/Supersede.task.ts`: `bun run beep decisions supersede [file...]`, beside `decisions list`
  and `decisions move`. It edits only the `state:` line and the `superseded_by:` lines of the old file.
- The values written before the freeze, `Decisions/Decisions.data.ts`, each by file, key and exact value.

**Two choices of this step**, recorded in
[a decision is compared with main](../../../explorations/knowledge-format/decisions/2026-12-03-a-decision-is-compared-with-main.md):
a branch of Markdown alone is compared (the plan law's exemption would exempt every one of the nine edits), and
`superseded_by:` is a list in the same shape as `supersedes:` (a decision may be replaced in parts by several).

**Five values written before the freeze, not two.** The SPEC names two: the sentence under `supersedes:` in
`explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md` and the `state: superseded` of
`explorations/ideal-architecture/decisions/2026-11-30-plain-vite-runs-the-model-worker-beside-the-site.md`. Three
more of the second kind were written on `main` the same day the goal was written: `state: superseded` by hand in
`2026-12-03-db-migrate-renames-the-local-ledgers-rows.md` (#807),
`2026-12-03-db-migrate-adds-the-folder-rows-beside-the-flat-ones.md` and
`2026-12-03-identity-ts-is-the-generators-and-no-law-requires-it.md` (#821), all under
`explorations/ideal-architecture/decisions/`. No file was edited to pass: all five are named exceptions, and a test
holds that the same value in any other file is refused. Whether the three stay so or are marked by the command is
Benjamin's.

**The nine edits.** `git log --first-parent --diff-filter=M` over the three decision folders lists them: #306 (ledgers
per package), #324 (tiers in the CLI), #369 (the UI layers' batch), #696 (four "Confirmed" lines), #710 (one more) and
#732 (the reference point). Later merges changed decision files too: #799 repaired three link targets (let through),
and #807, #808 and #821 added supersession or widening notes in the same pull request as their successors (each
would now be refused, and is written as `supersedes:` instead). `DecisionsFrozen.test.ts` reproduces each of the
nine as a small before and after pair and asserts the one refusal and its line.

**On the real tree**, at this branch's head, `bun run docs:check` passed with the two lines of this step:

```text
docs:check OK  8 frozen logs are as they were frozen; 585 decision files are named and say their state; 0 entries of supersedes: are answered by superseded_by:
docs:check OK  the 0 decisions main holds as answered that this branch changes keep their words and values, but for repaired link targets, new keys and the marks of decisions supersede
```

Counted apart: `git ls-files` with the untracked files lists 585 Markdown files in a `decisions/` folder (83 in the
root, 475 under explorations, 27 under goals), and `rg -l '^type: Decision$'` finds the same 585. `rg '^supersedes:'`
finds one file, the kept sentence, so no entry is answered yet; `rg '^superseded_by:'` finds none.

**The loop, tried for real** in a throwaway worktree of this branch, removed after; nothing of it is committed. A new
decision `explorations/ideal-architecture/decisions/2026-12-03-trial-the-ruleset-again.md` with

```yaml
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-01-the-reference-point-is-the-branch-reference#the ruleset sentence"
```

`docs check` before the command:

```text
docs:check FAIL  explorations/ideal-architecture/decisions/2026-12-01-the-reference-point-is-the-branch-reference.md is superseded by explorations/ideal-architecture/decisions/2026-12-03-trial-the-ruleset-again.md, whose supersedes: names it, and its superseded_by: does not say so (explorations/ideal-architecture/decisions/2026-12-03-trial-the-ruleset-again#the ruleset sentence).
    Run `bun run beep decisions supersede explorations/ideal-architecture/decisions/2026-12-03-trial-the-ruleset-again.md`, which writes the mark; never write it by hand.
```

`decisions supersede` with that file:

```text
decisions supersede  explorations/ideal-architecture/decisions/2026-12-01-the-reference-point-is-the-branch-reference.md: superseded_by: explorations/ideal-architecture/decisions/2026-12-03-trial-the-ruleset-again#the ruleset sentence; state: answered
```

It added two lines under `state: answered` and changed nothing else (`git diff`); `rg '^superseded_by:'` then found
that file, line 6. `docs check` after it:

```text
docs:check OK  8 frozen logs are as they were frozen; 586 decision files are named and say their state; 1 entries of supersedes: are answered by superseded_by:
docs:check OK  the 1 decisions main holds as answered that this branch changes keep their words and values, but for repaired link targets, new keys and the marks of decisions supersede
```

Run again, the command wrote nothing ("every decision a supersedes: names is marked: nothing to write"). Then the
Answer of `explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md` changed to "Answer: a registry
after all.":

```text
docs:check FAIL  explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md:14 changes a decision main holds as answered: 'Answer: a registry after all. `beep check run --tier loop|ci|full` takes its ...'.
    A decision is frozen once answered (explorations/knowledge-format/decisions/2026-12-03-a-decision-is-frozen-once-answered.md).
    Put it back as main has it (git checkout origin/main -- explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md), and write the change of mind as a new decision
    whose frontmatter names this one, whole or one part of it:
      supersedes:
        - "explorations/merge-conflicts/decisions/2026-11-29-no-law-registry"
        - "explorations/merge-conflicts/decisions/2026-11-29-no-law-registry#<the part, in your words>"
    then run `bun run beep decisions supersede <new file>`, which marks this one. In a frozen decision a link's target
    may be repaired and a key main lacks may be added; nothing else changes.
```

And a `superseded_by:` written by hand into an answered decision was refused as a mark no `supersedes:` answers. In
the throwaway worktree the later rules of `docs check` stopped at the help of the app's CLI, which needs the
dependencies that worktree did not have; the decision rules had run before it.

**What it does not see.** A link's target changed to another document that exists passes as a repair: the freeze
cannot tell a repair from a retarget. A destination written with an escape the reader undoes is not found in its
line, so that line is compared whole and the repair refused. A decision's part is the writer's words, checked only
to be there. `rg '^superseded_by:'` finds every decision superseded through the command; the four kept
`state: superseded` files are found by `rg '^state: superseded'`.
