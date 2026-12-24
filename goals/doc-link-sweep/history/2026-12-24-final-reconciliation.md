---
type: History
title: Final reconciliation of the documentation link sweep
description: The last eight packages have paired verdicts and the hosted workspace check found no missing directions.
---

# Final reconciliation of the documentation link sweep

[PR #2333](https://github.com/beep-effect/inventory-import/pull/2333) recorded the
[absolute check and the outstanding readings](2026-12-24-absolute-check.md). Its
[hosted run](https://github.com/beep-effect/inventory-import/actions/runs/51556124983)
passed five checks with no failures on `e167015871`. It merged as `117bc910bc`.

[PR #2335](https://github.com/beep-effect/inventory-import/pull/2335) supplied the
[remaining paired readings](2026-12-24-early-package-readings.md). Its
[hosted run](https://github.com/beep-effect/inventory-import/actions/runs/51557903469)
passed 18 checks with no failures on `ee135423d6`. The eight package trees at merge
`2145851cb3` matched that head. All 183 final blocks had two Keep decisions and no open findings.

## Evidence for the four steps

1. The [receipt tests](2026-12-16-review-receipts.md#verification) covered missing verdicts,
   unchanged decisions, interruption, a changed target, a new module and a rerun with no work.
   Both hosted CLI groups passed.
2. The [access pilot](2026-12-16-access-pilot.md) recorded 43 disagreements across the initial
   687 items. The [integrated reading](2026-12-17-access-integration.md#verification-after-the-six-edits)
   matched both verdicts and the block hash for all 800 items. Both readers kept all six corrections.
3. The [package records](2026-12-22-package-merges.md) cover the early merges and the documentation
   model reread. The [Google Workspace review](2026-12-21-google-workspace-links.md) accounted for all
   38 items. The [table-schema pilot](2026-12-22-table-schema-pilot.md) reconciled 536 blocks,
   [wave one](2026-12-22-wave-one.md) 2,308 and [wave two](2026-12-22-wave-two.md) 4,370.
   The [combined repairs](2026-12-24-combined-repairs.md) matched 1,892 retained edits after restoring
   the frozen callers. The eight packages above closed the remaining review gaps.
4. The [absolute gate](2026-12-24-absolute-check.md#absolute-check) rejects a fresh missing direction
   without a main ref. Its inventory measured 7,344 modules and 138 exclusions. The
   [final hosted documentation job](https://github.com/beep-effect/inventory-import/actions/runs/51557903469/job/159347239553)
   ran the workspace check again after the last prose edits. All 243 tasks passed.

```text
doc-links: 0 places
doc-links companions (workspace): 0 missing, 2 repeated, 4 deferred.
```

The two repeated destinations are advisory. The four deferred aliases belong to the Bombadil
experiment. Neither count represents a missing required direction. The frozen deployed caller
contracts remain named exclusions.

## Access review boundary

The [December 18 instruction](2026-12-18-access-host-integration.md#inventory-at-the-merge)
called for fresh readings of 38 domain batches (246 items), four contract batches (24 items)
and one host batch (20 items plus the new `perRequest` block). It counted changes to whole
source and target files. The [December 22 decision](../../../explorations/jsdoc-interconnections/decisions/2026-12-22-fix-the-missing-links-and-read-only-the-edits.md)
replaced that instruction with review of the blocks the sweep changed. We did not repeat those
43 batches. The old context hashes no longer certify all those files.

The [domain](2026-12-17-access-integration.md#verification-after-the-six-edits),
[contract](2026-12-17-access-contract-integration.md) and [host](2026-12-18-access-host-integration.md)
records establish paired readings of 800, 173 and 917 items at `2c5cc86caa`, `f2f24e094c` and
`c9d8a615a9`. The [web record](2026-12-19-access-web-integration.md) covers 1,012 items.
The host's decision on `namesOperator` still applies. Its source is unchanged and the
[vendor manifest](../../../packages/foundation/modeling/schema/vendor.json) still lists the
implementation of `EmailString`, outside the documentation index.

### Reproducing the December 21 comparison

The [saved comparison](2026-12-21-merged-links.md#comparing-the-local-reports-with-main)
required the item identity, UTF-16 range and text digest to match. For this reconciliation
I used the recorded review commits and saved inventories. The original Access ballots were
unavailable for a second inspection. I compared each slice at `2e69096c9d` with the reviewed
file, then checked whether identical text survived elsewhere in that file. This reproduced
all 28 misses. A shifted block can have a different occurrence number as well as a new offset.

| Package | Exact matches | Same text shifted | Reworded | Added |
| --- | ---: | ---: | ---: | ---: |
| Domain | 793 of 802 | 6 | 1 | 2 |
| Contract | 161 of 173 | 12 | 0 | 0 |
| Host | 913 of 920 | 3 | 1 | 3 |

All of the following commits came from other work. None was a sweep correction.

| Package and commit | Items accounting for the misses |
| --- | --- |
| Domain, `edd81b8233` | Organization management moved `membersOfActor` in `Session.handler.ts`. |
| Domain, `2f53d49b62` | Purpose-specific email moved `SignInCodeDigits`, `SignInCode`, both of their `Encoded` blocks and `SignInCodeMessage.Encoded`. It changed the `SignInCodeMessage` lead and added `CodeKind` and `CodeKind.Encoded`. |
| Contract, `edd81b8233` | Adding the impersonator field and its import moved `SessionStatus`, `SignedOut`, `NoOrganization`, `Ready`, `SessionState`, all five corresponding `Encoded` blocks and `actorOfSession`. |
| Contract, `431bbd7450` | Profile verification moved `SignInFeatures.Encoded`. |
| Host, `837beda0c5` | Catalog reads moved `listItemsTool`, rewrote the former route description for `mcpRouteWith` and added `CatalogRead` and the legacy `McpRoute` block. |
| Host, `590d315c14` | Per-request database access added `perRequest` and shifted the private comments on `directoryCaptured` and `settled`. The pipe rewrite in `4b23b3ef42` changed code only. |

### From December 21 to main at `515f7d0c7e`

I compared the saved inventory at `d79892faca` with the December 21 inventory. Git shows no
difference in these three package trees between `d79892faca` and `515f7d0c7e`. I matched the
text within each file independently of position and traced additions and rewrites to their
commits. The table counts the final text against the original paired revisions, including
the changes above. An addition includes a block moved into the package. Exempt declarations
without a block are included in the unchanged column.

| Package | Same text | Reworded | Added | Removed since review | Current items |
| --- | ---: | ---: | ---: | ---: | ---: |
| Domain | 783 | 7 | 22 | 10 | 812 |
| Contract | 173 | 0 | 13 | 0 | 186 |
| Host | 907 | 10 | 21 | 0 | 938 |

The later edits below also came from other work. Each row groups the affected blocks by the
commit that introduced or changed them. A block can name two commits when both contributed
to the final wording.

| Package | Commits | Changes since December 21 |
| --- | --- | --- |
| Domain | `4184a98167` | Direct handlers changed the `Access.memory` header, `accessMemory`, `AccessModelPorts` and the `Rules.test` header. They removed both `Access.handlers` blocks, all five `Access.ports` blocks and three private handler checks in `Rules.test`. |
| Domain | `3c6fb61cd7`, `7cf45e35c5` | Localized events changed the `AuditTrail.query` header. Rehearsal accounts changed `membershipOfAccount`. |
| Domain | `99729989be` | Admin refusal decoding added `decodeUnknownOption` and `FromJson` to `NotAnOperator`. |
| Domain | `b20673562e`, `2cf9f8e359` | Departure rewrites added the headers and declarations for `ForgetMember`, `ForgetMemberAccount` and `ForgetOrganization`, plus the two departure test headers. The loader change added each rewrite's `tag` block. |
| Domain | `0c70c642af` | Notice policy work brought in the `MailOnAdd.policy` header, `MailOnAdd`, `mailOnAdd`, the `Mailer.external` header, `Mailer` and the `MailOnAdd.story.test` header. |
| Domain | `0301a2cc68` | The Alchemy update added the private `countsAndClaimsArePure` block. The middleware comment moved unchanged. |
| Contract | `9ad8b1e6a0` | Offline access added the payload header, `OfflineRequest`, `OfflineClaim`, `OfflineAnswer` and each corresponding `Encoded` block. |
| Contract | `12644bf878`, `e35889ff9b` | The offline import work documented the `Granted` and `Removed` types and namespaces, then their respective `Encoded` forms. |
| Host | `4184a98167` | Direct handlers changed `peopleEndpoints`. |
| Host | `cc854b2eec`, `7cf45e35c5` | Reservations added `testAccountReservations`, `ReservedTestAccounts` and `reservedFirstAdmin`, and changed `authSettings` and the test accounts header. Rehearsal linking changed `SeededMembership`. |
| Host | `be87b91f5d` | Discord sign-in changed `authSettings`, the social sign-in config and slow test headers, and `socialAuthOptions`. It also shifted contract sign-in feature offsets without changing their text. |
| Host | `b966bce8f5`, `c4a60f4571` | Local passkey work changed `oauthClient` and `d1ColumnKinds` and added and refined `localPasskeySite`. |
| Host | `9ad8b1e6a0`, `f71681ed86` | Offline access added `offlineAccessRoute`, the internal and test headers and `offlineHandler`. The restart fix revised the handler description. |
| Host | `9a7059b2c5`, `ba5b2710ea` | Support sign-in added the `changesSignIn` module header, `SignInRequest`, `enrollmentRequested` and `changesSignIn`. |
| Host | `b37212dd2b`, `ba5b2710ea`, `bf4e01deb4`, `3f8d89f39b` | Support sessions added the module header, `marked`, `activeSession`, `supportLinkRefusal` and its two calling forms. |

No sweep commit changed any of these three packages after its recorded paired review.
The narrower rule therefore leaves zero Access blocks awaiting a new reading.
