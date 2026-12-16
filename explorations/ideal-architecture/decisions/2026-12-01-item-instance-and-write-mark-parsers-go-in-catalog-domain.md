---
type: Decision
title: "The item instance and write mark parsers go in catalog-domain, with order 5"
date: 2026-12-01
state: answered
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-16-the-projections-shared-code-splits-by-the-kernel-test#WritePlace in catalog-domain beside WriteMark: WritePlace moves to the kernel, WriteMark stays in catalog-domain"
---

Schema-and-unions step 5, order 4, named `RowId`, `ItemInstanceId` and `WriteMark` as `S.TemplateLiteralParser` in
`@inventory/catalog-contract`. What the last two parse lives in catalog-domain: `ItemInstance`
(`${organizationId}/${skuKey}`), `OrganizationKey` and the domain's `SkuKey` in `Item/ItemText.schema.ts`, and
`WritePlace` and `InputPlace` (the marker key `${stream}:${seq}`). None of them is sent. SF-8 puts a schema in the file
of the data it describes. Asked by dialog on 2026-12-01. Benjamin delegated this decision to the orchestrator (night
of 2026-12-01); the orchestrator chose the agent's recommendation.

`RowId`'s parser lands in the contract with order 4. `ItemInstanceId` lands beside `ItemInstance.value.ts` and
`WriteMark` beside `WritePlace` and `InputPlace`, in catalog-domain with order 5, after #584 has merged. The PLAN's
table of shared schemas says so.

The other choice was to move `OrganizationKey` and the domain's `SkuKey` into the contract so the parsers could live
there.
