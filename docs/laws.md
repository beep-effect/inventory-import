---
type: Standard
title: "What the type-check and the laws enforce"
description: "The one compiler profile, its one recorded exception, and what fails `bun run check`: absence and defaults, optional properties, indexing, assertions, typed failures, Workers, numbers, Effect 4 only and Effect's collections."
---

# What the type-check and the laws enforce

Moved here from `CLAUDE.md` word for word on 2026-11-26 (goals/focus-and-friction, step 4); `CLAUDE.md` keeps a line that links each section.

Each law's command and what it refuses are in [Commands](commands.md), the table of the laws of `bun run check`,
whose row for a law is written beside the law's command (`docs/standards/commands-only.md`). What another project can
take of each law and each standard, its reach, is a column of [the map](map.md#laws).

At the edit, defaults, shapes and idioms include the six [by-file laws](../goals/back-pressure/history/2026-12-17-step-2-laws-at-the-edit.md).
The hook targets 5 seconds and 1 GiB at the 95th percentile per digest. Where a machine runs the
[shared type server](agents.md#when-a-check-refuses), the hook also refuses TypeScript errors in the saved file. CI still
checks the full project. The orchestrator's minute timer sends the failing lines
to the [owning session](agents.md#when-a-check-refuses).

The documentation check reads the root and workspace READMEs against the
[README standard](standards/new-packages.md#write-the-guide-with-the-package). Run `bun run beep docs check`
to see the failing path and repair. Reviewers check that examples and boundaries reflect real use.

The Fallow pull-request audit fails newly introduced functions above 7 cyclomatic or 10 cognitive complexity.
The limit applies to each function, including individual tagged-union handlers. A clone group the pull request
introduces fails the same audit, and `bun run beep laws clones` (part of `bun run check` and of CI's laws) fails on any
clone group `fallow duplication` finds in the repository: consolidate it, or, where a trace shows the copies must stay apart,
give it a reasoned `duplication.ignoredClones` entry in `.fallowrc.jsonc`. The night lists each pair of similar
functions that has no verdict in `.fallow-similar-code-verdicts/`, one file for each verdict named by its candidate id,
in its run's summary (`bun run beep ci similar-code --report`). That list blocks no pull request and turns no night red.
To look at one change, run `bun run beep ci similar-code-scan <base> <dir>` and then `bun run beep ci similar-code <dir>`. CRAP scores remain review findings. The
[Fallow goal](../goals/fallow-burndown/SPEC.md) records the thresholds and exceptions.

## What the type-check enforces

The workspace shares the compiler and Effect diagnostics profile in `tsconfig.base.json`. The pinned Effect
compiler's schema supplies the rule inventory. The shared profile declares every current rule and gives errors to
all but the five documented settings for API stability and competing import styles. Every TypeScript project with
sources inherits the profile with its diagnostics enabled and its override list empty.

`bun run beep laws configs` type-checks the root configuration, scratchpad and agent skill projects and runs
Effect diagnostics for every project but the tests'; `bun run beep laws configs --tests` runs them for the tests'
projects, every `tsconfig.test.json`. They are two tasks, `configs:check` and `configs-tests:check`, and a project's
file name alone puts it in one of them. Together they compare the files each project actually checked with the TypeScript paths visible to Git, including
scratch experiments, agent skill scripts, tests and new packages: the tests' half answers for each file a project of
the tests names, and the other half for every other file, so a file no project checks is refused by one of the two. Each half also keeps the browser's DOM library out of the
Workers' projects ("A Worker's project loads no DOM library it does not declare", below). The CI root laws run both on every change, including
a change to a project file alone. Add a project with a relative `extends` path to the shared profile or an existing
project that already inherits it when adding TypeScript in a new folder.

Stage D, every rule off for the vendored components and hooks (`packages/foundation/ui-system/ui/src/components`,
`packages/foundation/ui-system/ui/src/hooks`), ended on 2026-11-30 (Benjamin,
`explorations/ideal-architecture/decisions/2026-11-30-the-vendored-kit-passes-every-effect-rule.md`): its 2,170
findings were fixed, and `@inventory/ui` extends the root profile like every other package.

Stage C, the screens' own code with `preferEffectArray`, `preferEffectString`, `preferEffectRecord` and
`missingPipeableSignature` off and counted against ceilings, ended on 2026-11-29 (Benjamin, "native array and string
methods" in `explorations/ideal-architecture/DECISIONS.md`): its findings were fixed and the packages extend the root
profile. No package keeps a `tsconfig.base.json` or a `strict-ceiling.json` of its own any more. Server, api, domain,
test and screen code have no exception at all, and neither has the vendored kit: it passes the full profile, its
copied tests included, with no override.

**What fails the check.** Write to these from the start (in name order, which `docs:check` holds):

- **A comment is never drawn as text.** `react/jsx-no-comment-textnodes` is an error in `.oxlintrc.web.jsonc` and,
  for the vendored kit, in `.oxlintrc.shadcn.jsonc`. A `/* ... */` between two tags without braces is words on the
  screen. Write `{/* ... */}`.
- **A confirmation is a decision** (`docs:check`, `explorations/knowledge-format/decisions/2026-12-03-a-confirmation-is-a-decision-with-confirms.md`):
  Benjamin records his confirmation in a new answered decision. Its `confirms:` lists distinct whole delegated
  decisions by quoted path without `.md`. Older decisions without choice fields can be confirmed. The earlier files
  stay intact. `bun run beep decisions list --unconfirmed [packet...]` prints outstanding choices, then each confirmed choice and the file that confirms it. A whole supersession retires the confirmation and its file remains visible as a former witness. A partial supersession keeps the confirmation active. Confirmed files without chooser fields and legacy prose appear separately.
- **A decision is frozen once answered** (Benjamin, 2026-12-03,
  `explorations/knowledge-format/decisions/2026-12-03-a-decision-is-frozen-once-answered.md`; goals/decisions-frozen,
  step 1; `docs:check`): on a branch, a decision file `main` holds as answered (or superseded), in the root's
  `decisions/`, an exploration's or a goal's, keeps its body and every value of its frontmatter as `main` has them,
  compared with where the branch left `main` as the plan law is, on a branch of Markdown alone too. Four edits pass:
  a key outside `confirms:` and the who-chose fields that `main` lacks added, `governs:` changed, added or taken away (it follows the code that cites the decision:
  `explorations/knowledge-format/decisions/2026-12-03-the-freeze-skips-governs.md`), a link's destination changed (its
  text and every other character kept; an autolink's address is its text, and stays), and the marks
  `bun run beep decisions supersede` writes. An answered or superseded file may move when exactly one new decision
  file matches under those same rules, that file matches only one missing decision, and every link to it resolves
  ([the rename decision](../explorations/documentation/decisions/2026-12-03-a-frozen-decision-may-be-renamed-with-its-words-unchanged.md)).
  The who-chose law counts that unique new path as held by `main`.
  A change of mind is a new decision whose `supersedes:` lists what it
  replaces by identifier, its path without `.md`, a part after `#` (`decisions/2026-11-29-a#the second clause`); each
  entry must name a decision file other than its own, and no ring of decisions may each supersede the next whole;
  a decision whose state is `open` supersedes nothing (its `supersedes:` is refused, and the command marks nothing for
  it: `explorations/knowledge-format/decisions/2026-12-03-an-open-decision-supersedes-nothing.md`);
  the command writes the answering entry into the old file's `superseded_by:`,
  with `state: superseded` only when the whole is replaced. The check holds the pair equal both ways, and
  `state: superseded` exactly where a mark names the whole, so `rg '^superseded_by:'` finds every superseded decision.
  The one value written before the freeze that would be refused now, the sentence under `supersedes:` in
  `explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md`, stays, named with its day in `legacyValues`
  (`Decisions/Decisions.data.ts`); adding one is Benjamin's decision. The frozen logs
  stay held by their hash. Its tests are `packages/tooling/tool/cli/test/DecisionsFrozen.test.ts`, the nine edits
  made to decisions on `main` after they landed among them.
- **A decision's file name is the only one of its name** (Benjamin, 2026-12-03, "Unique file names (Recommended)",
  explorations/documentation/decisions/2026-12-03-decision-file-names-are-unique-across-the-repository.md;
  `docs:check`, `Decisions/Decisions.check.ts`): no two files of the `decisions/` folders under `explorations/`,
  `goals/` and the root `decisions/` share a slug, the file name without its date, so a `decision: <slug>` pointer
  (under "Comments carry the why") names one file; both laws read the slug by one rule, `slugOfFile`. A pointer
  qualified by its packet was rejected. Each refusal names the slug and every file that has it. Give each its
  packet's name in the slug (`2026-12-03-the-documentation-brief-matches.md`) with `git mv`, and follow every link to
  it. The law has no ledger: ten of the eleven files that shared a slug on 2026-12-03 were renamed so, the eleventh
  (agent-metrics' brief) keeping a slug now its own, and it starts at none.
- **A defect is named at its place** (decided for Benjamin by the orchestrator, 2026-12-01;
  `docs/standards/errors.md`; goals/reference-grade, step 6): no `Effect.orDie` or `Effect.orDieWith` in any code file
  under `apps/` and `packages/` that is not a test (`or-die:check`, `bun run beep laws or-die`). A failure a person can
  meet is a typed failure the screen words; one right code or a good deploy rules out is caught by its tag and answered
  with `Effect.die(Invariant.make({ message }))`, which `die:check` reads. The law reads the syntax tree, so the words
  in a comment or a string are no place; the kit's hashed files and every test are left out. What it does not see is
  in the header of `Laws/internal/orDieCode.ts`. Its ledger (`ledgers/or-die.json`, in each package) held 158 places
  in 56 files on 2026-12-01, compared with main's as the bans' ledgers are, and only falls.
- **A document names its type, and an index or a log keeps the format's rule** (Benjamin, 2026-12-03,
  explorations/knowledge-format/decisions/2026-12-03-the-bundles-move-to-okf-0-3-with-plain-key-names.md;
  goals/documents-graph, step 3; `docs:check`): every Markdown file git would commit under `docs/`, `goals/`,
  `explorations/` and the root `decisions/`, each folder an Open Knowledge Format 0.3 bundle, opens with frontmatter
  whose `type` is words, fenced by lines that are exactly `---`. An `index.md` or a `log.md`, which the format
  reserves, needs no `type`: an `index.md` has a section under a heading and frontmatter only at its folder's root,
  where it may hold `okf_version: "0.3"`, `title`, `description`, `license` and keys of our own, never a key the
  format gives a concept; a `log.md` has no frontmatter, and its level-two headings are days written `YYYY-MM-DD`,
  newest first. Each of the four folders has a root `index.md` that declares `okf_version: "0.3"`
  (explorations/knowledge-format/decisions/2026-12-03-each-folder-has-a-short-fixed-root-index.md); a folder without
  one is refused. Each refusal names the file and the line. The format leaves an unknown type, key or status to its
  readers; the law below holds them. The check is TypeScript and runs no Bash.
- **A document's frontmatter decodes with the schema of its type, one of sixteen** (Benjamin, 2026-12-03,
  explorations/knowledge-format/decisions/2026-12-03-fifteen-document-types.md and
  2026-12-03-a-type-carries-what-its-files-carry-today.md; goals/documents-graph, step 4; `docs:check`): every document
  of the four folders but a reserved `index.md` or `log.md` names in `type` one of `Decision`, `History`, `Reference`,
  `Research`, `Plan`, `Goal`, `Standard`, `Brief`, `Exploration`, `Capture`, `Decisions`, `Index`, `Guide`, `Note`,
  `Glossary` and `Term`, and its frontmatter decodes with that type's Effect Schema (`DocumentFrontmatter`, in
  `Docs/DocumentType.schema.ts`): a key the type does not declare, a key it requires missing, and a value of the wrong
  shape (a goal's `status` not `active`, `done` or `dropped`; an exploration's `status` not `active`, `parked`,
  `graduated` or `dropped`, or its `stage` not `capture`, `research`, `shape` or `graduated`; a standard's or a
  guide's `status` not `draft`, `stable` or `deprecated`; `tags` not a list; `generated` not a writer and a time) are
  each refused with the file, the line of the key and what the type allows. The schemas are the one source of those
  words: `goals/README.md` and `explorations/README.md` name them in backticks after the key, and a README whose words
  differ is refused. A new type is a schema and Benjamin's word; `bun run beep docs retype` rewrites the `type:` line of
  the documents of some types to another.
- **A document's frontmatter is a YAML mapping, and its links lead somewhere** (Benjamin, 2026-12-03,
  explorations/knowledge-format/decisions/2026-12-03-the-bundles-move-to-okf-0-3-with-plain-key-names.md;
  goals/documents-graph, step 2; `docs:check`): every Markdown file git would commit under `docs/`, `goals/`,
  `explorations/` and the root `decisions/` has frontmatter that YAML reads as a mapping whose keys are text, or no
  frontmatter block at all (a `---` on the first line that no later `---` line closes is a block, and refused), and
  no link of its body outside code (a fence, an indented block, a code span, a comment) names a path where git holds nothing (a file git ignores is nothing, as on CI). Each refusal names the file and the
  line; `bun run beep docs graph` prints the same lists and fails nothing. A link's anchor is not checked, nor a link
  written as an HTML tag; a Markdown link inside an HTML block is checked, though GitHub shows it as text.
- **A document's link fields resolve to the kinds they take**. `bun run beep docs check` resolves a goal or
  exploration by kind and slug, a decision by its path without the extension, and a numbered plan step by its
  unique first-cell number in the first numbered steps table outside code fences. Only a goal carries `from`, naming its exploration. Its optional `carriedFrom` names the goal it continues. A reference or note may name a goal or exploration in `about`. An origin inherited unchanged from main may await `bun run beep docs migrate-origins --write`. An exploration’s goals are printed from their forward links by `bun run beep docs links explorations/<slug>`. A hand-written `goals` field or Goals table is refused. Both supersession
  fields take decisions. A decision’s optional `decides` field takes one goal, numbered step or exploration.
  An active goal’s SPEC or PLAN citing a superseded decision fails the documents check with the citation line.
  A term lives at `docs/terms/<slug>.md`; its `broader` field names another term by
  `terms/<slug>`.
  All non-Term types may list glossary identifiers in `terms`. Together with `broader`, these are
  the incoming references counted by `docs links terms/<slug>` and the unused-term inventory.
  The graph prints counts and gives each unresolved value with its file, line and allowed
  kinds. The frozen prose value of `supersedes` stays a finding. Code declarations under `governs` belong to the
  decision-pointers law.
- **A generated glossary matches its term files.** Run
  `bun run beep docs glossary --write` after changing a term. The migration command accepts the reviewed
  hand-written glossary and preserves each entry’s label, definition, section and mistake. A term defines itself
  with `description` or cites an exact ERP entry name with `vocabulary`. The glossary reads the cited definition from
  `bun run beep ontology definitions`.
- **A ledger law that judges one file at a time checks the changed files against main's ledger**
  ([check-selection](../goals/check-selection/SPEC.md), step 3c; Benjamin, 2026-12-06,
  explorations/check-selection/decisions/2026-12-06-a-file-law-checks-changed-files-against-mains-ledger.md): in
  `ledger-laws:check`, a law on `ByFileLaw` (`packages/tooling/tool/cli/src/commands/Check/LawsByFile.schema.ts`)
  reads only the files changed since the commit its ledger is compared with (where the branch left main; on a push,
  `LEDGER_BASE`), holds each as the whole run holds it, a number that fell included, and compares the ledger's lines
  for those files, a deleted or moved file among them, with main's. It runs whole when the change touches anything
  else it reads: its ledger, the CLI's code or a workspace the CLI imports, a `package.json`, a `.gitignore`, a kit's
  `vendor.json` or `bun.lock` (`LawsByFile.rules.ts`), or when no base can be read (no main, a shallow checkout). The
  verdict line says which, and why. `bun run beep check ledger-laws --mode whole` runs every law whole. Seven laws
  have the mode (`FileLaw`: the listed laws whose ledger is compared with main's); the other eighteen read across files
  or have a shape of their own, and run whole. A law joins `ByFileLaw` only after `bun run beep check by-file`
  ran it both ways on recent merges into main and found no differing verdict; the counts are kept in
  `packages/tooling/tool/cli/by-file-comparisons.json`, and `packages/tooling/tool/cli/test/LawsByFile.test.ts` holds
  the list to them: a law joins on the latest 50 merges, run by file at least once where main passed it before the
  merge, with no verdict that differs there; a difference where main already failed the law is kept and does not count
  (Benjamin, 2026-12-09,
  explorations/check-selection/decisions/2026-12-09-a-by-file-difference-counts-only-where-main-passed-the-law.md and
  explorations/check-selection/decisions/2026-12-09-the-both-ways-comparison-covers-the-latest-fifty-merges.md). All
  seven are on it (goals/check-selection/history/2026-12-09-step-3c-laws-by-file.md). While main fails a law, the
  by-file run passes a change that adds nothing wrong, which the whole run refuses: a red main is found only by a whole
  run (`--mode whole`), and until step 1's nightly run exists nothing runs one on a schedule.
- **A literal member and a tag are PascalCase** (Benjamin, 2026-12-03, "Law + trait";
  `docs/standards/schema-first.md`, SF-12; goals/pascal-case-literals, step 4): in any code file under `apps/` and
  `packages/`, tests included, every string member of a `LiteralKit`, `S.Literals` or `S.Literal`, every tag of
  `S.tag`, `S.tagDefaultOmit`, `S.TaggedStruct`, `S.TaggedClass`, `S.TaggedError`, `Data.TaggedError` or
  `Data.TaggedClass`, and every key of an `S.TaggedUnion` or a `Data.TaggedEnum` type literal is PascalCase: a capital,
  then letters and digits, each word cased as one, an acronym too, so `HTTPError` and `CSV` are refused as surely as
  `sign-in` (the empty string is never refused) (`bun run beep laws literal-case`). Each refusal names the file and
  line, the member and the word to write (`sign-in` is `SignIn`, `HTTPError` is `HttpError`). A word a third party
  defines or reads as written, or one a decision keeps, carries the mark `// literal-case: <why>` on the line directly
  above the call, or above the nearest statement, property, class field or array element that holds it; one mark keeps
  one call, never a call inside it or a second call on its line; a mark with no why is refused. `S`, `Data` and
  `LiteralKit` are known by the file's own imports. The law reads the syntax tree; the vendored ui components and
  hooks, a package with a `vendor.json` and the kit's hashed files are left out. What it does not see (a plain
  TypeScript union, a computed member, a member spread from another kit's `.literals`, a `Data.TaggedEnum` built
  through a type alias) is in the header of `Laws/internal/literalCaseCode.ts`, and is the trait
  `literals-are-pascal-case`'s to judge. The `literal-case:check` task runs in `bun run check` without a ledger.
- **A new decision says who chose** (Benjamin, 2026-12-03,
  `explorations/knowledge-format/decisions/2026-12-03-who-chose-is-fields-on-a-new-decision.md` and
  `2026-12-03-the-who-chose-fields.md`; goals/decisions-frozen, step 2; `docs:check`): a decision file `main` does not
  hold yet, by the comparison the freeze makes (a branch of Markdown alone included), carries five frontmatter fields
  once answered or superseded: `chose` (`benjamin`, or `orchestrator` under delegation), `asked` (`dialog`, `chat` or
  `delegated`), `options` (a YAML list of the labels offered, each different), `recommended` (one of them) and
  `answer` (one of them, or Benjamin's own words outside the options; the orchestrator's answer is always one of
  them). An open one carries `options` and `recommended`, and `chose`, `asked` or `answer` on it is refused.
  `chose: orchestrator` goes with `asked: delegated` and nothing else. A decision `main` holds is never refused for
  lacking them, including after a move the freeze recognises. A copy whose original remains is new and must carry
  the required fields. Every choice field present must have the same shape. Omit the
  dialog’s ` (Recommended)` suffix from every stored label. For a question with several answers, offer the sets as
  labels (for example, “All four” and “The first three”) and write one label each in `recommended` and `answer`. A
  decision that `main` holds as answered or superseded cannot gain any of these fields. One that `main` holds as open
  may gain them when answered; any supplied fields must be valid. Each refusal
  names the file and the line and prints the fields to write. Agreement is computed (`agreementOf`): `agree`,
  `against`, or `unknown` for a decision without them, and `bun run beep decisions list --against <packet>` prints the
  decisions taken against the recommendation, then those it cannot tell, then those that agree. Its tests are
  `packages/tooling/tool/cli/test/DecisionsChoice.test.ts`.
- **A test's task reads every file its tests read in another workspace** (`test-reads:check`,
  `bun run beep laws test-reads`; [check-relevance](../goals/check-relevance/SPEC.md)): the plan of a pull request and
  turbo's cache both go by what a task declares, so a test that reads an undeclared file is left out, or replayed, when
  that file changes. From the tests each `test`, `test:slow`, `prove`, `verify` and `fold` task runs, the law follows the
  relative imports and takes every tracked file they import or name outside the workspace: `new URL("../a",
  import.meta.url)`, `import.meta.glob("../a/*")`, or a path given with `import.meta.dirname`. Each must be read by the
  task or by one it waits for. A folder named stands for every file under it. It also holds each file a package exports
  from outside `src`, a fixture in its `test` folder for one, to that package's `transit`, which its dependants' tasks
  wait for. It does not see a path written from the root or built in another way, a file read by a command the test
  starts (`bun run beep`), or a config's reads: declare those by hand. Its tests are
  `packages/tooling/tool/cli/test/TestReads.test.ts`.
- **A typed value is decoded or proved** (Benjamin, 2026-11-30 and 2026-12-01; `docs/standards/schema-first.md`,
  SF-11; goals/reference-grade, step 5): no property named `disableChecks` outside a schema's decode, that is the
  `decode` of `S.decodeTo`, `S.decode` or a `SchemaTransformation`, in any code file under `apps/` and `packages/`
  that is not a test (`unchecked:check`, `bun run beep laws unchecked`). The law reads the syntax tree, so the word in
  a comment or a string is no place; the kit's hashed files and every test are left out. What it does not see is in
  the header of `Laws/internal/uncheckedCode.ts`. Its ledger (`ledgers/unchecked.json`, in each package) held 214
  places in 67 files on 2026-12-01, compared with main's as the bans' ledgers are, and only falls.
- **A union is told apart by its own match** (Benjamin, 2026-11-30, "unions:check holds SF-6 and the census closes
  the rest"; `docs/standards/schema-first.md`, SF-6; goals/schema-and-unions, step 3): in any code file under `apps/`
  and `packages/` that is not a test, no discriminator (`kind`,
  `type`, `status`, `state`, `mode`, `variant`, `step`, `outcome`) compared by hand with a word some schema declares
  (`LiteralKit`, `S.Literal`, `S.Literals`, `S.tag`, `S.TaggedStruct`'s tag), and no `S.Union` with a struct or class
  member that no `S.toTaggedUnion` closes (`unions:check`, `bun run beep laws unions`). The law reads the syntax tree;
  tests, the vendored ui components and hooks and the kit's hashed files are left out. What it does not see is in the
  header of `Laws/internal/unionsCode.ts`. Its ledger (`ledgers/unions.json`, in each package) held 229 places in 88
  files on 2026-12-01, and 164 in 75 once step 4 had cleared review's. It is compared with main's as the bans' ledgers are, and only falls: each package's lane takes its
  lines off. A hidden sum and a sentinel are no parser's: the census of goals/schema-and-unions holds them.
- **A Worker's project loads no DOM library it does not declare** (`configs:check`, `bun run beep laws configs`, and
  `configs-tests:check`, `bun run beep laws configs --tests`, for a project of the tests). A
  dependency's typing that opens with `/// <reference lib="dom" />` gives the whole project the browser's globals,
  whatever its `lib` says, so `document` passes the type-check and fails when the Worker runs. The law lists what each
  project compiles: one that reads `@cloudflare/workers-types` and loads `lib.dom.d.ts` is refused, with the project and
  the file that asks for it, unless its own `lib` declares DOM (the app's CLI and web tests do). A new Worker needs no
  registration. A test runner's `vitest.config.ts` brings the DOM in through jsdom's typings, so a Worker's is compiled by
  `tsconfig.config.json`, the one project exempted by name: Node runs its files and no Worker is bundled from them. A
  project that never reads the Workers' typings is not judged, a package's own included, until a Worker compiles it.
- **Absence, starting values and clean-ups are a schema's, never the code's** (`docs/standards/schema-first.md`, SF-3
  to SF-5). A value that may be missing is an `Option`, decoded where it enters (`S.OptionFromOptionalKey`,
  `S.OptionFromNullOr`, `S.OptionFromNullishOr`); a starting value is on the field (`S.withConstructorDefault`,
  `S.withDecodingDefaultTypeKey`); a trim or a change of case is a transformation (`S.decodeTo` with
  `SchemaTransformation` or `SchemaGetter`). A handler gets the type it works with from one decode at its boundary
  and trusts it after that line. So our own code writes no `??`, no `||` before a value, no `getOrElse` and no `O.match` whose `onSome` gives its value back, no comparison with `null` or `undefined`, no
  `O.getOrUndefined` or `O.getOrNull`, no `.trim()`, `Str.trim`, `toLowerCase` or `toUpperCase` outside a schema, and
  in a `.ts` file no default on a parameter or a destructured name (`(n = 0) =>`). Two things stay on purpose
  (Benjamin, 2026-11-23). A React component's optional prop stays `?:` and takes its default in the destructuring
  (`{ size = "sm" }`), never with `??` in the body. A strict `=== undefined` or `!== undefined`
  comparison on that component's own props in `.tsx` may distinguish omission from explicit null; `Option` is for data that came through a schema. And a cell of a
  file the person reviews keeps its reader: its trim or change of case is a proposal shown as before and after, so
  code that reads a cell lives in a file the law names (`exemptions` in `Laws/Defaults.check.ts`, each with its
  kinds and its reason) and nowhere else. Adding a file to that list is Benjamin's decision.
  `bun run check` counts them in every src and test folder against `defaults-baseline.json` (`defaults:check`): a file
  may hold what the baseline names for it and no more, a file it does not name holds none, and the numbers only fall
  (`bun run beep laws defaults --write` lowers them, never raises): over the whole tree the baseline is compared with
  main's, as the bans' ledgers are, so a count raised or a file added in the same commit is refused. In a Claude Code session the same law reads each
  file as it is edited and names the new line and what to write (`bun run beep hook edit`, called from `.claude/settings.json`
  after every Edit, Write and MultiEdit). Claude Code starts every hook of one event at once, so the four hooks before
  it (`laws format-hook` and `hook defaults`, `hook shapes` and `hook idioms`) ran together, the formatter writing the
  file while the laws read it. `hook edit` reads the file once and, for a code file, applies the safe fixes (the laws
  of `safeFixSpecs` in `Fix/SafeFixes.data.ts`, as `lint:fix` applies them) and then the imports law's repair of
  Effect imports, never its path repair, which can point an import at another module. The fixing is given 5 seconds,
  which bounds building the fixes and the repair but cannot cut a fix's pass short; the record shows how long it
  took. A fix that stops, fixing that does not settle, text that no longer parses, the bound passing or any failure
  of the fixing keep the text it read, so the file is formatted only; a law's
  fix leaves a file that law's ledger holds places for, which the sweep that lowers the ledger fixes. The hook never
  runs `sort-imports`, `type-imports` or anything that needs the type program. It then formats the text, writes it
  once, only while the file still holds what it read, and runs the three hooks' laws on what it wrote, in that order,
  within what is left of 15 seconds: their refusals on standard error with exit 2, then the notice, then the idioms
  hint; or the notice and the hint with exit 0. The notice is said only when the write held more than formatting:
  "The hook changed this file after your edit: it applied the safe fixes of hazards (1 place), repaired its imports,
  and formatted it. The file on disk now differs from what you wrote, so read it before your next edit." The caller
  appends one line per file to `beep/edit-hook.ndjson` in the git common dir (`git rev-parse --git-common-dir`), shared by every
  worktree of the clone and moved to `edit-hook.1.ndjson` past 2 MiB: the time, the file's ending, how the call and
  the fixing ended, the passes, each law's places fixed (`fixed`) and the lines its
  refusal said (`refusedLines`, headings included: the judging laws hand out rendered lines, not places), the
  milliseconds of the fixing and of the call (`ms.total`), the harness (`harness`: `BEEP_EDIT_HARNESS`, or
  `claude-code` when that is unset) and the original file size (`fileBytes`, before fixes or formatting) when read.
  When `/proc/self/status` is available, `startRss` is resident memory on entry to the hook and `peak` is the
  process high-water mark through this file, both in bytes. Files in a batch share the start reading and a later
  peak can reflect an earlier file. A relay pairs the larger peak with its process's start reading. Older lines
  leave missing measurements absent. The record contains no path, file name or code.

  The idioms pass also runs the laws on check-selection’s by-file list. `literal-aliases` checks string unions and
  `readonly` checks properties. `option-identity` checks identity matches outside the defaults law’s scope.
  `test-asserts` and `test-bodies` read only tests. `unrun-examples` checks example fences in doc comments, with
  an allowance for `ts check` and none for `ts broken`. They share the edited file’s syntax tree. `tags`, which has no
  ledger, runs last on the same files CI reads and refuses a `_tag` compared or built by hand. The hook reads
  the relevant package ledger at the merge base with main once per batch, so raising a local count cannot silence
  a refusal. `bun run beep laws late-checks` names any law missing from the edit stage and prints the entry to add.

  When a second worktree judges the file, its hook returns counts to the caller. The caller records
  the larger of the two process peaks and times delivery from the start of the batch through its own
  reply. A refusal beyond Cursor’s limit still counts, with delivery unknown. An older checkout can
  still append its own line. Exclude mixed versions from timing comparisons and never pair lines by
  timestamp. Read the record with `jq`:
  `jq -c 'select(.outcome == "Refused")'` for the refusals,
  `jq -s 'map(.laws[]) | group_by(.law) | map({law: .[0].law, fixed: (map(.fixed) | add)})'` for the places each law
  fixed, `jq -s 'map(.ms.total) | max'` for the slowest call, `jq -c 'select(.ms.fix > 5000)'` for a fix that outran its
  bound. The three stay as commands for a checkout that still
  calls them. An old
  place in a file
  you are changing is not yours to clean unless the task says so; a new one is refused.
  The dual and shape-rules laws are answered the same way (`bun run beep hook edit`, through `hook shapes`; `bun run beep laws shapes
  <file…>`): a file edited past its exceptions (and, for the readonly law, its number in the ledger) is named with the
  law, its lines and what to write instead. The same hook runs `unions:check` on the file edited and names only a new
  break: a place in a file its ledger does not list, or a listed file past its number.
  A second hook only advises (`bun run beep hook schema-idiom`, from beep-effect): after an `Edit` or a `Write` it
  names a schema field just written whose name reads as an instant, a duration, a byte size, a URL, a host, a port
  or a version while its schema decodes to a primitive, with the schema to use, once for a field in a session.
  `bun run beep schema-idioms hint <file>` says the same for a whole file, and `lookup <topic>` lists what
  `effect/Schema` ships for a wire type. It refuses nothing: a hint you decline is not repeated.
- **Better Auth's tables in the access host are written through Better Auth's api** (`auth-table-writes:check`,
  `bun run beep laws auth-table-writes [file…]`; `goals/better-auth-api/SPEC.md`): no file of
  `packages/access/host/src/` writes `user`, `member`, `organization`, `team`, `teamMember`, `organizationRole` or
  `apikey` through Drizzle (`.insert`, `.update`, `.delete`, across imported, aliased, namespaced and local table
  bindings) or raw SQL (`INSERT INTO`, `REPLACE INTO`, `UPDATE ... SET`, `DELETE FROM`, `TRUNCATE`, across literals,
  templates, `sql` tagged templates and static concatenations). Reads, writes to application-owned tables (`activity`,
  `directoryLink`, `accountRecovery`), Better Auth adapter calls and prose strings pass. No ledger. Six files hold
  named exceptions at exact place counts: `GroupStore.adapter.ts` (1,
  custom `member.definedRole` in `grant`/`revoke`),
  `internal/recoveryActivity.ts` (1, atomic operator two-factor recovery CTE;
  `goals/better-auth-api/decisions/2026-12-11-account-recovery-user-write-stays-ours.md`),
  `MemberRowStore.adapter.ts` (5, projecting organization events; a removal keeps the row,
  `goals/better-auth-api/decisions/2026-12-09-removing-a-member-stays-our-own-write.md`), `internal/demoAccount.ts`
  (1, [creating the first verified account with the claim](../explorations/better-auth/decisions/2026-12-16-the-first-demo-claim-and-account-commit-together.md)),
  and `AccessDeparture.adapter.ts` and `TrialDeparture.adapter.ts` (3 each, deleting a departing organization's API
  keys, members and row after an operator confirmed it).
- **Comments carry the why, never who, when or where** (the documentation exploration's decisions "a comment
  carries no provenance", "no path in a comment", "a path into other people's code is a path", "a decision lists what
  it governs" and "the hazard form";
  `Laws/Comments.check.ts`, what each reads in the header of `Laws/internal/commentsCode.ts`). Four laws read every
  comment, line, block and doc block, in every code file git would commit, tests included, leaving out what the
  shapes laws leave out and the kit's hashed files; code inside a comment (a fenced block, an `@example`, a `///`
  directive) is not read, and a prose `//` comment stays legal: no law judges prose.
  - No date, person's name, goal's path or name, plan step or pull request number (`provenance:check`, `bun run beep
    laws provenance`): who and when live in the decision and in git. A date, a step, a number or a goal's bare name
    inside backticks is data or a command and passes, as does a line that opens with a step of the code in the one
    form `Step <n>:` (`Step 1: read the header`) and a goal's name followed by "law". A step that opens a line in
    another form (`Step 7 adds`, a `step 6).` wrapped from the line before) is a plan's, and a decision's file name
    (`<date>-<slug>.md`) is refused in backticks too. One place a line.
  - No repository path (`comment-paths:check`, `bun run beep laws comment-paths`): a token with a slash that ends in a
    file's extension, starts with `./` or `../`, or starts at a top folder (`apps/`, `packages/`, `docs/`, `goals/`,
    `src/`, `test/` and their kin). Code is named in backticks or linked with `{@link X}` inline or in a purposeful `@see`. A web address, a
    package's name (`@beep/schema`), a module's path (`effect/Array`) and a package's key pattern (`./internal/*`)
    pass. A path into code that is not ours counts as one of ours does (`node_modules/alchemy/src/TelemetryRelay.ts`,
    `effect/reactivity/Atom.ts:2532`): an upstream file moves between versions too, so it becomes the module and the
    identifier in backticks, or a link with a pinned version. One place a path.
  - A pointer to a decision is a line of its own, `decision: <slug>` (`decision-pointers:check`, `bun run beep laws
    decision-pointers`). It names one file `<date>-<slug>.md` of a `decisions/` folder, never an entry of a frozen
    `DECISIONS.md`, and that decision's frontmatter lists what it governs, one line a file from the root or a
    declaration in it (`governs:` then `  - <file>` or `  - <file>#<name>`): the file, or the declaration the pointer
    sits in or stands above. Each entry must name a file that is there and a name it declares at its top. A pointer
    inside a sentence (`as decision: a-choice says`) is refused: the law could not check it.
  - A hazard in a function's body is a line `// hazard: <what can go wrong>`, in that spelling; on a declaration it is
    the **Gotchas** section of its doc block (`hazards:check`, `bun run beep laws hazards`). The mark in a doc block,
    in a block comment, outside a body, or spelt `Hazard:`, `Warning:`, `Gotcha:`, `Caution:`, `Danger:`, `Beware:`
    or `Careful:` is refused. Its safe fix (in `safeFixSpecs`) writes a line comment in a body whose mark is the word
    `hazard`, in any case and with any separator or spacing, as `// hazard: ` and every word after the mark
    (`hazardRewrites`); another word, a block or doc block, a mark outside a body and a mark with nothing after it stay
    refused, for a person to word.

  None of the four comment laws keeps a ledger anymore. When they were written, provenance held 1,174 places in 573
  files and paths 1,311 in 573; both were worked down to zero and their ledgers deleted, while pointers and hazards
  never held a place. A ledger file written for any of the four is not read, so any place fails them. A reading of 30
  hits of each found one false positive among the provenance hits (a test's fixed instant written as a date) and none
  among the paths. What they do not see: a person named other than Benjamin, a goal's one-word name without the word
  goal, a date written another way than `YYYY-MM-DD`, and a path with no slash (`kit.ts`).
- **Conditions are booleans**: `if (name !== "")`, `if (count > 0)`, `if (O.isSome(row))`. Not
  `if (name)` or `if (row)`: a count of 0 is false.
- **Documentation blocks** are read from the extractor's package models. Every export record, including a named
  re-export, has a lead (`doc-blocks`). A folded twin adds no record. An ordinary member is read when it
  has a block. The layout law (`doc-layout`) checks section order and titled examples with a `ts` or
  `ts check` fence. Only `@category`, `@see`, `@default` and `@deprecated` are declaration tags
  (`doc-tags`). A link resolves to a workspace record and
  each `@see` says why to follow it (`doc-links`). The workspace check requires both
  [schema and Encoded links](standards/documentation.md) for every eligible pair. It excludes frozen
  deployed caller contracts under `apps/inventory/test/server/supported`. Inline links help readers
  but cannot satisfy that requirement. A dual has a shared lead and each overload names and
  demonstrates its form (`doc-overloads`), including public static and interface members. Run
  `bun run beep laws doc-blocks`, `doc-layout`, `doc-tags`, `doc-links` or `doc-overloads` under the same
  command. One TypeScript pass writes the documentation model of every package
  (`@beep/repo-cli#doc-workspace-inputs`), and the `doc-ledgers:check` task (the name it kept from the ledgers the
  migration took to zero and removed) then checks all seven documentation laws over every package's model in one
  process, on every run. No documentation law has a ledger, so one place in any package fails it, listed with its
  file, offset and message. A package whose model cannot be read fails by name under each law, and the places of the
  others are still listed. `--list` lists every place on standard output too. For one package at a terminal, its
  scripts `docs:model` and then `doc-findings` write its model and each law's findings. In a fresh checkout, first run
  `bun run beep docs model --workspace-inputs-only`, which writes what a link to another package is checked against.
  The uncached `companion-links:check` task runs on its own runner alongside them.
  Its scan compiles the packages in groups. Once it holds more than 6,000 parsed files (`parsedTogether` in
  `DocExtract.service.ts`), it drops them and frees their memory before the next group.
  `docs model --workspace-inputs-only` compiles its groups the same way and drops them before every group.
  `bun run beep laws companion-links` checks every eligible pair in the current workspace. An explicit
  `bun run beep laws doc-links` checks both the links of every model and those pairs.

- **Documentation categories** (`bun run beep laws doc-categories`). Each export, including a namespace
  export, carries one of the thirteen roles. The law counts missing, duplicate, out-of-list and differing
  tags separately. Members belong to their owners, and folded twins share a record with the value. The
  fixer copies the first documented twin's block to an undocumented value and removes only twin blocks
  whose words already appear in the retained block. Additional twin prose stays in place and counts in
  as a twin-words place. Preview the category edits with `bun run beep docs fix categories`.
- **Documentation leads** (`bun run beep laws doc-annotation-leads`). A schema or domain block with an
  annotation description uses it as the lead of its block. Wrapping may differ and punctuation must
  match. Preview the edits with `bun run beep docs fix leads`.
- **Effect 4 only**: an API that Effect 4 removed or renamed is an error.
- **Effect's collections, never `Map` or `Set`** (Benjamin, 2026-11-29; `collections:check`, `bun run beep laws
  collections [file…]`): in every code file git would commit, scripts, `.mjs` and the vendored kit included, as a value
  (`new Map`, `Set(…)`, `Map.groupBy`, `x instanceof Set`, `globalThis.Map`) or as a type (`Map`, `Set`, `ReadonlyMap`,
  `ReadonlySet`). `HashMap` and `HashSet` for a value handed on (React state and atoms included), `MutableHashMap` and
  `MutableHashSet` for one a function fills, or a `Record` keyed by text, or `A.dedupe`. `WeakMap` and `WeakSet` stay
  where an entry must go with its key (Effect has no weak collection), holding no native collection. Two differences
  bite when one is moved: `HashMap` and `HashSet` keep **no insertion order** (`MutableHashMap` and `MutableHashSet`
  do, as they iterate a native `Map` inside), so where a value handed on is shown in order (files in the order added,
  steps on the page) keep an ordered `ReadonlyArray` and look up in it, or keep the order beside the lookup; and Effect's `Equal` and `Hash` are **structural for every object** that does not
  implement `Equal`, so two distinct objects with the same fields (two `File`s, two empty sets of listeners) are one
  key: key by a primitive id, or mark the object with `Equal.byReferenceUnsafe`. The law has no ledger; its one named
  exception (`collectionsSpec` in `Laws/Collections.check.ts`) is Oxigraph's solutions, which the library returns as a
  native `Map`. Adding one is Benjamin's decision. In a Claude Code session it reads each file as it is edited
  (`bun run beep hook edit`, through `hook idioms`).
- **Every command has its help** (Benjamin, 2026-12-03,
  explorations/ideal-architecture/decisions/2026-12-03-help-is-the-source-of-the-commands-documentation.md; `docs:check`):
  every command, flag and argument of the three CLIs (`bun run beep`, `bun run beep app`, `bun run beep ontology`) has
  a description, and every command at least one example. Set the example with the CLI's `example` or `examples`
  (`src/Door.data.ts` beside its root), which write the line from the CLI's door and the command's path. `beep` reads
  its own help in its process and the other two through their unlisted `help-tree` command (`@beep/cli-help`).
- **Every Effect runs**: an Effect that is built and not yielded, returned or assigned is an error (the work never
  happens). `return yield*` a failure; `yield*`, never a bare `yield`.
- **Every example in a doc block runs as a test** (the documentation exploration's decisions "an example is a titled
  fence run as a test" and "a fence that needs a service is type-checked only"; `Docs/Examples.task.ts`,
  `Laws/UnrunExamples.check.ts`). Each `ts` fence of a doc block in a package's `src` is written out under the
  package's `test/doc-examples/`, git-ignored, by the turbo task `generated:write`, which writes every package's in
  one process and which each `check`, `test` and `build` waits for (`bun run beep docs examples --write --package .`
  writes one package's by hand): one module a fence, its relative
  imports read from the source's folder, and one test file a source that runs them. So the package's type-check
  checks every fence and `bun run test` runs it. A line `expr // => expected` asserts the value of the expression it
  trails (the `// =>` comment may stand alone on the next line), and `const a = expr // => expected` asserts `a`, compared with `Equal.equals` (a port of Effect's
  `@effect/doctest`); a `// =>` line that trails nothing it can assert, or one inside an `if` or a loop with no
  braces, fails the writer, so the check. Each assertion records that it ran, and a fence's test fails when one of
  its `// =>` lines never ran (one in a function the fence never calls, or under a guard that is false), so a wrong
  value cannot pass by not running. A package whose tsconfig does not include `test`, or that has fences to run and
  no `test` script, is refused and nothing is written for it. A fence opened `ts check` needs a service a test
  cannot give it: it is type-checked and not run. One opened `ts broken` fails today: it is neither, until it is fixed. The kit's hashed
  files and what the shapes laws leave out are not read; a fence of another language is no example.
  - `bun run beep laws unrun-examples` checks each file's `ts check` and `ts broken` fences separately. A file's
    `ts check` count is held by `ledgers/unrun-examples-check.json`, which can only fall against main. The
    doc-migration goal took the broken count to zero, so `ts broken` has no ledger: the law refuses every such fence.
- **Every law task names the files it reads, or is listed as reading the whole tree** (`law-inputs:check`,
  `bun run beep laws law-inputs`; [check-selection](../goals/check-selection/SPEC.md), step 3): a law runs when a
  change touches what it reads only if its task says what that is. The law reads the root's `turbo.json` and the
  tooling package's, takes their law tasks as `check laws` does (the tooling package's own, and the documentation
  ledgers' task the root declares for it), and refuses a law task with no `inputs` (or an empty list) that is not
  listed by name in `WholeTreeLaw` (`packages/tooling/tool/cli/src/commands/Check/WholeTreeLaws.schema.ts`), a listed
  task that names inputs, and a listed name that is no law task. Each listed law carries its reason there: a
  type-aware program (`configs`, `configs-tests`, `scratch`), git's index against the ignore rules (`tracked-ignored`), any text file
  (`private-paths`), what is installed (`patches:check`), or a container (`ledger-laws:check`). Whether a law's inputs
  are the files it really reads is not held: that is the review of its task. It reads nothing else, so turbo replays
  it. Its tests are `packages/tooling/tool/cli/test/LawInputs.test.ts`.
- **Every ledger comparison runs against main, and source laws with the same inputs share one parse**
  ([check-selection](../goals/check-selection/SPEC.md), step 3b,
  [Benjamin’s December 24 decision](../explorations/ci-sharding/decisions/2026-12-24-shared-law-parse.md)).
  Turbo never replays `ledger-laws:check`. Its workers run the comparisons named by `LedgerLaw` in
  `packages/tooling/tool/cli/src/commands/Check/LedgerLaws.schema.ts`.
  The cached task `shared-laws:check` parses each file once and reports every rule separately for these twenty laws:
  `cause-string`, `comment-paths`, `die`, `dual`, `empty-checks`, `fn-return`, `hazards`, `loggers`, `metrics`,
  `module-headers`, `native-arrays`, `opaque-structs`, `reporting`, `runs`, `schema-types`, `scopes`, `service-shape`,
  `span-keys`, `squash` and `swallow`. Its inputs include the code git would commit, the kit’s manifests,
  every `.gitignore`, `bun.lock` and the CLI’s source and dependencies. The individual commands remain available.
  `scripts` and `decision-pointers` each keep their own task because they read every file. `provenance` also keeps
  its own task because it additionally reads the goal packets. `packages/tooling/tool/cli/test/TurboCache.test.ts`
  checks the cache inputs and `packages/tooling/tool/cli/test/ShapeRules.test.ts` compares the separate results
  with the shared report.
- **Every package task CI runs is held once by the partition table** (`ci-partitions:check`,
  `bun run beep laws ci-partitions`; goals/ci-plan, step 3): the law reads the workspaces, never the workflow. Each
  workspace's task of the full tier (`check`, `lint`, `test`, `test:second`, `test:third`, `build`, `prove`, `verify`,
  `fold`, `fold:second`, `mutants:sample`, `test:slow`, `test:slow:second`, `test:live`, `reason`) that it has a script
  for, each half of the root laws, and every browser journey command on disk outside `localOnlyJourneys` is held by
  exactly one partition of `packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts`: whole, or by partitions
  that run every set of it (`SLOW_SET`), each set once. It refuses a unit no partition holds, a unit held twice, a
  partition that names a workspace, law or browser journey command the repository does not have, a profile rule that
  does not exist or names one, and an id two partitions share. A package added to the repository lands in the partition that
  takes every package the others leave. The same law holds the groups Fallow's nightly mutates
  (`packages/tooling/tool/cli/src/commands/Ci/FallowGroups.data.ts`): each source file of the catalog's and the usage
  domain is in exactly one group, so a new file there is added to one. Its tests are
  `packages/tooling/tool/cli/test/CiPlan.test.ts`.
- **Every program reaches its exit status through Effect** (`process-exits:check`, `bun run beep laws process-exits
  [file…]`; explorations/ideal-architecture/decisions/2026-12-05-process-exits-scope.md and
  2026-12-05-process-exits-teardown.md): no `process.exit` and no write to `process.exitCode`, in every first-party code
  file git would commit, tests, fixtures and helpers included. The process is read through its bindings, scope by
  scope: the global and `globalThis.process`, an import of `node:process` under any name, its `exit` imported or
  destructured under any name, `require` and a late `import()`; a local object or parameter named `process` shadows
  it. A read of the status, a child's own `exitCode`, `process.kill` and every string pass. An expected failure carries
  its status on the typed failure (`[Runtime.errorExitCode]`, and `[Runtime.errorReported] = false` to say nothing)
  and `runMain`'s default teardown applies it; a custom teardown is for a status that needs the whole `Exit`
  ([no throw](standards/no-throw.md)). It leaves out the skill bundles an upstream owner holds under
  `.agents/skills/`, named one by one (`upstreamSkillCode`), so a first-party script beside them is read, and the
  kit's hashed files. No ledger. Its one exception is the guard runner's teardown
  (`packages/tooling/tool/cli/src/commands/Guard/bin.main.ts`, one place;
  explorations/ideal-architecture/decisions/2026-12-09-process-exits-guard-runner.md): its supervisor handles stop
  signals itself, which `runMain`'s own handlers would pre-empt. Adding another is Benjamin's.
- **Every runnable thing is a command, and the root keeps its closed list of names** (Benjamin, 2026-11-29 and 2026-12-03,
  explorations/ideal-architecture/decisions/2026-12-03-the-roots-script-list-is-closed-by-a-law.md;
  `scripts:check`, `bun run beep laws scripts`; `docs/standards/commands-only.md`): no script file, no interpreter line
  in a `package.json`, no inline script in a workflow, and no unlisted script in the root `package.json`: every other
  command is `bun run beep <group> <command>`. Claude Code's Bash hook answers a removed root name with the command to
  run instead.
- **Every service and error is accounted for**: a missing Layer shows as a type error in `worker.main.ts`; no `any` or
  `unknown` in an error or requirement channel; no type assertion that hides one.
- **Failures** (Benjamin, 2026-11-29; `docs/standards/errors.md`, goals/failures-said): a cause reaches words whole,
  through `failureOf` or `sayCause` of `@inventory/client/SayError.rules` or `toastCause` of
  `@inventory/client/Toast.browser`, never through `Cause.squash`, which
  turns an interrupt into an error and drops a defect beside a failure (`squash:check`); and a cause is made text by
  `Formatter.format` of `effect/Formatter`, never by `String(cause)` or `${cause}` (`cause-string:check`); and a failure
  dropped on purpose names its log level, `Effect.ignore({ log: "Warn", message })`, never a bare `Effect.ignore`,
  `Effect.ignoreCause` or a promise's `.catch(() => {})` (`swallow:check`); and every error class with a 4xx
  `httpApiStatus` declares `[ErrorReporter.severity]`, Warn for a 409 and a 429 and Info for the rest, so a refusal
  is one line at that level with no stack (`reporting:check`; its safe fix, in `safeFixSpecs`, gives a refusal on
  `S.TaggedError`, its fields written out under plain keys, whose status asks Info and that declares no severity the
  getter returning `"Info"`, the level a reporter writes it at undeclared, and imports `ErrorReporter` and `LogLevel`
  where the file binds neither name (`reportingRewrites`); a 409, a 429, a wrong level, a `Domain.Rejection` and any
  other base stay refused, for a person to write); and `Effect.die` takes an `Invariant`
  (`@inventory/kernel/Invariant`) or another tagged error, never a string or a template (`die:check`); and browser
  code (the app's `src/web`, a context's `web` package, `packages/client`, `packages/review`, the UI package and a
  foundation package of the kind `browser`, `@beep/browser` among them) runs
  on the page's runtime, never through a global `Effect.runFork`, `runPromise`, `runPromiseExit`, `runSync`,
  `runSyncExit` or `runCallback` (`runs:check`; the `*With` forms, which name their context, pass); and a
  `Logger.layer` outside the browser lists `Logger.tracerLogger` or passes `mergeWithExisting: true`, so a log line
  stays an event on its span (`loggers:check`); and a span attribute is written through the helpers of
  `@beep/observability/Span`, whose keys are the registry's, never by `Effect.annotateCurrentSpan`,
  `Effect.annotateSpans` or an `attributes` in a span's options (`span-keys:check`; the helpers' own package is where
  those calls live); and a metric is made in a `.metrics.ts` file and labelled through `Meter.put` of
  `@beep/observability/Meter`, whose labels are the allowed subset, never by `Metric.withAttributes`
  (`metrics:check`); and a scope opened by hand (`Scope.make` of `effect/Scope`) has, in its file, the guard that
  closes it on every exit: an `Effect.onError`, `onExit`, `ensuring`, `acquireRelease` or `acquireUseRelease` that
  holds a `Scope.close` (`scopes:check`). None has a
  ledger, only `runs:check` has an exception (the reader worker, `packages/catalog/web/src/Reading/Reader.main.ts`,
  which has no page), and none but `die:check` reads a test. Given files (`bun run beep laws squash <file>…`),
  each reads only those, and in a Claude Code session each reads each file as it is edited (`bun run beep hook edit`,
  through `hook idioms`).

- **Failures stay typed**: errors a caller can act on are `Schema.TaggedError`s (no class extending `Error`); no
  `try/catch` in a generator, no `async` function, no `new Promise`; `Effect.try` and `Effect.tryPromise` always have
  a `catch` that returns a typed error. The global `Error` is refused in an Effect's failure channel and in a `catch`
  callback (`globalErrorInEffectFailure`, `globalErrorInEffectCatch`); the type-check reads no `throw` in plain code,
  so `throw:check` refuses every `throw` statement ([no throw statement](standards/no-throw.md)). No Promise is
  written (`promises:check`). The law reads every code file git would commit outside `.agents/`
  and `vendor/` by name, with oxlint's typed rules, and with tsrs's checker, three compilers at once. The checker
  refuses a Promise expression that no slot's own type asks for. Only the files `promiseEntryPoints` names may run an Effect as a Promise
  and name its type. These include the Worker's and the browser's roots, Better Auth's hooks and Web Locks in
  [the shared browser lock module](../packages/foundation/browser/browser/src/Locks.browser.ts) (Benjamin, 2026-11-29).
- **Idioms** (Benjamin, 2026-11-29; `docs/standards/idioms.md` and SF-10 in `docs/standards/schema-first.md`): an
  emptiness rule on data is the schema's check where the data comes in (SF-10, no law of its own); every other
  emptiness test is `A.isReadonlyArrayEmpty`, `A.isReadonlyArrayNonEmpty`, `Str.isEmpty` or `Str.isNonEmpty`, never a
  `.length` against zero or one, a `.length` as a condition or a comparison with `""` (`empty-checks:check`); and every
  module opens with a JSDoc header closed by `@packageDocumentation`, never a `//` comment, every source module with
  one (`module-headers:check`). Its safe fix (`moduleHeaderRewrites`, listed in `safeFixSpecs`) writes an opening `//`
  run or `/* */` block that a blank line follows as that header, word for word, and adds the blank line a header
  lacks; the run's first line must start its line, and an indented `//` line right under it is joined to the run; a
  comment that touches the first statement, a JSDoc block with no `@packageDocumentation`, a header after
  `"use client"`, an indented first line, and a run holding a pragma, a tool's marker or a licence are left refused,
  for a person to read. Both read the vendored ui components too. And every list method the type-check's
  `preferEffectArray` leaves alone (`.includes`, `.slice`, `.at`, `.indexOf`, `.lastIndexOf`, `.sort`, `.reverse`,
  `.concat`, and `Array.from`/`Array.of`) is an `effect/Array` call (`native-arrays:check`, ID-3), outside the vendored
  ui components and the `.mjs` scripts. No law has a ledger (goals/idiom-rules emptied and deleted the first two, the
  third came in with none): every place is refused but the named exceptions in each law's source,
  `empty-checks:check`'s two, each a `.length` on a value that is not a list, and `native-arrays:check`'s three, the
  files that scan a file's bytes. Given files (`bun run beep laws empty-checks <file>…`), each reads only those, and
  in a Claude Code session all three read each file as it is edited and name the new line
  and what to write (`bun run beep hook edit`, through `hook idioms`, beside `hook defaults`).
  `bun run beep laws schema-operations` checks schema-owned operations across maintained source and tests. It also reports a native form snapshot read with `.get` or `.getAll`, including reads through immutable local aliases. The [forms standard](standards/forms.md) gives the replacement. The law runs in CI. The edit hook says nothing about ownership, because finding the owner takes a TypeScript program. See [SF-8](standards/schema-first.md#sf-8-call-pure-data-operations-on-the-owning-schema).
  The idioms edit hook also advises when code performs arithmetic or comparisons on projected epoch or duration values (ID-4 in [the idioms standard](standards/idioms.md)).
  These idiom rules refuse. The idiom hints (`bun run beep hook schema-idiom`) and the idiom indexes (`bun run beep
  schema-idioms`, `bun run beep effect-idioms`) are not laws: they advise, and only `index --check`, which compares a
  committed index with what it would generate, exits non-zero, when that index is stale.
- **Indexing can miss**: `rows[0]` is `T | undefined`. Take it as an Option: `A.head(rows)`, `A.get(rows, i)`.
- **Logging privacy** (`bun run beep laws logging-privacy`) checks four source forms. Log details after the message
  come from a Cause parameter or a locally declared tagged error constructed with bounded fields. Inline annotations
  use literal registry keys, and computed records go through `Span.logAnnotations`. Direct `Redacted.value` openings
  are refused inside templates, `String()`, or calls that write logs and spans, with the named boundary openings
  allowed for interpolation. Decode options leave `reportInput` off. The laws read expressions in source files.
  Review still checks the content of a Cause and values passed through intermediate variables.
- **No check is turned off in code of ours** (goals/reference-grade, step 7): no comment turns a linter's rule off
  (`oxlint-disable` or `eslint-disable`, for a line, the next one or the file) and none the compiler's (`@ts-ignore`,
  `@ts-nocheck`), in any code file under `apps/` and `packages/`, tests included (`silenced:check`,
  `bun run beep laws silenced`). `@ts-expect-error` passes: it is a test of the types. A rule's exception is written
  where the rule is set, an `overrides` entry of the package's `.oxlintrc.json` (`@inventory/form` and
  `@inventory/review`), and `LintOverrides.test.ts` holds each restated list equal to the atoms rule's but for its one
  exception. The one folder left out is the kit's components in `packages/foundation/ui-system/ui/src/components/`,
  which keep their exemption while they move onto ui-sdk
  ([decision](../explorations/ui-sdk-migration/decisions/2026-12-09-kit-keeps-its-vendored-exemption.md)). A cast (`as unknown as`) is the assertion ban's; the kit's eight are listed for
  beep-effect (`goals/package-quality-loop/beep-effect.md`). One rule is off in every config rather than in a line:
  `typescript/unbound-method`, which the editor's type-aware lint raises on Effect's schema makers passed on their own
  (`PatchFile.make`), safe because they are bound when read. The root `.oxlintrc.json` says why (Benjamin,
  2026-12-05; `explorations/ideal-architecture/decisions/2026-12-05-unbound-method-is-off-in-every-lint.md`).
  Twelve more are off in every config the same way, each by its own decision after the type-aware lint audit
  (`explorations/ideal-architecture/research/2026-12-05-type-aware-lint-audit.md`).
- **No switch statement** in JavaScript, TypeScript or JSDoc examples. `bun run beep laws switch` reports
  the statement and the match APIs to use. `hook idioms`, and `hook edit` through it, gives the same guidance as an
  advisory hint. See
  [No switch statement](standards/no-switch.md) for coverage and the matcher choices.
- **Nothing that differs or throws on Workers**: no bare `fetch`, `JSON.parse`/`JSON.stringify`, `process.env`,
  `setTimeout`, and no Node built-in import. Use `Effect.tryPromise` at the edge of a Promise API.
- **Numbers** in Schemas are `Schema.Finite` or `Schema.Int`, never `Schema.Number`. Decode inside an Effect with
  the Effect decoders, not `decodeSync`.
- **Optional properties**: never pass `undefined` for an optional property. In our own types there is none but a
  React component's props: the field is an `Option`. Where another library's API has one, spread it from the Option:
  `...O.match(x, { onNone: () => ({}), onSome: (x) => ({ x }) })`.
- **Pinned versions stay exact** (Benjamin, 2026-12-03, "config-sync holds the exact pins"; `docs/sync-commands.md`,
  rule pins): `config-sync:check` refuses an entry of the root's `catalog` written as a range (`^1.0.0-rc.6`) where
  the first `semverGroups` entry of `.syncpackrc.json` that names it pins it exact, and names the version to write; it
  holds the five names of its three pairs exact whatever that file says; and it refuses `drizzle-kit` at another version
  than `drizzle-orm`, `@better-auth/drizzle-adapter` or `@better-auth/core` at another version than `better-auth`, the follower in the
  catalog without its lead, and a name of a pair declared by a package while the catalog does not name it
  (`docs/standards/tables.md`, TB-1). Each is a problem no command repairs. Its tests are
  `packages/tooling/tool/cli/test/ConfigSync.test.ts`, "the pins".
- **Safe fixes are applied by `lint:fix` and the pre-commit hook** (Benjamin, 2026-12-05, "Edit hook and lint:fix";
  the codemods exploration's decision on where safe fixes run). Seven laws have a safe fix, a rewrite that keeps
  behaviour and is decided from one file's syntax: `option-identity`, `test-bodies`, `hazards`, `module-headers`, `reporting`, `props-types` and
  `test-asserts` (`safeFixSpecs` in `Fix/SafeFixes.data.ts`; each law's entry in this list says what its fix writes).
  `bun run lint:fix` applies them first, before the imports repair, oxlint and oxfmt, to every code file in its scope
  (the changed files, every file with `--full`, the wholly staged files with `--staged`, which the pre-commit hook
  runs and whose fixes join the commit); each file is fixed to its fixed point and written once, so a second run
  changes nothing. A law's fix leaves a file that law's ledger holds places for, as the runner of the safe fixes
  guards it for the edit hook too, and the file's other laws still fix it; a sweep, which lowers the ledger, fixes
  it. A ledger that cannot be read holds nothing, so its law fixes the files it reads, and the law's own run reports
  the ledger. A file a fix could not finish (the fix stopped, the fixes did not settle, the text could not
  be read) is left as it was and named, and the run says so as it does for any fixer that left a problem. It prints,
  for each law, the places and files it fixed. Its tests are `packages/tooling/tool/cli/test/LintFix.test.ts`.
- **Shapes** (Benjamin, 2026-11-29; `docs/standards/shapes.md` and SF-9 in `docs/standards/schema-first.md`): a
  service's shape is a named `XShape` interface and each layer names its members, `const member: XShape["member"] = …`
  then `return X.of({ member, … })`, a helper returning `XShape` or a `Pick` of it ends `return { member, … }` the
  same way, and an endpoint group names each endpoint as a `const` (`service-shape:check`); every `Effect.fn` and `Effect.fnUntraced` generator
  states `Effect.fn.Return<A, E, R>`, and no function returns `Effect.gen(…)` but is written `Effect.fn` or
  `Effect.fnUntraced` (`fn-return:check`); every named generator of two values or more is `dual`, its
  subject first, and so is every function of two values or more but a React hook and a callback handed to a call
  (at module scope or inside another function, a class's static or instance member, an own object's member), and
  every function type of two values or more we declare is written as its two signatures (`dual:check`, beside its
  older rule on helpers that name their subject; goals/dual-everywhere emptied and deleted the plain functions'
  ledger); every exported schema
  exports its type and a written-out `Encoded` under its own name, and no code writes `typeof X.Type` or
  `typeof X.Encoded` but R4's own line and the drift test (`schema-types:check`); no named `S.Struct` or
  `S.TaggedStruct`, each an `S.Opaque` class (`opaque-structs:check`); and each package whose schemas write `Encoded`
  out has a generated `test/Encoded.types.test.ts`, git-ignored and written by the task `generated:write`
  before its type-check, which is the gate (`bun run beep laws generated --write` writes them all by hand).
  goals/shape-rules emptied their ledgers and deleted them (2026-11-29), so each refuses every place but the
  exceptions named in its source (`ShapeRules.check.ts`, `Shapes.check.ts`); adding one is Benjamin's.
- **Site Worker OTLP export uses the stage's collector rule.** Supply the same optional collector and secret
  authorization as the model Worker. Use the one stage trace sampling rate for the site Worker's OTLP traces and
  Cloudflare's head sampling. Keep exporter I/O in the request that owns it and schedule a bounded flush with
  `waitUntil`. The Worker telemetry tests exercise authorization, sampling and the deadline with a stand-in.
- **The Effect returned by a sync thunk can be lost.** The cached law `discarded-nested-effect:check` runs in
  `bun run check` and CI. Run it alone with `bun run beep laws discarded-nested-effect`.
  In `Effect.sync(() => Atom.set(counter, 1)).pipe(Effect.asVoid)` the thunk builds a write that never runs.
  When the write is intended, compose `Atom.set(counter, 1).pipe(Effect.asVoid)` directly. If construction must be
  deferred, use `Effect.suspend` with the thunk. If the work was never intended, remove the unused construction.
  Check the operation's errors and required services before changing it. The law also checks `Effect.as` and
  both pipe and data-first calls. Ordinary synchronous registry updates, stored values and explicit flattening pass.
  A checker failure stops the command. It makes no edits.
- **The lint's own errors** (goals/type-aware-lint): five rules that read no types are errors in the root
  `.oxlintrc.json`, `.oxlintrc.web.jsonc` and the four package configs that extend neither, so each package's
  `oxlint --quiet` in CI refuses them: `eslint/no-unused-vars` (a name starting `_` is allowed), `eslint/no-useless-escape`,
  `eslint/no-loss-of-precision`, `eslint/no-extra-boolean-cast` and `typescript/triple-slash-reference` (no
  `/// <reference lib>`, no `/// <reference types>` for a module the file imports; `/// <reference path>` is allowed,
  the way a package exporting its sources carries an untyped library's typings to its consumers:
  [decision](../explorations/ideal-architecture/decisions/2026-12-15-triple-slash-reference-is-a-ci-law-with-path-allowed.md)). Three that read types run as one law,
  `bun run beep laws typed-lint` (`typed-lint:check`, in `bun run check` and CI's root laws), one type-aware oxlint run of
  `.oxlintrc.typed-lint.jsonc` over every code file git would commit outside `.agents/`:
  `typescript/no-base-to-string` (no value is written as `[object Object]`), `typescript/no-useless-default-assignment`
  (no default where the types say a value is always there) and `typescript/no-implied-eval` (no code run from a
  string). Like `deprecated-apis` and `misused-spread`, it refuses a profile that turns a rule off or leaves a file out,
  and a comment that turns one of its rules off. One file is left out for one rule, by name in the law:
  `packages/tooling/tool/app-map/test/Shapes.test.ts` for `no-implied-eval`, which runs the schema source
  `map shapes` printed; its passing line says so
  (`explorations/ideal-architecture/decisions/2026-12-09-the-three-typed-lint-rules-run-as-one-law.md`).
- **The package quality loop's four laws** (Benjamin, 2026-12-01; explorations/ideal-architecture, "four law
  candidates start as laws"; `Laws/LoopLaws.check.ts`). The loop saw each pattern in three packages or more. A test
  narrows a `Result`, an `Exit` or an `Option` with the assert of `@effect/vitest/utils` that names the expected
  value, never `assertTrue(Result.isSuccess(x))` (and `assertFalse`, of `isSuccess`, `isFailure`, `isSome` and
  `isNone`) nor `expect(O.isSome(x)).toBe(true)` (or `false`, for a guard of `Result`, `Exit`, `Option`, `Schema` or
  `Predicate`) (`test-asserts:check`). Its safe fix (in `safeFixSpecs`) writes `expect(O.isNone(x)).toBe(true)`,
  `expect(O.isSome(x)).toBe(false)`, `assertTrue(O.isNone(x))` and `assertFalse(O.isSome(x))` as `assertNone(x)`, and
  `expect(G).toBe(true)` as `assertTrue(G)` and `.toBe(false)` as `assertFalse(G)` for a guard `G` the law reads (a
  call of a member named `is…` of `S`, `Schema`, `P`, `Predicate`, `O`, `Option`, `Result` or `Exit`, or a call of
  one, as `S.is(X)(v)`) that is no hand narrowing (`O.isOption(v)` is written, `O.isSome(v)` is not), adding the
  assert's import and removing one left unread (`testAssertsRewrites`); every `Some`, `Result` and `Exit` shape and an
  assert given a message stay refused, for the reviewed sweep or a person, and a file that counts its asserts
  (`expect.assertions`) is left whole.
  An `O.match` whose `onSome` is `identity` or `(a) => a` is a fallback: the
  defaults law counts it as one wherever it reads, beside `getOrElse` (Benjamin, 2026-12-01, "an O.match identity is a
  fallback"), and where it does not read (packages/tooling, `apps/inventory/cli`: `defaultsReads`) it is written
  `O.getOrElse` (`option-identity:check`); the kit's vendored components are not read by either (Benjamin, 2026-12-05,
  "the option-identity law leaves the vendored components"). A named set of words is a `LiteralKit` and its type, never a type
  alias that is a union of string literals; an alias inside a `declare namespace`, where a schema's encoded side is
  written out, is not read (`literal-aliases:check`). A test body that runs a generator is
  `Effect.fnUntraced(function* () { … })`, never an arrow that gives back `Effect.gen(…)` or
  `Effect.scoped(Effect.gen(…))` (`test-bodies:check`). The first and the last read only tests (`isTest`). Three of the
  four have a safe fix (`safeFixSpecs` in `Fix/SafeFixes.data.ts`; the first's is said above), which rewrites only a place its law refuses and
  only where what the code does is kept, and leaves every other place refused: `option-identity`'s writes the
  `O.match` as `O.getOrElse` where `O` and the `identity` it names can only be Effect's (`optionIdentityRewrites`), and
  `test-bodies`'s writes the arrow as `Effect.fnUntraced(G)`, or `Effect.fnUntraced(G, Effect.scoped)`, where the
  arrow is plain, the generator `G` reads neither `this` nor `arguments`, and `Effect` is the module, declared nowhere
  else (`testBodyRewrites`). Each reads the syntax tree, so a word in a comment or a string is no place. Each leaves out what the shapes laws leave out, and
  the kit's hashed files. Each has a ledger of the places on 2026-12-01 (`ledgers/<law>.json` in each package: 707,
  44, 33 and 64), and the number only falls. What they do not see, each passed as no place: a guard called through
  another name, `expect(...).toEqual(true)`, an `O.match` reached through a helper, a union alias
  that mixes a literal with another type, and a test body that is a named function declared elsewhere.
- **Time in a test is `TestClock`'s** (Benjamin, 2026-11-29; `docs/standards/engineering.md`, "Tests",
  goals/test-services): no test waits in real time, through `Effect.sleep` or a call of `setTimeout` (bare or through
  `globalThis`, `window` or `self`), and no source reads the wall clock through `DateTime.nowUnsafe`, which `TestClock`
  cannot move (`waits:check`, `bun run beep laws waits`). A test is what the other laws call one (`isTest`): a file
  under a `test`, `tests` or `__tests__` folder, its support and fixtures included, or one named `.test` or `.spec`
  with a JavaScript or TypeScript extension (the header of `Laws/internal/waitsCode.ts`). Only `apps/` and
  `packages/` are read, the kit's hashed files left out. The law reads the syntax tree, so a word in a comment or a
  string is no place, and vi's fake timers are not refused. What it does not see, each passed as no place:
  `Effect.sleep` or `DateTime.nowUnsafe` imported by name or through the module under another name (both refused by
  `imports:check`); a timer under another name (`const t = setTimeout`, `(0, setTimeout)(f)`, `node:timers/promises`'s
  `setTimeout` imported as `delay`); `setTimeout` through a longer path (`globalThis.window.setTimeout`);
  `setInterval` and the platform's other timers; `Bun.sleep` and `Bun.sleepSync`; `Effect.delay`, and every wait a
  `Schedule` drives (`Effect.retry`, `Effect.repeat`, `Effect.schedule`), real time on the live clock; `it.live` and
  `TestClock.withLive`; `vi.useFakeTimers({ shouldAdvanceTime: true })`, which moves with the real clock; a wait in
  the code a test calls, ours or a library's; and in source, `Date.now()`, `new Date()` with no argument and
  `performance.now()`. A test may read the wall clock. Whether to refuse any of these is Benjamin's decision. Its
  ledger (`ledgers/waits.json`, in each package) is empty everywhere today, so no package has the file; one a
  branch adds is refused, compared with main's as the bans' ledgers are; a place it lets through for good is a named exception
  in its source (`waitsExceptions` in `Laws/Waits.check.ts`), with its reason. It names none yet, and adding one is
  Benjamin's decision.
- **Type assertions**: decode application values with a Schema, narrow with a guard, or use a checked type annotation.
  The only compiler claim written here is inside `unsafeAssert<T>(value, "reason")` from `@beep/unsafe-assert`
  (`packages/foundation/typing/unsafe-assert`), a dependency-free foundation package owned here, outside the hashed kit.
  Use it only for a library typing gap that cannot be expressed by the library's types. It performs no runtime check.
  Each call needs an approved, nonempty string-literal reason in `ledgers/unsafe-asserts.json` of the package that holds
  the file, counted by file and exact reason. `assertions:check` refuses unlisted calls, stale entries and indirect
  helper values. Against the branch's base, an entry at or below its count there passes, written as its count or not; an
  entry that is new there, or whose count is raised, passes only when it names an answered decision, written from the
  repository's root with no `./` or leading `/`, `"gap reason": { "count": 1, "decision":
  "explorations/<packet>/decisions/<date>-<slug>.md" }`: a file git's index holds as a file at stage 0 (not a link, not
  a folder, not left unadded, not unmerged; a file git ignores counts once it is added by force) in the root's
  `decisions/`, an exploration's `decisions/` or a goal's `decisions/`, whose frontmatter, as the index holds it, says
  `type: Decision`, a title, a date and `state: answered` (Benjamin, 2026-12-03: his recorded answer is the only way in,
  even when source and ledger change together), and whose text, as the index holds it, contains the entry's source file
  path, as the ledger's key writes it from the root, and its exact reason (Benjamin, 2026-12-03, [the decision names the
  file and the
  reason](../explorations/ideal-architecture/decisions/2026-12-03-an-approvals-decision-names-the-file-and-the-reason.md)).
  The law reads the decision as staged, so an edit to it counts once it is added (`git add`). The path counts only where
  it stands whole: no letter, mark or digit of any script, no invisible format character (a zero-width space, a soft
  hyphen), no comment's mark, `_`, `.`, `/` or `-` just before it, and none of those but `.`, nor a `.` before one of
  them, just after it, so a backtick, a quote, a space, a comma, a colon, a full stop or the text's end may close it,
  while `src/Identity.tsx` does not name `src/Identity.ts` and `packages/x/a/b.ts` does not name `a/b.ts`; every place
  the path occurs is tried, places that overlap included. A Markdown link's target names the path only when it is
  written from the root, `[gap](packages/x/src/gap.ts)`; a relative target, `(../../../packages/x/src/gap.ts)` or
  `(./packages/...)`, has a `/` or `.` just before the path, so the path must also stand whole elsewhere in the text, as
  the link's text for one. The reason is contained text. What sits inside an HTML comment is not read: a literal `<!--`
  anywhere, code included, hides what follows it to its `-->` or `--!>`, or to the text's end, and `<!-->` and `<!--->`
  are empty, as HTML reads them. A mark that names nothing stands where a comment was, in prose and in code alike: the
  law does not tell where the page hides a comment from where it shows one as written, so it reads nothing across a
  comment. A path or a reason with a comment inside it is not read (`packages/x/src/gap<!-- -->.ts` names no path), and
  a comment right against a path does not close it. Both sides are read in Unicode's composed form (NFC), with every run
  of whitespace as JavaScript's `\s` reads it (spaces, tabs, line breaks, the non-breaking space, U+2028, U+FEFF and the
  other Unicode spaces) as one space, so a reason wrapped over lines, or written with a non-breaking space or a
  decomposed accent, matches; nothing else is eased, neither case, punctuation, a typographic quote nor another
  invisible character such as a zero-width space, and a space is never dropped ("a b" is not "ab"). One decision may
  approve several entries, holding each one's path and reason. A base with no part of the ledger anywhere holds no
  approval, so every entry is new against it. What the decision means the law does not hold, and review does: the reason
  is matched as contained text, so a shorter reason that is a phrase of the decision's text passes, as does a decision
  that names the path and the reason while it rejects the claim; an entry already let in is not judged again, so its
  `decision` may later name a superseded or missing file, and a plain count may be rewritten as a record naming any file
  without that file being read; the pull request that adds an approval names it with its decision in its body, and the
  reviewer reads that the text is Benjamin's answer, not one written to pass. The `decision` of an entry that is neither
  new nor raised is not read, nor that of an entry that only moved with a rename git sees, so a decision superseded
  later turns no line red. Fewer than 15 calls are allowed. `cast` of `effect/Function` is the same claim made as a call
  (its target type inferred, no reason given), which the lint rule does not see: `assertions:check` refuses any import,
  re-export or namespace use of it outside the hashed kit. The old `assertions.json` stays as a migration receipt; an
  own file removed from the old override must hold zero assertions. The vendored kit and registry lists retain their
  existing accounting.
- **Use Effect to wait for one atom value.** Packages extending `.oxlintrc.atoms.jsonc` run
  [`beep/no-manual-atom-wait`](../packages/tooling/tool/cli/src/commands/Laws/internal/atomWaits.ts) in package lint and in editors
  running Oxlint. It rejects an `Effect.callback` whose inline registry listener calls its own unsubscribe function
  and resumes with `Effect.void`, with the same unsubscribe returned through `Effect.sync` for interruption.
  The rule recognizes a registry by a direct type annotation, an inline destructured property type,
  `AtomRegistry.make()` or `yield* AtomRegistry.AtomRegistry`. It checks the imported namespaces and local bindings.
  Use `AtomRegistry.getResult` for an answer, with `suspendOnWaiting` when a previous answer may still be refreshing.
  For a predicate or a non-waiting `Initial`, use `AtomRegistry.toStream`, `Stream.filter` and `Stream.runHead`.
  The rule offers no automatic fix because those waits end at different times. Long-lived observers, unrecognized
  receiver types and more complex cancellation protocols remain a [review judgment](standards/traits.md#tr-3-the-traits-there-are).
- **UTF-8 text measurement uses the shared text module.** Call `Utf8.byteLength(text)` for numeric offsets and wire
  APIs or `Utf8.size(text)` for a `ByteSize` budget. Import `Utf8` from `@beep/text/Utf8` and pass the actual serialized
  text, including any delimiters. `bun run beep laws utf8-byte-size` runs in `bun run check` and CI as
  `utf8-byte-size:check`. It resolves the platform declarations for direct `TextEncoder.encode` length reads, private
  block and module constants used only for their length, and Node `Buffer.byteLength` calls with a definite string and UTF-8
  encoding. It reads Git-visible code, with the shared implementation and test and fixture files exempt. Byte
  arrays retained for binary use and calls with unresolved types pass. The rule follows simple aliases in the file.
  Review calculated method names, wrappers, the serialized text and the budget's units at the caller.
- **Workflow files keep the fingerprint the pre-push plan was reviewed against** (`workflow-fingerprints:check`,
  `bun run beep laws workflow-fingerprints`; [publication](publication.md)): the law reads every `.yml` and `.yaml`
  file of `.github/workflows` and compares the SHA-256 of its bytes with the fingerprint the plan holds
  (`packages/tooling/tool/cli/src/commands/Ci/PrePushWorkflows.data.ts`). It refuses a file whose bytes changed,
  naming the fingerprint the plan holds and the one to write; a workflow file the plan does not name; and a file the
  plan names that the folder does not hold. The publication hook refuses every push on the same difference, read
  through the same function (`workflowDrift`), so the two cannot disagree; the law moves the refusal to the pull
  request that edits the workflow. On 2026-12-04 #1043 changed `ci.yml` without its fingerprint and every later push
  was refused until #1064 wrote it. There is no `--write`: writing the fingerprint is the review of the workflow
  against `PrePushPlan.task.ts`. It reads no git and no main, so turbo replays it while the workflows and the CLI's
  source are unchanged. Its tests are `packages/tooling/tool/cli/test/WorkflowFingerprints.test.ts`.

**Also enforced, beyond the list above** (the full profile): the Effect modules for strings, arrays and records
(`A`, `Str` and `R`, imported as `docs/standards/effect-imports.md` says: `A.map(xs, f)`, `A.findFirst` (an Option),
`Str.includes("x")(name)`, `R.toEntries(r)`); `concurrency` stated on every `Effect.forEach` and `Effect.all`
(`{ concurrency: 1 }` keeps them sequential); no `yield*` inside a call's arguments (yield, then call); time from
`Clock` or `DateTime`, randomness from `Random`, ids from `effect/crypto/SecureRandom`, logs through `Effect.log`, never
`console`; service keys from the package composer (`$I.id("Activities")`); a function named at module scope of two values or more is dual (data-first and pipeable, `dual` from
`effect/Function`; see `hasRole`; `dual:check`). Schema classes carry a brand and are built with `.make`.


**How a ledger line follows its file** (`Laws/internal/ledger.ts`, for every law whose ledger lists a number of
places a file; its tests are `packages/tooling/tool/cli/test/LedgerCarry.test.ts`). A ledger only falls, and it is
compared with the same ledger where the branch left main, or, in CI's run for a push, at the branch's last passing
push (`LEDGER_BASE`). A file git sees renamed (`git mv`, both paths staged) is held at its old name's number, so its
line moves to the new path in the same commit. A split, or a move git does not see, is carried by hand: each new
file's line names the files on main its places came from, in the part of the package the new file is in,
`"packages/x/src/Left.tsx": { "places": 5, "from": ["packages/x/src/Big.tsx"] }`. Benjamin allowed this for the
ui-grammar goal only (2026-11-29: a moved or split file's entries follow it, and the count never grows; "any other goal
still asks"): a lane of another goal asks him before writing a `from`, and the pull request's body lists each line
carried. The law does not know which goal a branch serves, so that reach is held by review. Each path in `from` is one
the base's ledger lists; the places of every line that names it, with what it still holds itself (at its path, or
where git sees it moved), come to no more than the base held it at, and lines that name a source in common share one
total. A file carried on main is a source like any other, so a file split again in the next change names the carried
one. Once the change merges, `from` has done its work, judged against where the branch left main on a push too: it
may be taken off, `bun run beep laws lower` takes it off, and it must be off in the change that next changes the
line's number (the law then says to write the number alone). A line left as main has it keeps its `from` without a
word, so no other change turns red for it. The ledgers that hold a number a file follow a split, and so does
`defaults-baseline.json` (2026-12-01, after a split met a new baseline and turned main red): its carried line is
`{ "held": [2, 0, 0, 0], "from": ["packages/x/src/Big.tsx"] }`, and the files carried from main's lines may hold together
no more of each kind than those lines, less what the old files, and any file git sees renamed from them, still hold.
The unsafe-asserts ledger (a count by reason) follows a rename git sees and nothing else, so a split of a file it lists
is Benjamin's to settle.

**How a ledger rises once for a new rule** (`Laws/internal/ledger.ts`, `readsAgainst`; its tests are
`packages/tooling/tool/cli/test/LedgerReads.test.ts`). A law of several rules counts every one in the same number a
file (Benjamin, 2026-11-30: explorations/ideal-architecture, "a ledger may rise once"), so a rule added later finds
places main's ledger does not hold. The law names its rules in its own code, in the order they joined it
(`blockFilesRules` in `BlockFiles.check.ts`), and its ledger says which it was written for in one file at the root,
`ledgers/<law>.reads.json`, `{ "reads": ["internal", "state", "holds"] }`, as `defaults-baseline.json` says in `reads`. With
no such file it reads as written for the first rule alone, so a ledger from before its law's second rule needs none, nor does a law whose ledger has no part. The file must say the
law's list exactly, in its order, or the ledger is refused with what to write: a rise always comes with a change to
the law's code, seen in review. The ledger may rise while the one base it is compared with was written for fewer
rules, and only by the new rule's places: the law hands the ledger, beside its rules, how many places each finds in
each file now (`blockFilesRules` and `placesIn`), so a number may go up by the new rule's places in its file, a file
main does not list may come in at no more than them, and carried lines may hold their sources and them. The rules
main reads stay capped: their places were each in main's number, and the law refuses a number that is not its file's
places, so one number a file is enough. Which base: with no `LEDGER_BASE` (every check of a pull request, since CI
names one only for a push to main or a release branch), where the branch left main, so every check of the pull
request rises against main by the new rule's places, and so does main's own check of the merge, against the commit
before; with one, that commit alone, so main's push of the merge rises against main's last passing push, and a base
that holds the marker lets nothing rise whatever main holds. Once main holds the file, nothing rises. A line for
a file that is not there, a `from` naming a file main does not list, a spent `from`, and a file breaking the rule in
more places than its number are refused while it rises too. One file a law, not a line in each package's part: the
rules are the law's, so a package whose first line comes with the rule needs no marker of its own, and the parts keep
their form. `bun run beep laws lower` never reads or writes it, and a law that hands no rules is compared as before.
What is held by review, not by code: a branch cut from the change before it merges is, to git, the change and more
commits, so its checks against main rise with it (by the new rule's places only) until the change is on main; a
renamed rule reads as a new one; and which rule a law
says each line under is the law's own code, seen in its diff. CI's `ci ledger-base` reads no `.reads.json` as a
ledger part, so a base from before the marker is still a base.

**How a UI file is written**, the laws of the UI grammar (goals/ui-grammar, step 6), in name order. Each asks
`Laws/internal/uiPackages.ts` which files are UI and which are vendored:

- **`laws atom-builds`** (`atom-builds:check`; docs/ui.md, "State is atoms") reads the source of every UI package (a
  package's `src/`, an app's `src/web/`; tests, declarations and the kit's vendored folders left out, tests by
  Benjamin's ruling of 2026-11-30) and refuses an atom built in a file whose ending is neither `atoms` nor `runtime`
  (a screen, a component, a hook, a state, a form, a rules file, a library file with no ending), at module level or
  while a component draws, with words that say to move it to the module's `.atoms.ts`; and `Atom.family` called
  outside the package whose source exports `perKey`, in an atoms or a runtime file too, with words that say to key it
  with `perKey`. That package is found from the code, not written in the law (`@beep/browser`, whose
  `src/PerKey.runtime.ts` declares it since step 7 of goals/ui-grammar), and none or two refuse the run. A build is a
  reference, called or handed on, to a builder of `effect/reactivity/Atom` (`make`, `readable`, `writable`, `fn`, `family`, `runtime`, the combinators that
  answer a new atom such as `map` and `keepAlive`, and the rest listed in `Laws/internal/atomBuildsCode.ts`), of
  `AtomRef`, `ScopedAtom.make`, `AtomHttpApi.Service` and `AtomRpc.Service`, and a runtime's `atom`, `fn`, `pull` and
  `subscriptionRef` on a name imported from a `.runtime` file or bound to `Atom.runtime(…)`; one outermost build is one
  place, so `perKey(k => Atom.make(k))` and `Atom.make(0).pipe(Atom.keepAlive)` are one each. It reads the syntax tree
  alone: a builder reached through another file (a re-export, a helper such as `perKey`, `ofMember` or a kit's
  `query` and `write`, a runtime known only by its type) is not seen, which left 17 such builds in 10 files unread on
  2026-11-30, the type-checker half left for a follow-up. A type, `Atom.Reset`, `Atom.batch`, `useAtomValue` and the
  other readers are no builds. Its ledger (`ledgers/atom-builds.json`, in each package, a number a file) held 145
  places in 34 files on 2026-11-30 and only falls. Its tests are `packages/tooling/tool/cli/test/AtomBuilds.test.ts`.

- **`laws atom-names`** (`atom-names:check`; docs/ui.md, "State is atoms") reads the exported names of every
  `.atoms.ts` file of the UI packages, their tests and the kit's vendored folders left out, and refuses a name ending
  in `Atom` (`regionAtom`: write `region`), an export made by `perKey(…)` or `Atom.family(…)` that does not end in `Of`
  (`importView`: write `importViewOf`), and one made by `ScopedAtom.make(…)` that does not end in `Scope`; each line
  names the file, the line and the name to write. It reads the syntax tree alone, opening no other file
  (`Laws/internal/atomNamesCode.ts`): `perKey` is the local name its named import binds, whatever module it comes
  from. It cannot read noun against verb, nor a name ending in `Of` or `Scope` that is made otherwise (`lockOf` is a
  plain function and passes); a type, an ambient `export declare`, a name not exported, and every other kind of file
  are not read. Its ledger
  (`ledgers/atom-names.json`, in each package, a number a file) held 49 names in 8 files on 2026-11-30 and only falls.
  Its tests are `packages/tooling/tool/cli/test/AtomNames.test.ts`.

- **`laws component-names`** (Benjamin, 2026-11-29 and 2026-11-30, explorations/module-taxonomy: "a screen file holds
  one component", "a house compound component is spelled flat", "a lazyScreen constant is a second component", "every
  capitalised function at the top of a UI .tsx is a component", "a skeleton is held by its name, not a slot", "a
  component declared inside a screen's component is a second component", "a screen's skeleton is a component file
  named for the screen"; `component-names:check`; `docs/standards/building-screens.md`, "Also")
  reads every `.screen.tsx` and `.component.tsx` of a UI package's `src/` and an app's `src/web/`, `internal/` included,
  tests and the kit's vendored folders left out; a `.tsx` of no such ending is not read (its ending is
  `laws block-files`'). A screen declares one component, named for its stem (`ItemsPage.screen.tsx` declares
  `ItemsPage`): every other component it declares at its top, exported or not, is refused, a capitalised function that
  returns text and a constant it draws as JSX (`React.lazy(…)`, a factory's result, an alias) among them, and so is a screen whose
  one component is named otherwise or leaves under another name, and one with none. A screen is read at every depth:
  a function component declared inside one of its functions (a declaration, an arrow or function expression bound to a
  capitalised name, `memo`, `forwardRef`, `memo(Inner)` around another component it draws) is a second one too, and its
  sentence names the `.component.tsx` to move it to; a constant of another value declared there and drawn as JSX (a
  local alias, `const Icon = open ? A : B`) is not read, since the lazy-constant ruling speaks of a constant at the top
  of the module only, nor a component bound with `let` or `var` (the finder reads `const`), nor a `memo(Inner)` the
  screen does not draw. Every component a component file
  exports, by its declared name and each name it is exported under, is its stem or starts with it (`PageHeader`,
  `PageHeaderContent`, `PageHeaderSkeleton`); a component it does not export passes, and nothing declared inside its
  functions is read. A component's skeleton is `<Component>Skeleton` in
  that component's file; a screen's is its own `<Screen>Skeleton.component.tsx` in the screen's module
  (`ReviewStepSkeleton.component.tsx` exports `ReviewStepSkeleton`). A skeleton's sentence gives both homes, unless it
  is named for the screen it sits in. The stem is the file's name before its ending, never its folder (`Notices/KeptNotices.component.tsx`).
  The components are the one finder's (`internal/uiComponentsCode.ts`), at the top of the module and, in a screen, at
  every depth: a constant drawn only through a member is not read (`<X.value />`), nor a class, nor any
  `data-slot`. Its ledger (`ledgers/component-names.json`, in each package, a
  number a file) held 64 places in 15 files on 2026-11-30 and only falls. Its tests are
  `packages/tooling/tool/cli/test/ComponentNames.test.ts`.

- **`laws direction-classes`** (`direction-classes:check`, [reader locale](standards/locale.md)) reads the words law's house UI sources. In class props,
  class builders and named style or variant maps, it finds physical utilities including float, clear, scroll spacing
  and arbitrary physical CSS properties. Use the logical start or end equivalent. Runtime-generated class names and
  indirect class strings need review. Its fixtures are in `packages/tooling/tool/cli/test/LocaleLaws.test.ts`.

- **`laws event-props`** (`event-props:check`; `docs/standards/building-screens.md`, "Also") reads the source of every
  UI package (a package's `src/`, an app's `src/web/`; tests and the kit's vendored folders left out) and refuses a
  prop named `on` and a capital letter whose declared type is not a function: an atom (`Atom.Writable`, `Atom.Atom`,
  `AtomRef.AtomRef`, `ScopedAtom` and the rest of the three atom modules), with words that say to name the prop for
  the atom it takes, or any other type that is not one (`boolean`, a literal, an array, `ReadonlyArray<T>`, `Record`,
  `Promise`, an object type). A prop is a member of a type or an interface named `...Props`, in a `.ts` file too, or of
  a component's first parameter's type as the components' finder gives it (`Laws/internal/uiComponentsCode.ts`), read
  inside `Readonly<…>`, `Partial<…>`, `Required<…>` and `PropsWithChildren<…>` too. It reads the syntax tree alone
  (`Laws/internal/eventPropsCode.ts`): a function type, an optional one and a union with `undefined` pass, and so does
  an alias or `Props["onSave"]` the file itself declares, followed up to 8 steps; a name it cannot follow (a type
  imported from another file such as `React.MouseEventHandler`, a type parameter, `typeof x`) passes, which let
  nothing through on 2026-11-30, when every one of the 32 such props was written in the file. A state's fields, an atom
  family's input and an object literal are no props. Its ledger (`ledgers/event-props.json`, in each package, a number
  a file) held 2 props in 1 file on 2026-11-30, the review region's `onState` and `onAct`, and only falls; step 10 of
  goals/ui-grammar renamed them `keepState` and `keepAct` (2026-12-01), and no package holds one now. Its tests
  are `packages/tooling/tool/cli/test/EventProps.test.ts`.

- **`laws locale-format`** (`locale-format:check`, [reader locale](standards/locale.md)) finds Intl constructor calls, direct local constructor or namespace
  bindings, locale methods and literal tags outside the locale package. Bare languages beyond English and Spanish
  need a tag, locale or language binding. Catalogs and translations use `satisfies` where their keys are visible,
  including spread contributors. Books supply parameter formatters. Money parameters enter MF2 as formatted text.
  The reader follows local literals, monetary name components and visible formatter calls. Imported bindings,
  computed keys, runtime-built messages and the meaning of arbitrary short strings need review.
  The law skips repository tooling (`packages/tooling/`), deployment code (`packages/infra/`) and the terminal CLI
  (`apps/inventory/cli/`). Their output stays English under the
  [CLI language decision](../explorations/i18n/decisions/2026-12-03-docs-and-cli-stay-english.md).

- **`laws module-folders`** (`module-folders:check`; docs/architecture.md, "Folders, and one to a file") reads the
  packages with module folders, a slice's web package, the review region and the app's `src/web/`, from their paths
  and `package.json` alone. Each lists its modules as `"beep": { "modules": [...] }`, `[]` while it has none: a list
  missing there is refused, and so is one on any other package. Every source file sits in a listed module's folder
  (`<Module>/<Stem>.<kind>.<ext>`, `<Module>/values/<Name>.value.ts`), or at the root when its stem is the package's
  context (`beep.context`: `Catalog.runtime.ts`) or it is the app's entry (`web.main.tsx`, `index.css`); a folder
  that is no listed module (a package-level `values/` too), a file deeper than its module, a value outside `values/`
  and a file in `values/` that is no value are refused, and so is a listed module with no file. Every test (`*.test.ts`,
  `*.test.tsx`) sits in `test/<Module>/` (the app's `test/web/<Module>/`) of a listed module; any other file under
  `test/` (support, fixtures, helpers) is no test, nor is the drift test `encoded:write` writes. It reads no `internal/` folder, which is block-files', and no flat package (the client, the
  kit, the form package). Each line says where the file goes: the folder, when the file's stem starts with a listed
  module's name or its path makes it plain, else the module that shows it, which a person chooses. Its ledger
  (`ledgers/module-folders.json`, in each package, a file at 1) held 170 files in 4 packages on 2026-11-30 and only
  falls: a file's line comes off in the commit that moves it into its module. Its tests are
  `packages/tooling/tool/cli/test/ModuleFolders.test.ts`.

- **`laws plural-helpers`** (`plural-helpers:check`, [reader locale](standards/locale.md)) finds two word forms chosen by comparing a count with one,
  including conditional returns and an indexed literal pair. Move the words into the catalog. Layout utilities
  and numeric filename suffixes have no plural forms. The syntax of two arbitrary string parameters alone cannot
  establish their meaning. Review those choices in context. Repository tooling (`packages/tooling/`), deployment
  code (`packages/infra/`) and the terminal CLI (`apps/inventory/cli/`) choose their own plural forms because their
  output stays English under the [CLI language decision](../explorations/i18n/decisions/2026-12-03-docs-and-cli-stay-english.md).

- **`laws props-types`** (`props-types:check`; `docs/standards/building-screens.md`) reads every `.tsx` of a UI
  package's `src/` and of an app's `src/web/` (`internal/uiPackages.ts`), `internal/` included, tests and the kit's
  vendored folders left out. It refuses an exported component whose first parameter's type is not a type named
  `<Component>Props` declared in the same file (an alias or an interface, exported or not): an inline type, a type
  written in place (`XProps & { … }`, a union), a type of another name (`GridProps`, `Omit<…>`,
  `React.ComponentProps<"div">`) and a `<Component>Props` imported from another file, each with what to write. The
  components are the one finder's (`internal/uiComponentsCode.ts`): every capitalised function at the top of the file
  (Benjamin, 2026-11-30: `explorations/module-taxonomy/decisions/2026-11-30-every-capitalised-function-at-the-top-of-a-ui-tsx-is-a-component.md`), `memo` and `forwardRef`
  (its second type argument), a value the file draws as JSX, which has no props, and a default export with no name,
  which is asked for one when it takes props. A component with no parameter, one the file does not export and a
  re-export pass. Its ledgers (`ledgers/props-types.json` in each UI package) list each file's number of such
  components, which only falls. Its tests are `packages/tooling/tool/cli/test/PropsTypes.test.ts`. Its safe fix
  (`propsTypesRewrites`, listed in `safeFixSpecs` and given the same files) declares `type <Component>Props = …` of a
  type written in place (an inline type, a type written out, a type of another name) above the component and its doc
  block, unexported, and writes that name where the type was; an imported `<Component>Props`, a default export with no
  name, a component with a type parameter or overloads, a name the file already carries anywhere, and a place where a
  comment or a tool's directive would part from its line stay refused, for a person to write.

- **`laws schema-messages`** (`schema-messages:check`, [reader locale](standards/locale.md)) finds a `message` in annotation or filter options
  on Effect Schema and project identity receivers, including local option literals and spreads. Put the wording in
  the catalog. Wire fields and diagnostic objects may have a `message`. Imported receivers whose schema role is
  absent from their syntax, computed options and values assembled at runtime need review.
  The law skips repository tooling (`packages/tooling/`), deployment code (`packages/infra/`) and the terminal CLI
  (`apps/inventory/cli/`): what they say stays English under the
  [CLI language decision](../explorations/i18n/decisions/2026-12-03-docs-and-cli-stay-english.md).

- **`laws words`** (Benjamin, 2026-11-29 and 2026-11-30, explorations/module-taxonomy: "four smaller conventions",
  "the words law reads values only"; `words:check`; the rule is the "Status" bullet of [ui](ui.md)) reads the house
  source of every UI package (`Laws/internal/uiPackages.ts`: each package's `src/` and the app's `src/web/`, never a
  test or the kit's vendored folders) and the names each module declares at its top, exported or not. A value named
  `...Words` is a table of constants (an object or an array literal with no function in it, through `as const`,
  `satisfies` or a type, or a schema's `make` of one object literal, as `defaultReviewWords`) and sits in a `.data.ts`;
  a function named `...Words` is refused wherever it is (it builds a sentence: `...Sentence`), and so is a value named
  `...Words` that is no table (an atom, a schema, a decoder, a template, a destructured name). In a package whose
  layer holds no `.data.ts` (the client: the registry's `data` kind), a table is told to move to the web package that
  shows the words, so the law names no file `laws block-files` refuses (Benjamin, 2026-11-30, "the client holds no
  word tables"). A function named
  `...Sentence` (a declaration, an arrow, `dual(…)`, `Effect.fn(…)`) sits in a `.rules.ts`. A type, an interface and a
  class named `...Words` are a table's shape and pass; a schema or a guard named `...Sentence` passes. Not read: a
  local, a parameter, a re-export, a property and a name with the word in its middle (`sourceWordsFor`). Its ledger
  (`ledgers/words.json` in seven packages) held 48 places in 27 files when it landed, `noticeWords` among them by
  Benjamin's ruling (renamed `noticeSentence` with catalog-web, step 12 of goals/ui-grammar). Its tests are
  `packages/tooling/tool/cli/test/Words.test.ts`.

**Where a file sits and how it is read**, laws over the registry of kinds
(`packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts`; the layers and the endings each holds are in
[architecture](architecture.md), "Layout"):

- **`laws block-files`** reads every package's `src`, and a domain's `test`. It refuses a file whose ending names no
  kind, a kind its layer does not hold, or one another kind says (`.store.ts` is `.port.ts`), and a file with no
  ending outside a library, or in the kit or the form package (rule `holds`). A library's file named for its module,
  outside the kit and the form package, and one vendored from beep-effect are not asked. A file under `internal/` is
  not asked outside a UI package; in a UI package (`internal/uiPackages.ts`: a slice's web package, the client, the
  review kit, the kit, the form package and an app's `src/web/`) `internal/` is no exemption:
  `src/internal/` holds `identity.ts` and nothing else, and every other file under an `internal/` folder there, a
  nested `identity.ts` included, is refused and told to move to its module's folder, keeping its name where its
  ending is a kind its layer holds and taking the ending of its kind where it is not (explorations/ideal-architecture,
  decisions of 2026-11-29). The registry names no other file by its path, so nothing
  else is let off. In a slice's web package (the registry's `web` layer) a `.state.ts` is one machine: it exports
  `State`, `Message`, `Intent`, `initial` and `update`, its own cases and guards beside them, and each missing name is
  one line; and every file of that package, its tests included (`test/`, and a test beside its source), reads a web
  state file whole as `<Stem>State` (`import * as DraftState from "./Draft.state.ts"`, `import type * as` for types),
  so an import that picks names out of it, one of another name, an `export { … } from` that hands names on and an
  `export * from` that hands every name on flat are each one line, with the import to write (explorations/module-taxonomy, decisions of 2026-11-29 and 2026-11-30; a hand-on counts as a named pick by "a hand-on of a web state file counts as a named pick"). A
  specifier is resolved as node does, through the package's `exports` for its name
  (`@inventory/catalog-web/Upload/Upload.state` opens `Upload/Upload.state.ts`). The generated `test/Encoded.types.test.ts`, a
  dynamic `import()` and every other package are not read for it: the app, the client, the review
  region and the kit hold no `.state.ts`, and the review region's machine stays in `Draft/Act.rules.ts`. A domain's
  `.state.ts` is the domain's. The files that break the law today are listed in `ledgers/block-files.json`, one part a
  package, each with the number of the law's lines that name it, whatever rule said them; the number only falls, against
  the files there are and against main. Its rule `holds` reads every file of a UI layer's kind outside `internal/`
  and the tests, and the `.browser.ts` and `.runtime.ts` files of a foundation package of the kind browser
  (`@beep/browser`): each export is one its kind's file holds (the row's `uiHolds`), a tagged error and a type in every
  kind, and every other export is one line naming what it is and the file of its kind beside it (a literal constant in
  a `.atoms.ts` goes to the `.data.ts`, a function in a `.data.ts` to the `.rules.ts`, JSX in a `.data.ts` to named
  components the table names); a UI `.value.ts` exports the shape it is named for, a slice's root runtime its
  `<Context>Client` and `<context>Api`, and a hand-on from a file of another kind is one line too (the table:
  [architecture](architecture.md), "What a UI file holds"). The ledger was written for the rules `internal`, `state`
  and `holds` (`ledgers/block-files.reads.json`), and rose once when `state` joined and once when `holds` joined, each
  time by that rule's places alone (see "How a ledger rises once for a new rule"). In a domain and a
  contract it holds each block of `@alchemy.run/domain` to the file its ending names: a command and an event each in
  a file of its own, never in an aggregate's or a decision's file, in the module's `commands/` and `events/` whatever
  their count; a value or an id in `values/`, the file exporting the name it is named for and an id's file one id. An
  event's or a command's file is named for its tag, exports `Event` and `evolve` or `Command` and `decide`, and is read
  as a namespace: no file picks `Event` or `Command` out of it by name, a type included, and a domain's tests do not
  pick `decide` or `evolve` either. Each refusal names the file and what to write. Its tests are
  `packages/tooling/tool/cli/test/BlockFiles.test.ts`.
- **`laws boundaries`** holds which package may import which, and which kind of file of a context's package each
  importer may load. A domain and a contract export by one pattern key for each kind they open, `"./*.port":
  "./src/*.port.ts"`, and the law refuses a key there that names one file and a pattern of a kind the registry does not
  open to that layer (`exportedBy`). It resolves an import as node does, the key as written first, then the pattern
  with the longest prefix, so `@inventory/catalog-domain/Review/commands/DecideRow.command` is a command's file, and a
  screen that loads a port, a handler or an in-memory twin through a pattern is refused as through a key of its own.
  A host may declare another context's host and import from it each entry whose file is a `.table.ts`, and nothing
  else of it, a type, a `.relations.ts` and a test's import included, so a foreign key across contexts is typed
  (`docs/standards/tables.md`, TB-3); a `.table.ts` re-exports only another `.table.ts`. The optional `local` layer holds private browser tables.
  The [TB-4 worker rules](standards/tables.md#tb-4-drizzle-stays-out-of-contract-domain-kernel-and-web)
  restrict the browser database to `@beep/pglite/Database` and its sole consumer `@inventory/catalog-local`.
  The boundary check limits that package’s public entries to `./Workspace` and `./Draft`, refuses SQL in web
  code and checks for raw client re-exports. For D1, Drizzle (`drizzle-orm`,
  `drizzle-kit`, `@better-auth/drizzle-adapter`) is declared, or mapped by a `#` alias, only by `@beep/d1`,
  `@beep/better-auth`, `@beep/postgres`, a host and an app, never the root, and it and the entries that load it
  (`better-auth/adapters/drizzle`, `@alchemy.run/better-auth/Drizzle`) are imported, a type, a `require()` and a `#`
  alias included, only in those three drivers, a host, an app's `src/server/` and `cli/`, its `drizzle.config.ts`,
  `apps/inventory/test/server/` and `apps/model/src/` (`drizzleAppPlaces`); anywhere else, any code file of a contract, a domain, the kernel, a web package, a package's configuration or the
  root, it is refused with what to write instead (TB-4). Outside those places the app imports no host's `.table.ts`
  or `.relations.ts`, and a web package imports only `@beep/better-auth/Client` and `/ClientSchema` of the three drivers.
  The app imports a host, any entry and a type included, only on its server side: its `src/server/`, `cli/` and
  `drizzle.config.ts`, `apps/inventory/test/server/` and all of `apps/model/` (`hostAppPlaces`); the rest of it, its
  browser code, imports of the three drivers only that browser half too, each refusal saying where to move the file.
  Its tests are `packages/tooling/tool/cli/test/Boundaries.test.ts`.
- **`laws exports`** (run by the kit's own `check`, from its folder) holds the kit's keys into its vendored folders
  exact: every file under `src/components` and `src/hooks` has one key, every key names a file that exists, and no
  wildcard reaches into either folder, so a component added to the kit cannot be forgotten. The kit's house files
  are `laws pattern-keys`'. Its tests are `packages/tooling/tool/cli/test/Exports.test.ts`.
- **`laws identity`** (`identity:check`) checks the [eight identity rules](standards/identity.md) in the source of
  every owned workspace. A maker outside `src/internal/identity.ts` gets R1, including when it is aliased. `--write` repairs mechanical cases and formats the changed
  files. Before writing source, it checks all proposed names together. Declarations that would share a name
  stay for their author to distinguish. Both write modes check the resulting package source and report outstanding work. `--write --tests` converts
  old composer calls in the package's own `test/` and an app's `cli/test/`. Source comes from its `src/` and an app's `cli/src/` with the
  nearest package manifest as the boundary. Nested test, fixture and story sources are excluded. The reader follows
  local const bindings, literal object spreads, static member projections and literal arrays. It cannot enumerate
  the members of an imported object or the result of an arbitrary function. Such a spread or projection alone is
  insufficient evidence of a schema: real packages export lookup tables, helpers and literal lists this way.
  A schema-shaped method on an imported value is checked because schemas can be imported. The fixer leaves a
  receiver whose schema type depends on another file for the writer. A local ordinary object, function or literal
  can use the same method names. After a naming annotation only the documented schema operations and the imported
  `withStatics` helper preserve the name. A class or error lists its annotation fields explicitly and supplies a
  nonblank description. `--census` counts pending conversions across all owned workspaces, excluding valid
  persisted request-context keys. A block with a record the reader cannot resolve still needs a composer call
  at the block and counts in the bare-block column.
- **`laws internals`** reads every workspace against [the public-surface standard](standards/internals.md), PS-1
  to PS-14: its `exports`, every file under `src/` and `test/` (and an app's `cli/`), and each file's imports, with
  a key resolved as node resolves it. It lists each place that breaks a rule under the rule's name, a vendored one
  marked `(vendored)`; `--workspaces` and `--files` print what each workspace and file is. The root check runs
  `internals:check` and fails on each owned break. Its tests are
  `packages/tooling/tool/cli/test/Internals.test.ts`.
- **`laws pattern-keys`** (`pattern-keys:check`) holds a UI package's `exports` the way `laws boundaries` holds a
  domain's: every UI package (`internal/uiPackages.ts`: a slice's web package, the client, the review region, the kit
  and the form package; not the app, which exports nothing) exports one pattern key for each kind its layer opens
  (`exportedBy`), with the target the registry's maker writes, `.tsx` for a screen and a component
  (`"./*.component": "./src/*.component.tsx"`). It refuses a key that names one file, a pattern of a kind the layer
  does not open, an opened kind's key with another target and a target that is not one path, each at its line of
  `package.json` with what to write instead. Kept by name: `./package.json`, the kit's two stylesheets and
  `./StorageTwin`, catalog-web's `./CsvCorpus` and `./XlsxParityCases`, the client's `./TestWorld`, review's `./fixtures/*`
  (`patternKeysExceptions`), and the kit's keys into its vendored folders, which `laws exports` holds exact. Today's
  exact keys are each package's `ledgers/pattern-keys.json`, a line for each file a key names, which only goes. A
  library (the kit and the form package) may open component, atoms, rules, browser, data, hook, value and runtime, the
  kinds other packages read of either, counted at step 8 of goals/ui-grammar; each of the two opens only its own row,
  the kinds read of it (`libraryOpens`, `internal/uiPackages.ts`): the kit `./*.component`, `./*.atoms`, `./*.rules`,
  `./*.browser`, `./*.data` and `./*.hook`, so its values and runtime files are read by path in its own tests; the
  form package `./*.rules`, `./*.value`, `./*.runtime`, `./*.atoms` and `./*.browser`, so its component and hook files
  are read by path in its own tests. A key of a kind only the other opens (the form package's `./*.component`) is
  refused. The client, the one package of its layer, opens atoms, runtime, rules, browser and
  schema, the kinds other packages read of it, counted at step 9 (`exportedBy`). The review region, the one package of
  its layer, opens value, rules, component, data, atoms, hook and browser, counted at step 10, so its runtime files are
  read by path in its own tests; since that step it names no file by an exact key but `./fixtures/*`, kept by name,
  and holds no ledger of the law. A slice's web package may open screen, component, atoms, runtime, rules, data and
  state, and value and browser since step 11 (access-web's `SessionView` and its sign-in and storage calls, read by
  the app), each once another package reads a file of it; its hook, main and form files stay closed. access-web opens
  screen, component, atoms, runtime, data, value and browser; since step 11 it names no file by an exact key and holds
  no ledger of the law. No source file is read. Its tests are `packages/tooling/tool/cli/test/PatternKeys.test.ts`.

**Not checked by the profile**, and still rules:

- **Look up file content with `R.get(table, key)`** (an Option; `import * as R from "effect/Record"`, so
  TypeScript's `Record<K, V>` stays usable). A plain `table[key]` finds `constructor` and `toString` when a cell
  says so: that is an HTTP 500 the type-check does not see.
