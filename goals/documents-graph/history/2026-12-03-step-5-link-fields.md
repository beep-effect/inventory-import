---
type: History
title: Document link fields and their targets
description: The field definitions, findings, checks and fresh timings for the document graph.
from: goals/documents-graph
---

# Document link fields

The cached corpus resolves frontmatter values in memory. Body paths keep their existing meaning. A numbered step resolves to its plan row. The decisions law owns supersession pair checks and the decision-pointers law owns code declarations under `governs`. The only line beginning `decides:` is prose in the documentation brief. No frontmatter declares it.

## First run on the original documents

```text
docs graph  1313 documents in docs/, goals/, explorations/, decisions/ read as one corpus
docs graph  15 types, 15 of them of the fifteen a schema declares; 6 documents name none
    Decision: 685
    History: 172
    Research: 101
    Reference: 99
    Plan: 66
    Goal: 63
    Standard: 40
    Brief: 22
    Guide: 17
    Exploration: 15
    Capture: 11
    Note: 7
    Decisions: 6
    Index: 2
    Glossary: 1
docs graph  7211 links outside code: 6747 to a file or folder that is there (6607 of them to a document), 0 to a path where nothing is, 464 outside the repository
docs graph  0 frontmatter blocks are no YAML mapping; 0 links name a path where nothing is
docs links  from: 404 values, 404 resolved
docs links  goals: 59 values, 59 resolved
docs links  supersedes: 12 values, 11 resolved
explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md:6  supersedes: The registry clause of 2026-11-29-tiers-in-the-cli-rest-sorted.md — frozen prose predates decision identifiers; takes Decision
docs links  superseded_by: 11 values, 11 resolved
```

`rg` found 404 files with lines beginning `from:` (63 goal SPECs), 15 with `goals:`, 11 with `supersedes:`, 11 with `superseded_by:`, 15 with `governs:` and one with `decides:`. Counting only the opening frontmatter blocks of the Markdown files listed by `git ls-files` gave 404 origin values, 59 goal slugs, 12 supersession values on 10 decisions and 11 inverse values on 11 decisions. The extra `supersedes:` occurrence is an example in a history. The 23 `governs` entries on 15 decisions name code. No value names a page under docs. Adding this history adds one resolved `from` edge.

One frozen decision uses prose where an identifier list is now required. The decisions law already preserves this exact file, key and value. It remains visible in both reports. All other missing and wrong-kind targets fail the check.

Report 03 names `prov:wasDerivedFrom` for `from` and `dcterms:replaces` for `supersedes`. It supplies no published name for the inverse fields `goals` and `superseded_by`. Their property remains absent pending the owner's choice.

## Final graph on this branch

```text
docs graph  1314 documents in docs/, goals/, explorations/, decisions/ read as one corpus
docs graph  15 types, 15 of them of the fifteen a schema declares; 6 documents name none
    Decision: 685
    History: 173
    Research: 101
    Reference: 99
    Plan: 66
    Goal: 63
    Standard: 40
    Brief: 22
    Guide: 17
    Exploration: 15
    Capture: 11
    Note: 7
    Decisions: 6
    Index: 2
    Glossary: 1
docs graph  7212 links outside code: 6748 to a file or folder that is there (6608 of them to a document), 0 to a path where nothing is, 464 outside the repository
docs graph  0 frontmatter blocks are no YAML mapping; 0 links name a path where nothing is
field links  from: 405 values, 405 resolved
    7 from non-goal documents to explorations/agent-metrics/README.md
    3 from non-goal documents to explorations/alchemy-domain/README.md
    15 from non-goal documents to explorations/documentation/README.md
    5 from non-goal documents to explorations/effect-test-services/README.md
    2 from non-goal documents to explorations/erp-ontology/README.md
    2 from non-goal documents to explorations/fallow/README.md
    13 from non-goal documents to explorations/i18n/README.md
    61 from non-goal documents to explorations/ideal-architecture/README.md
    10 from non-goal documents to explorations/identity/README.md
    9 from non-goal documents to explorations/knowledge-format/README.md
    2 from non-goal documents to explorations/merge-conflicts/README.md
    11 from non-goal documents to explorations/module-taxonomy/README.md
    9 from non-goal documents to explorations/observability/README.md
    1 from non-goal documents to explorations/repository-acceptance/README.md
    5 from non-goal documents to explorations/traits/README.md
    6 from non-goal documents to goals/alchemy-domain-uptake/SPEC.md
    1 from non-goal documents to goals/alchemy-off-the-pin/SPEC.md
    1 from non-goal documents to goals/alchemy-uptake/SPEC.md
    1 from non-goal documents to goals/change-classification/SPEC.md
    4 from non-goal documents to goals/ci-cache/SPEC.md
    3 from non-goal documents to goals/ci-speed/SPEC.md
    1 from non-goal documents to goals/contexts/SPEC.md
    2 from non-goal documents to goals/decisions-frozen/SPEC.md
    1 from non-goal documents to goals/defaults-at-boundaries/SPEC.md
    1 from non-goal documents to goals/defaults-closeout/SPEC.md
    2 from non-goal documents to goals/doc-standard/SPEC.md
    5 from non-goal documents to goals/documents-graph/SPEC.md
    7 from non-goal documents to goals/drizzle/SPEC.md
    1 from non-goal documents to goals/fallow/SPEC.md
    1 from non-goal documents to goals/focus-and-friction/SPEC.md
    11 from non-goal documents to goals/forms/SPEC.md
    1 from non-goal documents to goals/identity/SPEC.md
    1 from non-goal documents to goals/locale-foundations/SPEC.md
    10 from non-goal documents to goals/merge-conflicts/SPEC.md
    2 from non-goal documents to goals/package-quality-loop/SPEC.md
    1 from non-goal documents to goals/party-slice/SPEC.md
    6 from non-goal documents to goals/promise-ledger/SPEC.md
    1 from non-goal documents to goals/public-surface/SPEC.md
    9 from non-goal documents to goals/quality-shortlist-build/SPEC.md
    4 from non-goal documents to goals/quality/SPEC.md
    12 from non-goal documents to goals/redacted-audit/SPEC.md
    31 from non-goal documents to goals/reference-grade/SPEC.md
    1 from non-goal documents to goals/repository-acceptance/SPEC.md
    7 from non-goal documents to goals/root-scripts/SPEC.md
    28 from non-goal documents to goals/schema-and-unions/SPEC.md
    3 from non-goal documents to goals/test-services/SPEC.md
    1 from non-goal documents to goals/traits/SPEC.md
    21 from non-goal documents to goals/ui-grammar/SPEC.md
field links  goals: 59 values, 59 resolved
field links  supersedes: 12 values, 11 resolved
explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md:6  supersedes: The registry clause of 2026-11-29-tiers-in-the-cli-rest-sorted.md — frozen prose predates decision identifiers; takes Decision
field links  superseded_by: 11 values, 11 resolved
```

## Fresh runs on this workstation

Each sample starts a separate CLI process. Times are elapsed seconds; all twelve commands exited zero.

| Command | Before | After |
| --- | --- | --- |
| `bun run beep docs check` | 2.83, 2.83, 3.87 | 3.61, 3.12, 2.84 |
| `bun run beep docs graph` | 2.09, 1.58, 1.45 | 1.38, 1.61, 1.75 |

The graph timings include CLI startup and report rendering. Concurrent workstation activity varied between samples.

For the bare read, timing began immediately before requesting the uncached `Corpus.graph` and ended when the graph returned. Separate fresh processes ran the base reader (1090bff7) and this branch’s reader on the same 1,314 documents, including this history. The base reader took 661, 891 and 621 ms. The new reader took 829, 1,011 and 919 ms. These samples exclude startup, layer construction and rendering.

On this tree `goals/forms#7` returned `goals/forms/PLAN.md`, line 24. Its first cell begins with `7.` followed by the step title. Both this form and a number alone resolve. A heading with the same number creates no step.
