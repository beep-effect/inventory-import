---
type: History
title: Catalog web adopts package identity
description: Catalog web names its schemas, errors and client service through the package composer.
date: 2026-12-03
---

Catalog web uses one composer rooted at `@inventory/catalog-web`. The review draft keeps `State`, `Message` and
`Intent` as schema names. The upload schemas take `UploadState`, `UploadMessage` and `UploadIntent` while
keeping their exported bindings and encoded tags. The client service uses `CatalogClient`.

Descriptions already on schemas and errors travel with their new names. `ConversationFromV1` and `StoredAnswer`
declare their encoded types so the package checks them against the codecs. Saved values and reader messages keep
their encoded shapes, including the older conversation and decision formats.

## Descriptions from declaration comments

`ConversationFromV1`, `Patch`, `QueuedCommand`, `ReturnedRows`, `RevisionByRow`, `StoredDecision`,
`StoredSeveral`, `ItemEditForm`, `BrowserFile`, `ReaderReply`, `DimensionsForm`,
`StoredAnswer`, `CatalogUnbound`, `ReadFailed` and `LeftBehind` use the declarations' descriptions of the
values they read or the failures they report.

## Descriptions from fields and callers

`ActFailureText` describes the refusal and its details for a queued review command. The named test fixtures
use the same package composer. The fixture errors describe the form submit, file digest, module import,
session read and render failures the test helpers handle.

## Verification

The identity census listed zero literal names, unnamed declarations, old composer calls, bare block records
and missing composers for catalog web. The identity, boundary, module-header, schema-type, literal-case,
and switch laws passed. The source and test type checks passed with
100 generated encoded-type comparisons, and package lint passed. The fast suite passed all 706 tests in
91 files. The fold suite passed all 19 tests in four files. Fresh package documentation findings match the
ledgers after the documented declarations reduced the block and category counts.

The draft, upload, editor and assistant tests check the package-qualified identifiers. The encoded patch
test follows the escaped JSON Schema reference to its stored shape and checks the descriptions of the three
optional arrays there.

The Spanish form test exercises the app-supplied formatter through `makeForms`.
An unnamed string and a named string both say “Se esperaba string”. An unmatched
choice says “Se esperaba string | number”, and explicit field and union messages
keep their own wording.
