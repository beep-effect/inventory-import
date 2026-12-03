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
  `DecisionReference` (the decision and an optional part, not blank) and `DecisionReferenceFromString`, which reads
  `<id>` or `<id>#<part>`; `DecisionReferences`, a non-empty YAML list of them, the value of both `supersedes:` and
  `superseded_by:`, read per key so a refusal names its line (`Decision` keeps title, date and state for
  `decisions list`); `PartName`; `Wanted`; `LegacyKey` and `LegacyValue`; the new cases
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

## The review of step 1, the same day

Reviewers checked the branch; each finding was reproduced before it was acted on.

- **Acceptance box 4 was ticked and is not true.** `rg '^superseded_by:'` finds none of the four files that say
  `state: superseded`, because the SPEC forbids editing them and they were not superseded through the command. The
  box is unticked; it holds for every decision superseded through the command, and the four wait on Benjamin's answer
  about the three values beyond the two the goal names (`Decisions.data.ts` and `docs/laws.md` now say they are held
  pending it).
- **The new schemas could not generate a value** (SF-7): `DecisionId`'s pattern used lookaheads. It is now a plain
  pattern and two filters, a part's name is `PartName` (not blank: `<id>#   ` is refused as `<id>#` is), and
  `test/Decisions.property.test.ts` verifies the generation of every schema this step added, `MainBase` among them.
- **`Decision`'s `supersedes` and `supersededBy` were never read**, and could not decode a file's strings. They are
  gone: the link fields are their own schema, `DecisionReferences`, decoded per key by `Supersession.rules.ts`.
  `Wanted`, the data the rules hand the command, is an `S.Opaque` schema.
- **The comparison with main had no test of its edges.** `DecisionsFrozen.test.ts` now holds a checkout with no main
  (the freeze and the plan law both refuse it), a real shallow fetch (`git fetch --depth 1`), an orphan branch before
  and after its first commit, and a `git mv` of an answered decision; removing `--no-renames` or the shallow test
  fails them.
- **`decisions supersede` could not mark a CRLF file** (`---\r` was no fence); it now marks it with lines ending as
  the file's do, and the freeze lets that through. It reads its file from the folder it was started in or absolutely,
  and a file that is no decision file is said as such, not as a `supersedes:` fault.
- `destinationIn` is a fold over `Str.indexOf`, not a loop over a global `RegExp`.
- `ADR-FORMAT.md` says, above its entry shape, that in this repository a decision is its own file.
- `main` (cb1ddcb61, documents-graph steps 1 and 2 merged) was merged into the branch; `Docs.command.ts` and
  `docs/commands.md` conflicted, and both commands now carry their words in `withDescription`, as main's do.

Left to Benjamin, and not built: whether a frozen decision may gain only known keys (a new key, a YAML comment or a
new `supersedes:` passes now, as the SPEC allows a key main lacks), and whether a link's destination may change only
when main's target no longer resolves (now any destination may change, so a link can be pointed at another
document).
