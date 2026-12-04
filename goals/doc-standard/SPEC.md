---
type: Goal
title: "doc-standard"
description: The documentation standard written down, a port of Effect's jsdocs checker that writes a JSON model of every export, the laws that hold the standard with ledgers, the example runner and the fixers.
status: active
from: explorations/documentation
---

# `doc-standard`

Graduated from [the documentation exploration](../../explorations/documentation/README.md) on 2026-12-03. The plan is its
[brief](../../explorations/documentation/BRIEF.md); the research is its eleven reports.

## Objective

A doc block, a comment and a `@category` here each have one written rule, and `bun run check` holds every rule a
syntax tree can decide. `bun run beep docs model` writes one JSON record for each export, with its sections, titled
examples, resolved links, category, module kind and form. Every example in a doc block is type-checked and run. Each
law starts with a ledger of what breaks it today, and that ledger is the audit the migration works down.

## Non-goals

Migrating the code to the standard beyond the first slice (`doc-migration`); the stale queue and the loop
(`doc-loop`); the site (`doc-site`); docgen in any form; a law that judges prose; a model call in CI; a change to
the vendored kit's files.

## Constraints

- Schema first: the model's schema, then the extractor's service contract, then the implementation.
- Everything run is an `effect/cli` command on `bun run beep docs` (`docs/standards/commands-only.md`).
- Each law is a `*.check.ts` beside the others, with a ledger that may rise once for the new rule and then only
  falls (`docs/laws.md`).
- The extractor reads the syntax tree and never imports the module it documents.
- The kit's hashed files are left out of every law and of the fixers.
- If ts-morph cannot read this TypeScript 7 project, or the port does not fit the law machinery, the goal stops and
  reports.

## Acceptance

- [x] The thirteen categories are placed by hand on every export of `packages/catalog/domain`, and the decision
      tests of `getters`, `converting` and `constructors` are rewritten from what was found; a value that had to be
      added or split has its decision file.
- [x] `docs/standards/documentation.md` states each rule with its check and is listed in
      `docs/standards/index.md`; `docs/building.md` ("Comments and documentation") and
      `docs/standards/engineering.md` no longer ask for `@example` or for a comment to name its decision in prose;
      `bun run beep docs check` passes.
- [x] A skill teaches the layout, and the `backend`, `frontend` and `domain` agent files name it.
- [x] `bun run beep docs model` writes a model that decodes against its schema for every package, with a module
      record, a record per overload of a dual, a schema and its twin as one record, and the `kind` and `form`
      facets; a test holds each of those on a fixture.
- [x] `bun run check` runs a law for each of: a block on every export (a twin exempt); the layout and the allowed
      tags; `@see {@link}` targets; the overload blocks of a dual; the closed category list and its generated
      values; the annotation lead of a schema or block; provenance and paths in comments; the decision pointer and
      its `governs` list; the `// hazard:` form. Each has a test with a passing and a failing fixture, a ledger, and
      an entry in `docs/laws.md`.
- [x] Every `ts` fence in a doc block is type-checked and run in the test tier; a fence with a wrong `// =>` line
      fails `bun run test`, shown once in the pull request.
- [x] The fixers exist as commands and are idempotent (a second run changes nothing): the annotation lead, the
      generated categories, removal of the refused tags.
- [x] `packages/catalog/domain` is at zero in every documentation ledger.

The [acceptance audit](history/2026-12-03-acceptance-audit.md) records the merge receipts and the checks still open.

## Decisions

All in [the exploration's `decisions/`](../../explorations/documentation/decisions/); `bun run beep decisions list explorations/documentation`
prints them. The ones this goal builds on:

- [the tool is a port of Effect's jsdocs](../../explorations/documentation/decisions/2026-12-03-the-tool-is-a-port-of-effects-jsdocs.md)
- [parameter tags are forbidden](../../explorations/documentation/decisions/2026-12-03-param-returns-and-typeparam-tags-are-forbidden.md)
- [a dual has a shared block and one on each overload](../../explorations/documentation/decisions/2026-12-03-a-dual-has-a-shared-block-and-a-block-on-each-overload.md)
- [the annotation is the summary of a schema or block](../../explorations/documentation/decisions/2026-12-03-the-annotation-is-the-summary-of-a-schema-or-block.md)
- [an example is a titled fence run as a test](../../explorations/documentation/decisions/2026-12-03-an-example-is-a-titled-fence-run-as-a-test.md)
- [@since and @stability wait](../../explorations/documentation/decisions/2026-12-03-since-and-stability-wait-for-a-versioned-package.md)
- [a category is the role](../../explorations/documentation/decisions/2026-12-03-a-category-is-the-role-and-kind-and-form-are-generated.md)
- [the category list](../../explorations/documentation/decisions/2026-12-03-the-category-list-is-thirteen-values.md)
- [the tests of getters, converting and constructors](../../explorations/documentation/decisions/2026-12-03-the-tests-of-getters-converting-and-constructors.md)
- [one record per shape](../../explorations/documentation/decisions/2026-12-03-a-shape-is-one-record-and-every-export-has-a-category.md)
- [no provenance, one checked pointer](../../explorations/documentation/decisions/2026-12-03-a-comment-carries-no-provenance-but-one-checked-pointer.md)
- [no path in a comment](../../explorations/documentation/decisions/2026-12-03-no-path-in-a-comment-code-is-named-or-linked.md)
- [a decision lists what it governs](../../explorations/documentation/decisions/2026-12-03-a-decision-a-pointer-names-lists-what-it-governs.md)
- [the hazard form](../../explorations/documentation/decisions/2026-12-03-a-hazard-is-marked-in-a-body-and-is-gotchas-on-a-declaration.md)
- [prose comments stay](../../explorations/documentation/decisions/2026-12-03-prose-comments-stay-and-the-loop-proposes.md)
- [the brief matches](../../explorations/documentation/decisions/2026-12-03-the-documentation-brief-matches.md)
