---
type: History
title: "Step 2: who chose, as five fields on a new decision, and the list of those taken against"
description: "What step 2 built (the five who-chose fields as schemas, the rule that a decision main does not hold yet carries them, agreement computed in one function, decisions list --against), the choices the recorded decisions left to the build, what it printed on the real tree, and the backfill question handed to Benjamin."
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
  changed (`againstMain`, the freeze's comparison, a branch of Markdown alone included) that the commit where it left
  `main` does not hold (`git cat-file -e <base>:<file>` fails). Every decision file is read for the shapes.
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
  given, so an old decision may gain some of the fields, as the freeze lets a key `main` lacks be added.
- **A decision `main` holds as open and answered on the branch is not new**, so it is not required to gain the
  fields, by the words "a decision `main` does not hold yet".
- **Where nothing can be compared the check decides as the freeze does**: no `main` or a shallow clone fails ("the
  who-chose fields could not be held against main ..."), and outside a git checkout or before a first commit no
  decision is new and only the shapes are held.
- **The list**: with no packet it reads every decisions folder, as `decisions list` does; `decisions` names the root's
  own folder (it did not before, for the plain list either: `decisions list decisions` printed "No decision files.");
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
carries; `ADR-FORMAT.md` gives an answered and an open example. `AGENTS.md`, `docs/agents.md`, the grilling skill
and the sub-agents under `.claude/agents/` do not describe a decision's frontmatter and are unchanged. `docs/laws.md`
has the law's entry, "A new decision says who chose", in name order, and `docs/commands.md` was regenerated.

## Not built, and handed up

- **Backfill.** Nothing is backfilled. Whether the decisions whose body states agreement in a fixed sentence gain the
  fields by a command is Benjamin's (the step's hand-back carries the counts per spelling).
- **A question with several answers.** Research 06 names a multi-select decision taken partly against the
  recommendation; the fields as decided hold one `recommended` and one `answer`, so such a decision reads as against
  unless the two texts are equal. Handed up.
