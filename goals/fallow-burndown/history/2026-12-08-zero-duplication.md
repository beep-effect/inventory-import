---
type: History
title: Zero duplication, merged with main, and both gates
description: Step 5's branch merged with main 37d0671f1, its similar-code verdicts recovered and committed, the OpenAPI test helpers shared, and Benjamin's six held answers recorded.
---

# Zero duplication, merged with main, and both gates

Branch `fallow-burndown/zero-duplication-rebased` (the pull request's branch; `fallow-burndown/zero-duplication`
stopped at `a094a73f0` when a force push was refused). Fallow 3.53.0, the version the root's catalog pins.

Step 5's aim in this pull request: bring `fallow dupes` to zero clone groups and leave no similar-code candidate open,
in one pull request.

## What this round did

- **Merged main `37d0671f1`** into the branch (`57990fa58`), 153 commits of main. Eleven files conflicted. Each kept
  main's change on top of the branch's consolidation: main's `Struct.assign` in place of a spread in the catalog events,
  review's `Act.rules.ts` and the data-table scratchpad, with the branch's `evolveBy`, `whileOpen`, `A.difference` and
  `hiding` kept; main's line-at-a-time census pages in `Census.schema.ts`; main's `typedRule.ts` in
  `DeprecatedApis.check.ts`. Main's new `misused-spread` law reuses the branch's `unlistedCase` and `silencedCase`, and
  `typedRuleSilencings` delegates to `silencingsIn`, so the merge adds no copy of either. `docs/commands.md` was
  rebuilt from main's page plus the branch's three rows.
- **The OpenAPI document readers** (`documentAt`, `descriptionOf`, `isAllOf`) are one local test-support file of
  `@beep/schema`, exported as `@beep/schema/OpenApiDocument` and listed under `local` in its `vendor.json`; the access,
  catalog and Wire API-document tests import it
  ([decision](../../../explorations/fallow/decisions/2026-12-08-fallow-openapi-test-helpers-from-schema.md)).
- **The verdicts.** The committed `.fallow/similar-code-verdicts.json` held none: the first lane's verdicts were still
  uncommitted on tbk-worker when it stopped on a spend limit. They were copied from its worktree and committed:
  1,602 verdicts, each with its rationale. One more was written for the hosted scan's one open candidate (team's and
  organizationRole's columns).

## Measurements

| | Before (first lane, base `bda63a045`) | This round (merged with `37d0671f1`) |
| --- | --- | --- |
| Clone groups (`fallow dupes`) | 0, with the reviewed groups below | not measured on a workstation; `clones:check` runs in the pull request's "Check, test and build" |
| Similar-code candidates | 1,820 from a 135-slice scan, all consolidated (about 100) or given a verdict | 112 in the hosted whole-repository scan (run 48209348701), each with a verdict |
| Scan completeness | 61 of 67 first slices complete; one catalog-domain slice stays partial at fallow's 20-neighbour cap | partial: comparison stopped at 998,991 pairs; extraction and embedding partial (functions outside extraction limits, truncated by the provider) |

`bun run beep ci similar-code` on the hosted discovery: "each of the 112 candidates of 1 discoveries has a verdict",
with the partial-discovery warning. Verdicts for candidates the hosted scan did not list are kept: the scan is partial,
and the pull request's own scan (`--changed-since`) may list them.

### Verdicts by outcome

| Outcome | Count |
| --- | ---: |
| related-but-distinct | 1,257 |
| intentional-duplication | 285 |
| unrelated | 61 |

## Reviewed clone groups (`duplicates.ignoredClones` in `.fallowrc.jsonc`)

Nineteen fingerprints, each with its reason beside it in `.fallowrc.jsonc`: nine vendored overload pairs in
`modeling/utils` (byte-identical to upstream); the review test oracle's own group-act classifier; theme.css's
`unicode-range` of two `@font-face` rules; `AuthRefusalCode`'s literals and Encoded companion; the action notices'
cases in catalog-domain and review; `DecideRow`'s two refusal branches, each with its own mutants; the count-with-noun
pair in catalog-domain and review
([decision](../../../explorations/fallow/decisions/2026-12-08-fallow-plural-helper-pair-stays-an-ignore.md)); the Better
Auth relations of D1 and the PostgreSQL trial (two); and the Better Auth column kinds of each database (two). Two folders
are left out whole: the vendored shadcn components and `packages/patches/test`.

## Benjamin's answers this round

All six held questions, by dialog, each as recommended:

- [The similar-code review is a required check](../../../explorations/fallow/decisions/2026-12-08-fallow-similar-code-review-is-required.md),
  added to main's required checks once this pull request lands.
- [A partial scan warns](../../../explorations/fallow/decisions/2026-12-08-fallow-partial-similar-code-scan-warns.md);
  the description of `ci similar-code` now says so.
- [The catalog model lock is re-locked](../../../explorations/fallow/decisions/2026-12-08-fallow-catalog-model-lock-relocked.md)
  for 37 invariants written through shared helpers.
- [The plural pair stays an ignore](../../../explorations/fallow/decisions/2026-12-08-fallow-plural-helper-pair-stays-an-ignore.md).
- [`@beep/xlsx` keeps its test-workbook export](../../../explorations/fallow/decisions/2026-12-08-fallow-xlsx-test-workbooks-exported.md).
- [`built` and `within` stay apart](../../../explorations/fallow/decisions/2026-12-08-fallow-built-and-within-stay-apart.md).

## Not verified

- Nothing heavy ran on a workstation this round: no type-check, law, test or `fallow dupes` after the merge. The pull
  request's hosted CI is the check.
- Which tests cover each shared implementation is not listed here; the first lane's per-package runs are in its
  history entries.
- Pruning verdicts to the current candidates waits for a complete scan.
