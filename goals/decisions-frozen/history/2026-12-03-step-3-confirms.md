---
type: History
title: "Step 3, confirming a delegated decision"
description: "The confirmation check, outstanding choices, and the older decisions whose prose records delegation."
from: goals/decisions-frozen
---

# Confirming a delegated choice

The new answered decision lists distinct whole decision identifiers under `confirms:`. The checker and
`bun run beep decisions list --unconfirmed [packet...]` use the same checked links. Packet selection filters
the choices printed after confirmations from all packets have been collected. The freeze refuses adding a
confirmation to any existing decision. The target needs no edit. The document type registry was absent on
this branch and on the local `origin/main` at the start.

## Independent count

A case-insensitive multiline `rg -ilU` count over decision files gave the rows below, allowing whitespace
between words. For the first four spellings the phrase ends in “to the orchestrator”. Checking for
`^chose: orchestrator` and `^confirms:` found zero files. A mere mention of delegation, or a quotation
counting how often “the orchestrator chose” appeared, does not establish that this decision was delegated.

| Wording in the body | Every folder | Ideal architecture |
| --- | ---: | ---: |
| Benjamin delegated this decision | 45 | 19 |
| Benjamin delegated these decisions | 2 | 1 |
| Benjamin delegated the night's decisions | 2 | 0 |
| He had delegated that night's decisions | 1 | 1 |
| Orchestrator session reported that Benjamin had delegated decisions to it | 5 | 0 |
| Total distinct files | 55 | 21 |

The five reported cases already carry a confirmation in prose. The list counts only an answered decision's
outgoing `confirms:` as a structured confirmation. [Benjamin chose to keep the five lines as written](../../../explorations/knowledge-format/decisions/2026-12-03-the-five-confirmed-lines-stay-as-written.md).

## Every folder

```text
Unconfirmed delegated choices (0):
Confirmed delegated choices (0):
Confirmed choices without who-chose fields (0):
Cannot tell who chose from fields; legacy evidence of delegation (55):
  decisions/2026-12-01-a-refused-box-keeps-its-reason-when-left.md
  decisions/2026-12-01-a-workbook-whose-main-part-is-renamed-is-read.md
  decisions/2026-12-01-access-contract-api-descriptions-next.md
  decisions/2026-12-01-ai-turned-off-is-said-as-off-not-as-a-missing-key.md
  decisions/2026-12-01-better-auth-parts-before-csv-and-vocabulary.md
  decisions/2026-12-01-better-auth-refusal-words-wait-for-access-web.md
  decisions/2026-12-01-better-auth-test-fetch-stand-in-is-a-promise-entry-point.md
  decisions/2026-12-01-the-50000-row-confirm-test-gets-240-s-and-a-turn-before-a-late-statement.md
  decisions/2026-12-01-when-the-ai-calls-cannot-be-counted-the-rules-answer.md
  decisions/2026-12-01-when-the-records-cannot-be-reached-the-person-is-told-what-was-not-done.md
  explorations/ideal-architecture/decisions/2026-12-01-a-defect-is-named-at-its-place.md
  explorations/ideal-architecture/decisions/2026-12-01-a-failure-may-be-a-defect-only-where-right-code-or-a-good-deploy-rules-it-out.md
  explorations/ideal-architecture/decisions/2026-12-01-a-storage-failure-is-one-kernel-refusal.md
  explorations/ideal-architecture/decisions/2026-12-01-a-storage-refusal-where-no-person-waits-stays-a-named-defect.md
  explorations/ideal-architecture/decisions/2026-12-01-app-path-waits-for-the-app-web-modules.md
  explorations/ideal-architecture/decisions/2026-12-01-catalog-hosts-defects-lane-splits-at-its-ports.md
  explorations/ideal-architecture/decisions/2026-12-01-each-cli-law-keeps-its-own-reading-of-a-test-file.md
  explorations/ideal-architecture/decisions/2026-12-01-infras-defects-lane-builds-quality-shortlist-part-17.md
  explorations/ideal-architecture/decisions/2026-12-01-item-instance-and-write-mark-parsers-go-in-catalog-domain.md
  explorations/ideal-architecture/decisions/2026-12-01-lane-f-keeps-the-contract-callers-for-their-lanes.md
  explorations/ideal-architecture/decisions/2026-12-01-lane-f-ships-say-error-after-545.md
  explorations/ideal-architecture/decisions/2026-12-01-ontologys-defects-lane-builds-the-machines-typed-failures.md
  explorations/ideal-architecture/decisions/2026-12-01-the-cli-reads-a-tools-answer-through-one-reader-per-codec.md
  explorations/ideal-architecture/decisions/2026-12-01-the-clis-laws-read-parser-nodes-through-oxcs-types.md
  explorations/ideal-architecture/decisions/2026-12-01-the-field-registry-holds-label-word-and-required.md
  explorations/ideal-architecture/decisions/2026-12-01-the-form-reads-tanstacks-store-by-an-override.md
  explorations/ideal-architecture/decisions/2026-12-01-the-model-workers-faults-are-the-records-not-reached.md
  explorations/ideal-architecture/decisions/2026-12-01-the-model-workers-faults-are-typed-in-the-catalog-lane.md
  explorations/ideal-architecture/decisions/2026-12-01-the-reviews-five-outcomes-move-to-the-contract.md
  explorations/ideal-architecture/decisions/2026-12-01-the-step-9-list-is-drawn-up-now-and-waits-for-benjamin.md
  explorations/ideal-architecture/decisions/2026-12-02-a-switch-counts-only-declared-words.md
  explorations/module-taxonomy/decisions/2026-12-01-an-in-memory-union-sits-in-the-rules-file-that-reads-it.md
  explorations/module-taxonomy/decisions/2026-12-01-the-clients-call-runtime-is-call-runtime.md
  explorations/module-taxonomy/decisions/2026-12-01-the-clients-toasts-live-in-toast-browser.md
  explorations/module-taxonomy/decisions/2026-12-01-the-review-regions-two-write-props-are-keepstate-and-keepact.md
  explorations/module-taxonomy/decisions/2026-12-02-access-web-opens-its-value-and-browser-files.md
  goals/quality-shortlist-build/decisions/2026-12-01-a-check-keeps-its-own-log-and-never-guesses-its-record.md
  goals/quality-shortlist-build/decisions/2026-12-01-a-confirm-refused-for-a-changed-item-names-what-it-knows.md
  goals/quality-shortlist-build/decisions/2026-12-01-a-malformed-earliest-membership-signs-in-with-no-organization.md
  goals/quality-shortlist-build/decisions/2026-12-01-a-second-start-up-budget-on-laws-help.md
  goals/quality-shortlist-build/decisions/2026-12-01-keep-or-replace-shows-the-stored-values.md
  goals/quality-shortlist-build/decisions/2026-12-01-the-client-keeps-finite-versions.md
  goals/quality-shortlist-build/decisions/2026-12-01-the-orchestrator-gives-the-word-for-rows-9-10-12-15-18.md
  goals/quality-shortlist-build/decisions/2026-12-01-the-restore-warning-counts-utf-8-bytes.md
  goals/quality-shortlist-build/decisions/2026-12-01-the-shared-form-submit-stays-one-run-at-a-time.md
  goals/schema-and-unions/decisions/2026-12-01-c06-keeps-sixteen-lines.md
  goals/schema-and-unions/decisions/2026-12-01-part-10-keeps-two-rule-tables.md
  goals/schema-and-unions/decisions/2026-12-01-part-12-types-the-boundaries-words.md
  goals/schema-and-unions/decisions/2026-12-01-part-9-keeps-twenty-lines.md
  goals/schema-and-unions/decisions/2026-12-01-part-9d-keeps-three-lines.md
  goals/schema-and-unions/decisions/2026-12-01-part-9e-keeps-the-version-sync-flags.md
  goals/schema-and-unions/decisions/2026-12-01-part-9f-keeps-the-config-sync-flags.md
  goals/schema-and-unions/decisions/2026-12-02-ledgers-emptied-before-steps-6-and-7-close.md
  goals/schema-and-unions/decisions/2026-12-02-part-17-keeps-files-stop.md
  goals/schema-and-unions/decisions/2026-12-02-part-18-footer-words-codec.md
```

## Ideal architecture

```text
Unconfirmed delegated choices (0):
Confirmed delegated choices (0):
Confirmed choices without who-chose fields (0):
Cannot tell who chose from fields; legacy evidence of delegation (21):
  explorations/ideal-architecture/decisions/2026-12-01-a-defect-is-named-at-its-place.md
  explorations/ideal-architecture/decisions/2026-12-01-a-failure-may-be-a-defect-only-where-right-code-or-a-good-deploy-rules-it-out.md
  explorations/ideal-architecture/decisions/2026-12-01-a-storage-failure-is-one-kernel-refusal.md
  explorations/ideal-architecture/decisions/2026-12-01-a-storage-refusal-where-no-person-waits-stays-a-named-defect.md
  explorations/ideal-architecture/decisions/2026-12-01-app-path-waits-for-the-app-web-modules.md
  explorations/ideal-architecture/decisions/2026-12-01-catalog-hosts-defects-lane-splits-at-its-ports.md
  explorations/ideal-architecture/decisions/2026-12-01-each-cli-law-keeps-its-own-reading-of-a-test-file.md
  explorations/ideal-architecture/decisions/2026-12-01-infras-defects-lane-builds-quality-shortlist-part-17.md
  explorations/ideal-architecture/decisions/2026-12-01-item-instance-and-write-mark-parsers-go-in-catalog-domain.md
  explorations/ideal-architecture/decisions/2026-12-01-lane-f-keeps-the-contract-callers-for-their-lanes.md
  explorations/ideal-architecture/decisions/2026-12-01-lane-f-ships-say-error-after-545.md
  explorations/ideal-architecture/decisions/2026-12-01-ontologys-defects-lane-builds-the-machines-typed-failures.md
  explorations/ideal-architecture/decisions/2026-12-01-the-cli-reads-a-tools-answer-through-one-reader-per-codec.md
  explorations/ideal-architecture/decisions/2026-12-01-the-clis-laws-read-parser-nodes-through-oxcs-types.md
  explorations/ideal-architecture/decisions/2026-12-01-the-field-registry-holds-label-word-and-required.md
  explorations/ideal-architecture/decisions/2026-12-01-the-form-reads-tanstacks-store-by-an-override.md
  explorations/ideal-architecture/decisions/2026-12-01-the-model-workers-faults-are-the-records-not-reached.md
  explorations/ideal-architecture/decisions/2026-12-01-the-model-workers-faults-are-typed-in-the-catalog-lane.md
  explorations/ideal-architecture/decisions/2026-12-01-the-reviews-five-outcomes-move-to-the-contract.md
  explorations/ideal-architecture/decisions/2026-12-01-the-step-9-list-is-drawn-up-now-and-waits-for-benjamin.md
  explorations/ideal-architecture/decisions/2026-12-02-a-switch-counts-only-declared-words.md
```

## Round 1 review

The git fixtures reproduced an existing open file gaining a confirmation, a witness with no chooser, a whole supersession invalidating the frozen confirmation, and an explicitly confirmed older file disappearing from the list. A confirmation now starts in a new Benjamin decision. Whole supersession preserves the list and prints the former witness beside the outstanding choice. Partial supersession keeps the witness active. Explicitly confirmed older files have their own count even when their prose says nothing about delegation.

The public list refuses the two report flags together, decodes a partial answer, and has fixtures for packet selection and all five legacy spellings. The schema generation test and finding case types cover the new shapes. The acceptance text and generated help name the freeze exceptions. Both real command outputs above matched the merged tree byte for byte and an independent multiline search counted 55 and 21 files. The optional large-body memory improvement is deferred. Reading compact metadata incrementally would require changing the shared corpus and inventory pipeline, and the current corpus completes both reports in seconds.

## Round 2 integration with the closed document types

At main commit `4e52ada49`, the Decision schema refused even a valid `confirms` list as an undeclared key.
Decision now declares the optional key with the same whole-decision list schema as the decision checker.
The other fourteen types refuse it. The full command prints one decision diagnostic for a sentence under
`confirms` and one for a list naming a missing decision. The key matrix checks both the individual members
and the union, and the generation test covers the optional field.

Both command outputs still match the listings above. Independent multiline `rg` searches returned
45, 2, 2, 1 and 5 files for the five spellings in table order (55 total), and 19, 1, 0, 1 and 0 in
ideal architecture (21 total). Neither scope contained a structured delegated choice or confirmation.

## Round 2 review fixes

The merged tree held 689 dated Decision documents and zero Decision documents elsewhere in the corpus.
The decisions check now refuses a misplaced Decision at its type line and shows a dated destination.
The check and list use the corpus's Git inventory. It includes tracked files and untracked files that
Git does not ignore, and drops tracked files deleted from disk. A local ignored file can neither
resolve a confirmation nor serve as its witness. The standalone report also prints and skips a witness
that the freeze refuses.

The regression fixtures cover misplaced confirmations naming missing and existing targets, ignored
targets and witnesses, two active witnesses for one choice, and an unresolved target on a superseded
witness. The SPEC, help and freeze repair specify that a newly added key must be declared by Decision,
with the five who-chose keys and confirms excluded. The two command listings above still match in full.
Independent multiline searches across 689 dated files and 219 ideal-architecture files returned the
five counts in the table above.
