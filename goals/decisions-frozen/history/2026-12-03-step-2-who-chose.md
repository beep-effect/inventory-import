---
type: History
title: "Step 2: who chose, as five fields on a new decision, and the list of those taken against"
description: "What step 2 built (the five who-chose fields as schemas, the rule that a decision main does not hold yet carries them, agreement computed in one function, decisions list --against), the choices the recorded decisions left to the build, what it printed on the real tree, and the recorded answer on backfill."
from: goals/decisions-frozen
---

# Step 2, 2026-12-03

Built on step 1 as `main` holds it: pull request 878 merged while this step began, and the branch was moved up to
`main` (1d0d52f63) before any code was written, so every decision step 1 added is held by `main` and old.

It builds what two of Benjamin's decisions say:
[who chose is fields on a new decision](../../../explorations/knowledge-format/decisions/2026-12-03-who-chose-is-fields-on-a-new-decision.md)
and [the who-chose fields](../../../explorations/knowledge-format/decisions/2026-12-03-the-who-chose-fields.md).

## What was built, schema first

In `packages/tooling/tool/cli/src/commands/Decisions/`:

- The data, `Decisions.schema.ts`: `WhoChose` (`benjamin`, `orchestrator`) and `HowAsked` (`dialog`, `chat`,
  `delegated`), each a `LiteralKit`; `ChoiceKey`, the five key names as the decision spells them (`chose`, `asked`,
  `options`, `recommended`, `answer`); `ChoiceText`, text that is not blank (an option's label, a recommendation, an
  answer); `OfferedOptions`, a non-empty YAML list of them, each different; `Agreement` (`agree`, `against`,
  `unknown`); `Choice`, the five as one decision gives them, each an `Option`; `ChoiceFinding`, what the check says;
  `ChoiceRow`, one decision as the list reads it. Each has its `Encoded` written out and is generated in
  `Decisions.property.test.ts`. Each schema carries a `message`, so a refusal says "Expected benjamin or
  orchestrator", not the schema's identifier.
- Agreement in one function, beside its schema: `agreementOf` (`agree` when `answer` equals `recommended`, `against`
  when both are given and differ, an answer outside the options included, `unknown` when either is missing). The
  list calls it, and so will step 3.
- The rule, pure, `Choice.rules.ts`: `choiceOf` decodes each key by its own schema from the YAML the corpus reader
  gives, and `choiceFindings` says what one decision lacks or gets wrong, given whether it is new.
- The check, `Choice.check.ts`, the third rule of `docs check`, after the freeze: new is a decision file the branch
  can see that the merge base does not hold at that path (`git ls-tree`, using the freeze’s base even on Markdown-only branches). Every decision file is read for the shapes.
- The command: `bun run beep decisions list --against [packet...]` (`listAgainst` in `Decisions.task.ts`), a Boolean
  flag beside the existing packets argument, so `decisions list` without it prints what it printed before.

## The choices the decisions left to the build

Each follows from the recorded words; none is Benjamin's to make, so no decision file was added.

- **`chose`, `asked` or `answer` on an open decision is refused, not ignored** (`OpenCarries`). The decision says an
  open decision "carries `options` and `recommended` only"; an answer or a chooser on a question nobody has answered
  yet is a writer's slip, and ignoring it would let a wrong agreement be read once the state changes. This holds for
  every open decision, new or not, as a shape.
- **A new decision with `state: superseded` is held as an answered one** (all five). Under step 1's rules such a file
  can exist: a decision written on a branch and superseded whole by another decision of the same branch gets
  `state: superseded` from `decisions supersede`. It was answered first, as the freeze already reads a superseded
  decision.
- **`chose: orchestrator` goes with `asked: delegated`, both ways** (`Mismatched`). The first decision says `chose`
  is "Benjamin, or the orchestrator under delegation", and `delegated` says the question was not put to him.
- **The orchestrator's answer is one of the options** (`NotOffered` on `answer`). The second decision gives words
  outside the options to Benjamin alone ("Benjamin's own words when he answered outside the options"). Benjamin's
  own words are let through and read as against; the list says so: "(outside the options: Benjamin answered in his
  own words)".
- **`options` are each different.** `recommended` and `answer` name one of them, which two equal labels would not.
- **A decision `main` holds is never refused for lacking the fields**, and every field any decision carries is held
  to its shape; `recommended` (and an orchestrator's `answer`) is checked against `options` only when `options` is
  given. The freeze refuses any of the five keys added to a decision main holds as answered or superseded.
- **A decision `main` holds as open and answered on the branch is not new**, so it is not required to gain the
  fields, by the words "a decision `main` does not hold yet".
- **Where nothing can be compared the check decides as the freeze does**: no `main` or a shallow clone fails ("the
  who-chose fields could not be held against main ..."), and outside a git checkout only shapes are held. An unborn HEAD gets the shapes-only check only if main resolves and the checkout is not shallow. An empty git init has no main commit and fails.
- **The list**: with no packet it reads every decisions folder, as `decisions list` does; `decisions` names the root's
  own folder only with the flag. The plain list retains its original packet interpretation;
  a superseded decision counts as answered; an open one is counted and left out, having no answer yet.

## On the real tree

Before the rule was a refusal, what it found: no decision file in any of the three kinds of folder carries any of the
five keys in its frontmatter (`rg '^(chose|asked|options|recommended|answer):'` over the 664 decision files matches
one line, `chose:` in the body of `goals/schema-and-unions/decisions/2026-12-01-part-9f-keeps-the-config-sync-flags.md`,
which the YAML reader does not see), and this branch adds no decision file, so nothing new lacks them.

```text
docs:check OK  8 frozen logs are as they were frozen; 664 decision files are named and say their state; 7 entries of supersedes: are answered by superseded_by:
docs:check OK  the 0 decisions main holds as answered that this branch changes keep their words and values, but for repaired link targets, new keys, governs: and the marks of decisions supersede
docs:check OK  the 0 decisions main does not hold yet carry the who-chose fields; 0 decisions carry them, each in shape
```

`bun run beep decisions list --against explorations/knowledge-format` (the 40 files listed after it are cut here):

```text
explorations/knowledge-format/decisions/: 40 answered decisions, 0 taken against the recommendation, 40 it cannot tell, 0 agree; 0 open, not answered yet, left out
Taken against the recommendation (0):
Cannot tell, without the who-chose fields (40):
  explorations/knowledge-format/decisions/2026-12-03-a-carried-goal-names-ideal-architecture.md
  ...
Agree with the recommendation (0):
```

`bun run beep decisions list --against decisions`, the root's:

```text
decisions/: 87 answered decisions, 0 taken against the recommendation, 87 it cannot tell, 0 agree; 0 open, not answered yet, left out
```

Every folder: 664 answered, 664 it cannot tell. Counted apart: `git ls-files -co --exclude-standard` lists 664
Markdown files in a `decisions/` folder, 40 under `explorations/knowledge-format/decisions/` and 87 in the root's;
`rg -l '^state: open$'` finds none of them and `rg '^state: (answered|superseded)$'` all 664.

A trial on the real tree, not committed: a new
`explorations/knowledge-format/decisions/2026-12-04-trial-who-chose.md` with `state: answered` and none of the
fields failed `docs check` at line 5 ("a decision main does not hold yet lacks chose:, asked:, options:,
recommended: and answer:", then the example block and what each field holds). Given the five, with
`answer: "Neither: a table"` outside the options, it passed ("the 1 decisions main does not hold yet carry the
who-chose fields; 1 decisions carry them, each in shape"), and the list printed it as taken against:

```text
  explorations/knowledge-format/decisions/2026-12-04-trial-who-chose.md  Trial
      recommended: "Fields"; answer: "Neither: a table" (outside the options: Benjamin answered in his own words); chose: benjamin, asked: dialog
```

## The instructions

`CLAUDE.md` ("Decisions by dialog"), `explorations/README.md`, the grill-with-docs skill's `SKILL.md` and
`ADR-FORMAT.md` (the same files under `.claude/skills/grill-with-docs`, a link to it) say what a new decision
carries; the grilling skill links there when recording a resolution. `ADR-FORMAT.md` gives an answered and an open example. `AGENTS.md`, `docs/agents.md`, and the sub-agents under `.claude/agents/` do not describe a decision's frontmatter and are unchanged. `docs/laws.md`
has the law's entry, "A new decision says who chose", in name order, and `docs/commands.md` was regenerated.

## Review and rulings

Benjamin settled [backfill](../../../explorations/knowledge-format/decisions/2026-12-03-no-old-decision-is-given-the-who-chose-fields.md) and [questions with several answers](../../../explorations/knowledge-format/decisions/2026-12-03-a-question-with-several-answers-keeps-one-value.md). Frozen decisions keep their original fields. A question with several answers offers sets as labels, with one recommendation and one answer. The dialog suffix is omitted throughout.

The first count read line by line. Recounting the 666 bodies at `a7ab343ab`, joining whitespace and assigning each file to its first case-sensitive match, gave:

| Literal substring, in priority order | Files |
| --- | ---: |
| I chose; the agent recommended the same | 362 |
| I chose each; the agent recommended the same each time | 6 |
| the agent recommended the same | 34 |
| I chose against the recommendation | 2 |
| the orchestrator chose the recommendation | 12 |
| None | 250 |

The distinct-file union is 416. No labels were inferred from prose. The two new dialog decisions now put the knowledge-format packet at 40 unknown and two agree; the root remains at 87 unknown.

Review also corrected the packet selector, attribution of free text, YAML title rendering, malformed-state counts, example repairs, finding schemas and enforcement of fields on visible paths under linked folders. Tests cover the actual CLI flag and its original unflagged behavior.

## Second review

Git fixtures reproduced both link findings. Editing a file link's target changed an old decision from unknown to against. An unchanged folder link on main made its child appear new. The decisions check now requires regular decision files in real folders. Both list modes name skipped paths and exclude their targets from the counts. Fixtures cover file, folder and ancestor links introduced on main and on the branch. The tracked index and the tree of origin/main each contained zero decision file, folder or ancestor links.

The first acceptance criterion now names the five exceptions to adding a missing key. The open diagnostic test holds its own literal YAML example. The list fixture includes a superseded decision and checks its path in the unknown group and its contribution to the answered total.
