---
type: History
title: Catalog and usage adopt package identity
description: Catalog contract, domain and host and usage domain name declarations through their package composers.
date: 2026-12-03
---

Catalog contract, catalog domain, catalog host and usage domain now use a composer per workspace. The catalog
`Row` aggregate keeps its stream name. The schema for a row read from a file uses `ReadingRow`. Other names shared
by states, values and persisted events have prefixes on the state or value schemas. Tests pin both
`@inventory/catalog-domain/Actor/CurrentActor` and `@inventory/usage-domain/Actor/CurrentActor`.

The model tasks hash each domain's composer when they run proofs, Verify or mutation checks. The contract
declares the encoded types for seven schemas whose names bring them under the schema-types check.

The declaration codecs retain their generation hooks, checks, messages and equivalences. Names on the contract's
wire schemas keep the documented units, field descriptions and examples. Three OpenAPI components have their own
names so their examples stay with the fields they describe. `LeadDaysCount` is the vendor's lead time,
`ReorderAtCount` is the item's reorder point, and `NewSavedDecisions` gives the wire example for `set` on a
save and confirm. The contract tests follow those references and still round-trip the example.

## Descriptions from declaration comments

- Catalog contract. `CaseText`, `ChangeHowWords`, `ImportStatus`, `RowDecision`, `Count`, `IsoDate`,
  `StagedHeadJson`, `RowIdText` and `Uuid`.
- Catalog domain. `Sentence`, `BatchPlan`, `DraftActivityLine`, `DraftWriteKind`, `StoredResult`,
  `DraftContention`, `PlanHistory`, `ActStanding`, `BelowState`, `LevelState` and `SplitPart`.
- Catalog host. `ImportBatchRowFields`, `ImportChangeRowFields` and `OutcomeRow`.
- Usage domain. `UtcDay`.

## Descriptions from fields and callers

- Catalog contract. 12 descriptions cover review messages and evidence (`Detail`, `Quantity`, `ReviewNotice`),
  stored records (`StoredJsonChange`, `OutcomeReason`), result and item list codecs
  (`ImportResultWire`, `ImportResultSource`, `ItemFacetsWire`), decision codecs
  (`RowDecisionParts`, `DrawnDecision`) and upload starts (`UploadStartWire`, `UploadStartSource`).
- Catalog domain. 21 descriptions cover the exported fields of a group act, a refusal's actor and change, and
  a decision level. They also cover `ConfirmWriteFields`, `ConfirmWriteSource` and `VendorCell`.
  The exported fields reuse their key descriptions.
- Catalog host. 60 descriptions cover write-list and confirm-plan pieces, stored change and suggestion formats,
  the draft journal, import batch and outcome columns, the scope and counts of a draft write, and the
  `MatchContention` retry error. The storage format descriptions distinguish current case-based records from
  records written as historical prose.

## Verification

| Workspace | Type check and lint | Fast tests | Prove | Verify |
| --- | --- | ---: | ---: | ---: |
| Catalog contract | Passed | 370 |  |  |
| Catalog domain | Passed | 693 | 8 | 1 |
| Catalog host | Passed | 210 |  |  |
| Usage domain | Passed | 56 | 1 | 7 |

The identity and documentation lead checks reported no findings in these four workspaces. The identity
census reported zero in each column for all four. The model-input, module-header and schema-type checks passed.
Both lock files match `origin/main` at the worktree and at the branch comparison
`git diff origin/main...HEAD`. The files checked were
`packages/catalog/domain/test/Catalog.lock.json` and `packages/usage/domain/test/Usage.lock.json`.
