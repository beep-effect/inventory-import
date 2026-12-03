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
- `Graph.task.ts`, the report: `GraphFinding` (`Counted`, `Unparsed`, `Missing`), every line to standard output.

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

**What the reader does not read**, said in `Markdown.rules.ts`: a reference link (`[text][label]`, none in the
corpus today), a link written in HTML (`<a href>`) and a bare address with no angle brackets. An image counts as a
link. A link's target is checked to exist, not its anchor.

**Not verified.** The time on CI's machines, and the time inside `docs check`, which this step does not touch.
`bun run check:changed` runs the whole tree here (the lockfile changed). Its first run had three hook tests
(`HookCommand`, `PrHook`, `PushHook`) time out at 30 s under a load average near 75; they passed alone, and the
second run passed all 210 tasks.
