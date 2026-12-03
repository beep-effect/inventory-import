---
type: Brief
title: Brief
description: A documentation standard modelled on Effect's, held by a ported checker and its laws, kept true by a stale queue and a loop, reached by an audit and a migration, and published as a static reference with JSON-LD and llms.txt.
---

# Brief

## Problem

Documentation here is written to a loose rule and checked by almost nothing. 93.8% of 8,794 exports carry a doc
block, but no law requires one, nothing compiles or runs the 716 `@example` tags and 82 fences, and the tags in use
follow no list: 60 `@category` values, a third of which repeat the file's ending, and 754 `@since` tags that all
read 0.0.0 ([research 04](research/04-this-repository-census.md), [10](research/10-a-category-taxonomy.md)).

Benjamin's three fears each have a count. Staleness: about 1,000 comment lines carry a date, a name, a goal path or
a step number, and at least 19 of the paths are already wrong. Comments standing in for code: 22% of a judged sample
of line comments restate the code or stand in for a name ([research 11](research/11-a-judged-sample-of-comments.md)).
Text written twice: 1,079 schemas and blocks say the same thing in a JSDoc summary and in an annotation
([research 05](research/05-annotations-as-documentation.md)).

Effect has solved the layout half. Its checker, `@effect/jsdocs`, holds a fixed layout (a lead, **When to use**,
**Details**, **Gotchas**, titled examples), resolves every `@see {@link}`, runs every example as a test and writes a
JSON model that a site can render ([research 01](research/01-effect-docgen.md),
[02](research/02-effect-jsdoc-conventions.md)). It is private to Effect's repository, so it is ported, and this
repository's own rules are added to it.

## Appetite

Four goals, each of which can merge and stop on its own
([four goals in order](decisions/2026-12-03-documentation-four-goals-in-order.md)). `doc-standard` and `doc-loop` are a few
sessions each. `doc-migration` is the large one, one pull request per package over 35 packages, and is bounded by
its ledgers: it is done when each reads zero. `doc-site` is a few sessions once one package is migrated. If the
port of the checker does not fit the type-check or the law machinery as sketched, `doc-standard` stops and reports.

## Sketch

### The standard

- **A doc block** is a lead sentence, then **When to use**, **Details** and **Gotchas** in that order, each at most
  once, then titled **Example (Title)** fences, then tags. The tags allowed are `@see`, `@deprecated`, `@default`
  and `@category`. `@param`, `@returns`, `@typeParam`, `@example`, `@since` and `@stability` are refused
  ([parameter tags](decisions/2026-12-03-param-returns-and-typeparam-tags-are-forbidden.md),
  [examples](decisions/2026-12-03-an-example-is-a-titled-fence-run-as-a-test.md),
  [since](decisions/2026-12-03-since-and-stability-wait-for-a-versioned-package.md)).
- **An example** is a `ts` fence that is type-checked and run in the test tier, with `// =>` lines as assertions.
- **A link** is `@see {@link X} for <purpose>`, and every target resolves to an export.
- **A dual** has one shared block on the export and a short block on each overload: its form and one example in
  that form ([dual](decisions/2026-12-03-a-dual-has-a-shared-block-and-a-block-on-each-overload.md)).
- **A schema or a model block** takes its lead from its annotation `description`; a fixer writes the lead and a law
  refuses drift ([annotation](decisions/2026-12-03-the-annotation-is-the-summary-of-a-schema-or-block.md)). A schema
  and its type twin are one record, and the twin has no block
  ([one record](decisions/2026-12-03-a-shape-is-one-record-and-every-export-has-a-category.md)).
- **A category** is one of thirteen roles; the module kind and the declaration's form are derived facets, and the
  tag is generated where the form decides
  ([role](decisions/2026-12-03-a-category-is-the-role-and-kind-and-form-are-generated.md),
  [list](decisions/2026-12-03-the-category-list-is-thirteen-values.md)).
- **A comment** carries no date, name, goal, step or pull request number and no repository path. Code is named in
  backticks or linked. A decision is named as `decision: <slug>`, and that decision lists what it governs. A hazard
  is `// hazard:` in a body and **Gotchas** on a declaration. Prose `//` stays allowed
  ([provenance](decisions/2026-12-03-a-comment-carries-no-provenance-but-one-checked-pointer.md),
  [paths](decisions/2026-12-03-no-path-in-a-comment-code-is-named-or-linked.md),
  [governs](decisions/2026-12-03-a-decision-a-pointer-names-lists-what-it-governs.md),
  [hazard](decisions/2026-12-03-a-hazard-is-marked-in-a-body-and-is-gotchas-on-a-declaration.md),
  [prose](decisions/2026-12-03-prose-comments-stay-and-the-loop-proposes.md)).

### Goal 1, `doc-standard`

1. The category list applied to catalog-domain by hand, the tests of `getters`, `converting` and `constructors`
   sharpened on it.
2. `docs/standards/documentation.md` with each rule and its check; `docs/building.md`, "Comments and
   documentation", `docs/standards/engineering.md` and the law headers' own rule changed to match; a skill that
   teaches the layout.
3. The model and the extractor: `bun run beep docs model`, a port of `@effect/jsdocs` on ts-morph, schema first.
   Added to Effect's model: a module record, a block per overload, the merged twin, the kind and form facets, the
   annotation fields of a schema ([research 08](research/08-json-ld-and-llms-txt.md), part E).
4. The laws, each a `*.check.ts` with a ledger that may rise once and then only falls: a block on every export; the
   layout and tag list; link targets; the overload blocks; the category list and its generated values; the
   annotation lead; provenance and paths in comments; the decision pointer and `governs`; the hazard form.
5. The example runner in the test tier.
6. The generators and fixers as commands: the annotation lead, the generated categories, removal of the refused
   tags.

### Goal 2, `doc-loop`

`bun run beep docs stale`, a code hash per export with no model, and `bun run beep docs loop <package>`, one lens
verified on Opus and fixed on Codex or Junie, one pull request per package
([loop](decisions/2026-12-03-the-loop-is-a-stale-queue-and-a-command-per-package.md)). The lens covers what no law
decides: whether an example teaches, whether a comment restates or excuses, whether prose still matches the code,
and the written categories.

### Goal 3, `doc-migration`

The ledgers of goal 1 are the audit. Sweeps run in this order, each a pull request per package: the fixers (refused
tags out, categories generated, twins folded, annotation leads written); provenance and paths rewritten; `@example`
tags rewritten as run fences; overload blocks written; the loop's pass for categories and comments.

### Goal 4, `doc-site`

`apps/docs` on `effect/ui`, prerendered with no client script, public
([site](decisions/2026-12-03-the-site-is-its-own-app-on-effect-ui.md),
[static](decisions/2026-12-03-the-reference-is-static-html.md),
[public](decisions/2026-12-03-the-reference-is-public.md)). From the model: a page and a `.md` twin per module, an
`llms.txt` per package under a root one, and JSON-LD in schema.org terms checked as a graph
([agent files](decisions/2026-12-03-llms-txt-per-package-and-json-ld-in-schema-org.md)). The trial is in
`scratchpad/experiments/documentation-site/` ([research 09](research/09-a-trial-page-on-effect-ui.md)).

## Rabbit holes

- **TypeScript 7.** The repository type-checks with tsgo and has no classic compiler API. The extractor uses
  ts-morph 28, which bundles TypeScript 6 and is already a dependency of the CLI; whether it reads every file of a
  TypeScript 7 project is untested.
- **The twin merge** is not in Effect's model. Role is three exports (a value, a type and a namespace); the merge
  rule must name which one is the record.
- **Reading annotations.** A host or web module may not import outside Workers or the browser. The fixer reads the
  `description` from the syntax tree, not by importing the module.
- **Examples that need services.** A fence that needs D1 or a session cannot run as written. The runner needs a
  rule for it before the 716 tags are rewritten.
- **The vendored kit** is held by hashes and cannot change here: 667 tags and 305 fences stay as upstream writes
  them, and every law leaves the kit out.
- **`effect/ui` changes daily** (27 commits since its release). The site goal is last for that reason. A trial page
  trips thirteen root laws; two need a decision (below).
- **The decision pointer** cannot name an entry of a frozen `DECISIONS.md`, only a file of a `decisions/` folder.
- **Phone width.** The trial's three-column grid collapses at 390 px.

## No-gos

- No docgen: neither `@effect/docgen` nor beep-effect's fork.
- No law that judges prose, and no model call in CI.
- No own code ontology, and no ontology IRI on a page.
- No change to the vendored kit's files.
- No deploy by an agent: the site's deploy is the workflow's, on Benjamin's word.
- No `llms-full.txt`.

## Map

| Part | Goal | Standing |
| --- | --- | --- |
| The category list tried on catalog-domain | `doc-standard`, first slice | `packages/catalog/domain` exists; the list is research 10 |
| `docs/standards/documentation.md`, the skill | `doc-standard` | NET-NEW; `docs/building.md` and `engineering.md` exist and change |
| The model schema and the extractor | `doc-standard` | NET-NEW; `SchemaIndexExtract.task.ts` already reads JSDoc with ts-morph; the `docs` command group exists |
| The laws and their ledgers | `doc-standard` | NET-NEW checks in `packages/tooling/tool/cli/src/commands/Laws/`; `module-headers:check` exists |
| The example runner | `doc-standard` | NET-NEW; Effect's `@effect/doctest` is the model |
| Fixers and generators | `doc-standard` | NET-NEW commands |
| The stale queue and the loop command | `doc-loop` | NET-NEW; the package quality loop's lenses and verdicts are the model |
| The sweeps | `doc-migration` | every package under `packages/` and `apps/` |
| `apps/docs` | `doc-site` | NET-NEW; the trial in `scratchpad/experiments/documentation-site/` |
| Markdown twins, `llms.txt`, JSON-LD | `doc-site` | NET-NEW; `HtmlHead.jsonLd` is in `effect/ui` |
| Search | later, when the site is read by someone who asks for it | NET-NEW |
| `@since` and `@stability` | later, when a package is versioned | a command stamps them |

The first vertical slice is one package, catalog-domain, taken through the whole of goal 1: its categories placed,
its model written by the extractor, and every law run on it with a ledger.

## Deferred

- How an `effect/ui` component is exported under `missingPipeableSignature`, and whether a view helper that takes
  `h` first is exempt from the dual law: asked when `doc-site` begins, since `effect/ui` will have moved.
- Shiki for highlighting, a new dev dependency: asked when `doc-site` begins.
- Whether prose inside a function body should move into the nearest declaration's **Details**: after the loop has
  run on real packages.
- The rule for an example that needs a service: a question of `doc-standard`, step 5.
