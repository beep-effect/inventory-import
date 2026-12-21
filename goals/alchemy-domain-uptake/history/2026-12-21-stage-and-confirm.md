---
type: History
title: Following an upload through staging and confirmation
description: The request and its later work share an identifier. The finish waits until the uploader can read the staged rows.
---

# Following an upload through staging and confirmation

On December 21 at `efd802da3e`, both inventory server tests and all seven Catalog host
upload tests passed on the local memory host and test databases.

## host-21

[Models.service.ts](../../../apps/inventory/src/server/Models.service.ts) calls
`namesFlow` to put the command ID on the request span as `domain.correlation_id`.
[Correlation](../../../apps/inventory/test/server/Correlation.slow.test.ts) recorded
the upload ID on the finish request, `StageUpload.stage` and the `DraftRows` projection.
The confirm request, `ImportCommands.confirm` and every recorded correlation ID for
`CreateItems` shared the press's command ID. The saga ran in a separate trace.

The test opens server spans because `HttpApiTest` omits the router's spans.
It verifies the attributes locally. It does not exercise a deployed trace exporter.

## host-22

The [November 30 decision](../../../explorations/alchemy-domain/decisions/2026-11-30-the-staged-table-is-read-after-the-finish-waits-for-draft-rows.md)
kept the wait for `DraftRows`. [StagedTableHeld](../../../apps/inventory/test/server/StagedTableHeld.slow.test.ts)
held the projection. Finish stayed pending, the draft count stayed at zero and even
the uploader got `ImportNotFound` on an early read. Releasing the projection let
finish return with one draft. The uploader read the original table and a member of
another organization got `ImportNotFound`.

The [piece guard](../../../packages/catalog/host/src/internal/importUploads.ts)
checks the organization, actor and upload ID in `stillUploading`.
[Uploads](../../../packages/catalog/host/test/Uploads.slow.test.ts) covered member
isolation, duplicate sequences, and the character and byte limits on headings and cells.
