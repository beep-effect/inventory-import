---
type: History
title: "Step 1: the corpus reader and docs graph"
description: "What step 1 built (the corpus schemas, the reader, the Corpus service, bun run beep docs graph), what it printed on the real tree, how its counts were checked against an independent reader, and the time of a fresh run."
from: goals/documents-graph
---

# Step 1, 2026-12-03

**Landed.** `bun run beep docs graph` reads every Markdown file git would commit under `docs/`, `goals/`,
`explorations/` and the root `decisions/` as one corpus and prints the counts and the two lists. It fails nothing
and adds nothing to `docs check`. The code is in `packages/tooling/tool/cli/src/commands/Docs/`:

- `Corpus.schema.ts`, the data first: `CorpusFolder`; `Frontmatter`, a tagged union of `Absent`, `Mapping` (the
  fields as the YAML parser gave them, and the line of each top-level key), `NotMapping` (empty, one value or a list)
  and `Unparsed` (the line and the parser's reason); `Body`; `WrittenLink`; `LinkTarget` (`Document`, `File`,
  `Missing`, `External`, an anchor kept apart); `BodyLink`; `Document`; `Edge`, a tagged union with one case, `Body`;
  and `DocumentGraph`, the documents by path and the edges.
- `Corpus.service.ts`, the contract: `Corpus` with one member, `graph`, read once per layer (`Effect.cached`).
- `Corpus.rules.ts` and `Markdown.rules.ts`, the reading, pure: frontmatter through the `yaml` package's
  `parseDocument` (moved from the CLI's dev dependencies to its dependencies, since its source now imports it), and
  links taken as CommonMark takes them, outside fences, indented blocks, code spans and HTML comments.
- `Graph.task.ts`, the report: `GraphFinding` (`Counted`, `Unparsed`, `Missing`, `Unread`), every line to standard
  output.

What the later steps build on: a `Mapping`'s `fields` are unknown values, so step 4 decodes them with a schema per
type; its `keys` give a key's line for a finding; step 5 adds a case to `Edge` for a typed frontmatter link; a
question of step 8 is a function of `DocumentGraph`.

**On the real tree**, at `84c2bf75` (main, before this branch added a file), the run printed, with its 27 lines of
types shortened here:

```text
docs graph  997 documents in docs/, goals/, explorations/, decisions/ read as one corpus
docs graph  27 types; 4 documents name none
    Decision: 489
    History: 141
    ...
    note: 1
docs graph  5994 links outside code: 5675 to a file or folder that is there (5620 of them to a document), 0 to a path where nothing is, 319 outside the repository
docs graph  1 frontmatter blocks are no YAML mapping; 0 links name a path where nothing is
  frontmatter is no YAML mapping  explorations/ideal-architecture/DECISIONS.md:4  Nested mappings are not allowed in compact mappings
```

It exited 0. The one block is the frozen log the brief names; it is step 2's, by Benjamin's word, and was not
edited. No link has broken since pull request 799. The four documents that name no type are
`docs/reviewing/index.md` and `docs/standards/index.md` (no frontmatter), `docs/index.md` (frontmatter with no
`type`) and the frozen log.

**Checked against an independent count.** `git ls-files` of the four folders lists 997 Markdown files. A throwaway
reader outside the repository, PyYAML for the frontmatter and markdown-it-py (a CommonMark parser) for the links,
counted the same: 997 documents, 27 types, 4 with none, the same count for each type, 5,994 links of which 5,675 are
inside the repository (5,620 to a document), 319 outside it and none missing, and the one frontmatter block, on the
same file. The count of links of each of the 997 files is the same in both. Neither reader is committed.

**Time of a fresh run.** Eleven runs of `bun packages/tooling/tool/cli/src/bin.main.ts docs graph` on the
workstation, with a load average of about 67 on its 64 threads: median 629 ms, fastest 570 ms. The CLI's start with
the whole tree loaded and nothing read (`docs --help`), eleven runs at the same time: median 462 ms. Timed inside one
process: listing the files 16 ms, reading them 15 ms, parsing the frontmatter, taking and resolving the links and
building the graph 166 ms. The first version took code spans out a character at a time and was about a second slower; it now
jumps from one backtick, bracket or backslash to the next, and a block with no `[` or `<` is not read for links.

**What the reader does not read**, said in `Markdown.rules.ts`: a link written in HTML (`<a href>`), a bare address
with no angle brackets, and a reference definition whose destination is on the line after its label. An HTML block
(`<details>` and the like) is read as prose, so a link in one is counted, though CommonMark leaves it as HTML. An
image counts as a link. A link's target is checked to exist, not its anchor.

**The corpus is what git would commit**, not only what it tracks: a Markdown file written and not yet added is read
too (`--cached --others --exclude-standard`, less `--deleted`), as `PlanChanges.check.ts` lists the tree. The brief
says "every tracked document"; the difference is a file its author has not added yet, which this way they see in the
report before committing it. CI holds no such file, so on CI the two are the same. Step 2, which makes a finding
refuse, may narrow it to `--cached` if a refusal on an unadded file proves a nuisance.

## The review, 2026-12-03

A review of the step found these; each now has its fixture in `Corpus.test.ts`.

- **Code inside a block quote** was read as prose: a fence of tildes, or an indented block, after `>`. The reader now
  takes a line's quote markers off before placing it; a fence closes with its quote; a quoted paragraph's line written
  without its marker continues it.
- **An HTML comment across blank lines**: one opened at the start of a line now runs to its `-->`, blank lines and
  all, as CommonMark's HTML block does.
- **Reference links** are now taken, in their three forms, at the line of their definition (the first definition of a
  label wins), and an e-mail autolink is read as `mailto:`. The corpus has neither today.
- **A frontmatter key that is not text** (a list, a number, an alias) is a block that is no mapping, at its line,
  before the parser's `toJS` would turn it into text and print a warning on standard error.
- **A block that is no mapping** is named at the line its value is on, not always the line after `---`.
- **A link to the repository's root** (`/`, `../` from `docs/`) is a folder that is there, written `.`.
- **A document git lists that cannot be read** (a symbolic link to nothing, or to a folder) is listed with its reason,
  and the rest are read: the command no longer stops on it.
- **The schemas generate only valid values** (SF-7): every path is a `RootPath`, never empty; every line a `FileLine`,
  from 1, a frontmatter key's included; `Graph.task.ts` takes both from `Corpus.schema.ts`.
- **A long paragraph** of the shapes the corpus holds is read in time that grows with its length: the line of an offset is found by halving, each
  `[` is paired with its `]` in one pass, and a run of backticks no run as long closes is looked for once. A paragraph
  of 20,000 unclosed brackets and backticks took 794 ms and takes 13 ms.
- **The tests** now catch each of the reviewer's mutants that changes what the real tree prints (the `.md` filter,
  indented code only after a blank line, headings and table rows as blocks of their own, the block with only an
  autolink, the order of the types) and those that do not yet (the fence's length and info string, titles, nested
  brackets, an unclosed comment, the byte-order mark, CR LF, a query, a path written escaped). One mutant is
  equivalent: letting white space between a link's parts run across several line breaks changes nothing, since no
  block holds a blank line. A test asserts the YAML parser's reason is there, not its words.

On the real tree the run printed, after these, the same lines as before them (998 documents, 27 types, 5,995 links,
none missing, the one frozen log). Timed again with a load average near 90: `docs graph` median 689 ms over eleven
runs (fastest 637), `docs --help` median 280 ms.

**Not verified.** The time on CI's machines, and the time inside `docs check`, which this step does not touch.
`bun run check:changed` runs the whole tree here (the lockfile changed). Its first run had three hook tests
(`HookCommand`, `PrHook`, `PushHook`) time out at 30 s under a load average near 75; they passed alone, and the
second run passed all 210 tasks. That was the first commit's. For the fix commit (`56624f15`) `check:changed` ran
209 of 210: `Release.test.ts` timed out at 30 s under a load average near 140 and passed alone.

## The second review, 2026-12-03

- **A link's destination and title were read again as prose** after the link was taken, so an address in a title or
  in angle brackets counted twice, and the outer link of `[a [b](c)](d)` was counted though CommonMark takes only the
  inner one. The reader now reads past a link to its `)`, and a link whose text holds a link is no link (an image may
  hold one). With no label list to search, a body of many reference links is no longer read in time that grows with
  its square; a run of `[a](` with no `)` after it is not read to its end once a bracket either (20,000 of them took
  1,807 ms and take 9 ms). Brackets more than 32 deep inside a link's text are read as text, so 20,000 nested
  brackets no longer run the stack out. One shape is still read in time that grows with its square: a long run with
  no white space of parentheses opened after many links' texts and never closed before a last `)`. Nothing in the
  corpus comes near it.
- **A mapping the parser could not give values for** (too many aliases) was said to be empty; it is now named with
  the parser's reason.
- **A `type` that is empty or white space** named a type with no name; it now names none, and a type is a
  `NonEmptyString` in `Document` and in `TypeCount`.
- **A destination from `//`** is an address outside the repository, not a path from the root.
- **A count of one** is said as one: "1 frontmatter block is", "1 link names".
- **The tests** now kill the reviewers' surviving mutants: `docs graph` lists a block that is one value, a list or
  empty; a link to a file that is no document is counted apart from one to a document; a comment closed on its own
  line; an escaped backtick; a `type` that is not text; an edge's anchor; a comment in a quote; a tab; an angle
  destination across a line; an unclosed title; a fence with white space after it; `a.md#`.
- `blockOf` is a `Data.TaggedEnum` (`None`, `Unclosed`, `Closed`), not an option inside an option. `proseBlocks`,
  `withoutCode` and `linksOfBlock` are no longer exported: nothing outside `Markdown.rules.ts` used them. `labelOf`
  keeps its `Str.trim` and `Str.toLowerCase`: it reads raw Markdown source, the parse itself, which its comment says.
- **Left to step 2**: whether the corpus is what git tracks (`--cached`) or what it would commit, as now. It matters
  once a finding refuses.

On the real tree the run printed the same counts as before (998 documents, 27 types, 4 with none, 5,995 links:
5,676 inside, 5,621 to a document, 319 outside, none missing) and, now in the singular, "1 frontmatter block is no
YAML mapping", on `explorations/ideal-architecture/DECISIONS.md:4`. It exited 0. `bun run check:changed` for this round passed all
210 tasks (its first run stopped on `dual:check`, a function of three values, now one options value).
