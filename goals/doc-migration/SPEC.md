---
type: Goal
title: "doc-migration"
description: Every package of our own taken to the documentation standard, one pull request per package, until each law's ledger reads zero.
status: active
from: explorations/documentation
---

# `doc-migration`

Graduated from [the documentation exploration](../../explorations/documentation/README.md) on 2026-12-03. The plan is its
[brief](../../explorations/documentation/BRIEF.md); the research is its eleven reports.

## Objective

Each ledger that `doc-standard` wrote reads zero and is deleted: every export of our own has a block in the
layout, every dual has its overload blocks, every example runs, every category is one of the thirteen, no comment
carries provenance or a path, and no schema says its summary twice.

## Non-goals

The vendored kit's files; a change to what any code does, beyond a rename or an extraction the loop proposed and a person read; the site.

## Constraints

- One pull request per package and per sweep, through the merge gate.
- Fixers first, then what needs a reader. A one-line `@example` that teaches nothing is deleted, not converted.
- A reason found in a comment that records a real decision becomes a decision file with a pointer, not a deletion.
- Waits on `doc-standard` and `doc-loop`.

## Acceptance

- [ ] Every ledger of the documentation laws is empty and removed, and `bun run check` passes without them. The
      `ts check` allowance stays ([decision](../../explorations/documentation/decisions/2026-12-05-the-ts-check-allowance-stays-outside-the-ledger-box.md)).
- [ ] `rg '@(param|returns|typeParam|example|since|stability)\b'` over our own source finds nothing.
- [ ] `bun run beep docs model` reports no export without a category and no dual without its overload blocks.
- [ ] `bun run test` runs every example.
- [ ] PLAN.md names each package with the pull request that closed it.

## Decisions

All in [the exploration's `decisions/`](../../explorations/documentation/decisions/); `bun run beep decisions list explorations/documentation`
prints them. The ones this goal builds on:

- [four goals in order](../../explorations/documentation/decisions/2026-12-03-documentation-four-goals-in-order.md)
- [an example is a titled fence run as a test](../../explorations/documentation/decisions/2026-12-03-an-example-is-a-titled-fence-run-as-a-test.md)
- [no path in a comment](../../explorations/documentation/decisions/2026-12-03-no-path-in-a-comment-code-is-named-or-linked.md)
- [one record per shape](../../explorations/documentation/decisions/2026-12-03-a-shape-is-one-record-and-every-export-has-a-category.md)
